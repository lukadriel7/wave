import { afterEach, describe, expect, it, vi } from 'vitest';
import { WaveConfigurationError, WaveError } from '../../src/core/errors/wave-error.js';
import { WaveApiError, WaveServerError } from '../../src/core/errors/wave-api-error.js';
import {
  WaveAbortError,
  WaveNetworkError,
  WaveTimeoutError,
} from '../../src/core/errors/wave-network-error.js';
import type { TransportRequest, TransportResponse } from '../../src/core/http/transport.js';
import {
  FakeTransport,
  createTestClient,
  emptyResponse,
  jsonResponse,
} from '../helpers/fake-transport.js';
import { isValidRequestSignature, signatureTimestamp } from '../helpers/signing.js';

const PAYOUT = {
  id: 'pt-185b5e4b8100c',
  currency: 'XOF',
  receive_amount: '500',
  fee: '5',
  mobile: '+221555110219',
  name: 'Fatou Ndiaye',
  status: 'succeeded',
  timestamp: '2022-06-20T17:17:11Z',
} as const;

const PayoutRequest = {
  currency: 'XOF',
  receive_amount: '500',
  name: 'Fatou Ndiaye',
  mobile: '+221555110219',
} as const;

const FAST_RETRY = { maxRetries: 2, baseDelayMs: 0, maxDelayMs: 0, jitter: false } as const;

function requestAt(transport: FakeTransport, index: number): TransportRequest {
  const request = transport.requests[index];
  if (request === undefined) {
    throw new Error(`Expected a recorded request at index ${index}.`);
  }
  return request;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('HTTP pipeline', () => {
  it('sends bearer auth, JSON headers and the serialized body', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport);

    const payout = await client.payouts.create(PayoutRequest);

    expect(payout).toEqual(PAYOUT);
    const request = requestAt(transport, 0);
    expect(request.method).toBe('POST');
    expect(request.url).toBe('https://api.wave.com/v1/payout');
    expect(request.headers['Authorization']).toBe('Bearer wave_sn_test_api_key');
    expect(request.headers['Content-Type']).toBe('application/json');
    expect(request.headers['Accept']).toBe('application/json');
    expect(request.headers['Wave-Signature']).toBeUndefined();
    expect(request.body).toBe(JSON.stringify(PayoutRequest));
  });

  it('omits body headers and signs the timestamp alone for GET requests', async () => {
    const secret = 'wave_sn_AKS_test_secret';
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport, { signingSecret: secret });

    await client.payouts.retrieve('pt-1');

    const request = requestAt(transport, 0);
    expect(request.method).toBe('GET');
    expect(request.url).toBe('https://api.wave.com/v1/payout/pt-1');
    expect(request.headers['Content-Type']).toBeUndefined();
    expect(request.body).toBeUndefined();
    expect(isValidRequestSignature(secret, request)).toBe(true);
  });

  it('signs exactly the bytes that are transmitted', async () => {
    const secret = 'wave_sn_AKS_test_secret';
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport, { signingSecret: secret });

    await client.payouts.create(PayoutRequest);

    const request = requestAt(transport, 0);
    expect(request.body).toBeDefined();
    expect(isValidRequestSignature(secret, request)).toBe(true);
    // Signing a differently formatted body must not validate.
    const reformatted: TransportRequest = {
      ...request,
      body: JSON.stringify(JSON.parse(request.body ?? '{}') as unknown, null, 2),
    };
    expect(reformatted.body).not.toBe(request.body);
    expect(isValidRequestSignature(secret, reformatted)).toBe(false);
  });

  it('encodes path identifiers and query parameters', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport);

    await client.payouts.retrieve('pt/a b');
    await client.payouts.search({ client_reference: 'FAH.4827 1734' });
    await client.balance.retrieve({ include_subaccounts: true });

    expect(requestAt(transport, 0).url).toBe('https://api.wave.com/v1/payout/pt%2Fa%20b');
    expect(requestAt(transport, 1).url).toBe(
      'https://api.wave.com/v1/payouts/search?client_reference=FAH.4827+1734',
    );
    expect(requestAt(transport, 2).url).toBe(
      'https://api.wave.com/v1/balance?include_subaccounts=true',
    );
  });

  it('normalizes a trailing slash in the configured base URL', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport, { baseUrl: 'https://example.test/' });

    await client.payouts.retrieve('pt-1');

    expect(requestAt(transport, 0).url).toBe('https://example.test/v1/payout/pt-1');
  });

  it('rejects an invalid per-request timeout before sending', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport);

    await expect(client.payouts.retrieve('pt-1', { timeoutMs: 0 })).rejects.toBeInstanceOf(
      WaveConfigurationError,
    );
    expect(transport.requests).toHaveLength(0);
  });
});

describe('idempotency', () => {
  it('generates a v4 UUID for documented mutations and reuses it across retries', async () => {
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(500, { code: 'internal-server-error', message: 'Retry.' })
        : jsonResponse(200, PAYOUT),
    );
    const client = createTestClient(transport, { retry: FAST_RETRY });

    const payout = await client.payouts.create(PayoutRequest);

    expect(payout.id).toBe(PAYOUT.id);
    expect(transport.requests).toHaveLength(2);
    const firstKey = requestAt(transport, 0).headers['Idempotency-Key'];
    const secondKey = requestAt(transport, 1).headers['Idempotency-Key'];
    expect(firstKey).toMatch(/^[0-9a-f-]{36}$/u);
    expect(secondKey).toBe(firstKey);
  });

  it('uses an explicit idempotency key', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport);

    await client.payouts.create(PayoutRequest, { idempotencyKey: 'order-123' });

    expect(requestAt(transport, 0).headers['Idempotency-Key']).toBe('order-123');
  });

  it('validates an explicit key before sending', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, PAYOUT));
    const client = createTestClient(transport);

    await expect(
      client.payouts.create(PayoutRequest, { idempotencyKey: 'x'.repeat(256) }),
    ).rejects.toBeInstanceOf(WaveConfigurationError);
    expect(transport.requests).toHaveLength(0);
  });

  it('does not send a key on endpoints without a documented requirement', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(200, {
        id: 'cos-1',
        amount: '1000',
        checkout_status: 'open',
        client_reference: null,
        currency: 'XOF',
        error_url: 'https://example.com/error',
        last_payment_error: null,
        business_name: 'Test',
        payment_status: 'processing',
        transaction_id: 'T_1',
        success_url: 'https://example.com/success',
        wave_launch_url: 'https://pay.wave.com/c/cos-1',
        when_created: '2022-06-20T17:17:11Z',
        when_expires: '2022-06-20T17:47:11Z',
      }),
    );
    const client = createTestClient(transport);

    await client.checkout.createSession({
      amount: '1000',
      currency: 'XOF',
      error_url: 'https://example.com/error',
      success_url: 'https://example.com/success',
    });

    expect(requestAt(transport, 0).headers['Idempotency-Key']).toBeUndefined();
  });
});

describe('retries', () => {
  it('does not retry an idempotent GET when retries are disabled', async () => {
    const transport = new FakeTransport(() => jsonResponse(500, { code: 'internal-server-error' }));
    const client = createTestClient(transport);

    await expect(client.balance.retrieve()).rejects.toBeInstanceOf(WaveServerError);
    expect(transport.requests).toHaveLength(1);
  });

  it('retries transient server errors for idempotent operations', async () => {
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(503, { code: 'service-unavailable' })
        : jsonResponse(200, { amount: '10245', currency: 'XOF' }),
    );
    const client = createTestClient(transport, { retry: FAST_RETRY });

    const balance = await client.balance.retrieve();

    expect(balance.amount).toBe('10245');
    expect(transport.requests).toHaveLength(2);
  });

  it('never retries a non-idempotent checkout creation by default', async () => {
    const transport = new FakeTransport(() => jsonResponse(500, { code: 'internal-server-error' }));
    const client = createTestClient(transport, { retry: FAST_RETRY });

    await expect(
      client.checkout.createSession({
        amount: '1000',
        currency: 'XOF',
        error_url: 'https://example.com/error',
        success_url: 'https://example.com/success',
      }),
    ).rejects.toBeInstanceOf(WaveServerError);
    expect(transport.requests).toHaveLength(1);
  });

  it('allows a caller to assert retry safety for a non-idempotent operation', async () => {
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(500, { code: 'internal-server-error' })
        : jsonResponse(200, {
            id: 'cos-1',
            amount: '1000',
            checkout_status: 'open',
            client_reference: null,
            currency: 'XOF',
            error_url: 'https://example.com/error',
            last_payment_error: null,
            business_name: 'Test',
            payment_status: 'processing',
            transaction_id: 'T_1',
            success_url: 'https://example.com/success',
            wave_launch_url: 'https://pay.wave.com/c/cos-1',
            when_created: '2022-06-20T17:17:11Z',
            when_expires: '2022-06-20T17:47:11Z',
          }),
    );
    const client = createTestClient(transport);

    await client.checkout.createSession(
      {
        amount: '1000',
        currency: 'XOF',
        error_url: 'https://example.com/error',
        success_url: 'https://example.com/success',
      },
      { retry: FAST_RETRY },
    );

    expect(transport.requests).toHaveLength(2);
  });

  it('honours a per-request retry disable for an idempotent operation', async () => {
    const transport = new FakeTransport(() => jsonResponse(500, { code: 'internal-server-error' }));
    const client = createTestClient(transport, { retry: FAST_RETRY });

    await expect(client.balance.retrieve({}, { retry: false })).rejects.toBeInstanceOf(
      WaveServerError,
    );
    expect(transport.requests).toHaveLength(1);
  });

  it('does not retry permanent client errors', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(400, { code: 'request-validation-error', message: 'Invalid.' }),
    );
    const client = createTestClient(transport, { retry: FAST_RETRY });

    await expect(client.balance.retrieve()).rejects.toBeInstanceOf(WaveApiError);
    expect(transport.requests).toHaveLength(1);
  });

  it('retries network failures for idempotent operations', async () => {
    const transport = new FakeTransport((_request, attempt) => {
      if (attempt === 0) {
        throw new Error('connection reset');
      }
      return jsonResponse(200, { amount: '10245', currency: 'XOF' });
    });
    const client = createTestClient(transport, { retry: FAST_RETRY });

    await expect(client.balance.retrieve()).resolves.toEqual({ amount: '10245', currency: 'XOF' });
    expect(transport.requests).toHaveLength(2);
  });

  it('honours Retry-After on 429 responses', async () => {
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(429, { code: 'too-many-requests' }, { 'retry-after': '0' })
        : jsonResponse(200, { amount: '10245', currency: 'XOF' }),
    );
    const client = createTestClient(transport, { retry: FAST_RETRY });

    await expect(client.balance.retrieve()).resolves.toEqual({ amount: '10245', currency: 'XOF' });
    expect(transport.requests).toHaveLength(2);
  });

  it('generates a fresh signature timestamp per attempt', async () => {
    const secret = 'wave_sn_AKS_test_secret';
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(500, { code: 'internal-server-error' })
        : jsonResponse(200, PAYOUT),
    );
    const client = createTestClient(transport, { signingSecret: secret, retry: FAST_RETRY });

    const base = 1_700_000_000_000;
    let calls = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      calls += 1;
      // Two Date.now() calls per attempt: start time, then signing timestamp.
      return calls <= 2 ? base : base + 2000;
    });

    await client.payouts.create(PayoutRequest);

    const first = signatureTimestamp(requestAt(transport, 0));
    const second = signatureTimestamp(requestAt(transport, 1));
    expect(first).toBe(base / 1000);
    expect(second).toBe(base / 1000 + 2);
    expect(isValidRequestSignature(secret, requestAt(transport, 0))).toBe(true);
    expect(isValidRequestSignature(secret, requestAt(transport, 1))).toBe(true);
  });
});

describe('timeouts and cancellation', () => {
  it('maps a timeout to WaveTimeoutError', async () => {
    const transport = new FakeTransport(
      (request) =>
        new Promise<TransportResponse>((_resolve, reject) => {
          request.signal.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    );
    const client = createTestClient(transport, { timeoutMs: 10 });

    await expect(client.balance.retrieve()).rejects.toBeInstanceOf(WaveTimeoutError);
  });

  it('maps a caller abort to WaveAbortError and does not retry', async () => {
    const transport = new FakeTransport(
      (request) =>
        new Promise<TransportResponse>((_resolve, reject) => {
          request.signal.addEventListener('abort', () => reject(new Error('aborted')), {
            once: true,
          });
        }),
    );
    const client = createTestClient(transport, { retry: FAST_RETRY, timeoutMs: 10_000 });
    const controller = new AbortController();

    const promise = client.balance.retrieve({}, { signal: controller.signal });
    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(WaveAbortError);
    expect(transport.requests).toHaveLength(1);
  });

  it('wraps transport failures in WaveNetworkError', async () => {
    const transport = new FakeTransport(() => {
      throw new Error('dns failure');
    });
    const client = createTestClient(transport);

    await expect(client.balance.retrieve()).rejects.toBeInstanceOf(WaveNetworkError);
  });
});

describe('response handling', () => {
  it('resolves void operations with empty bodies', async () => {
    const transport = new FakeTransport(() => emptyResponse(200));
    const client = createTestClient(transport);

    await expect(client.payouts.reverse('pt-1')).resolves.toBeUndefined();
    expect(requestAt(transport, 0).body).toBeUndefined();
    expect(requestAt(transport, 0).headers['Content-Type']).toBeUndefined();
  });

  it('resolves DELETE with HTTP 204', async () => {
    const transport = new FakeTransport(() => emptyResponse(204));
    const client = createTestClient(transport);

    await expect(client.aggregatedMerchants.delete('am-1')).resolves.toBeUndefined();
  });

  it('rejects when a JSON operation receives an empty body', async () => {
    const transport = new FakeTransport(() => emptyResponse(200));
    const client = createTestClient(transport);

    await expect(client.balance.retrieve()).rejects.toMatchObject({
      code: 'invalid-response-body',
    });
  });

  it('rejects a non-JSON success response', async () => {
    const transport = new FakeTransport(() => ({
      status: 200,
      headers: { 'content-type': 'text/html' },
      bodyText: '<html></html>',
    }));
    const client = createTestClient(transport);

    await expect(client.balance.retrieve()).rejects.toBeInstanceOf(WaveError);
  });

  it('rejects malformed JSON in a success response', async () => {
    const transport = new FakeTransport(() => ({
      status: 200,
      headers: { 'content-type': 'application/json' },
      bodyText: '{',
    }));
    const client = createTestClient(transport);

    await expect(client.balance.retrieve()).rejects.toMatchObject({
      code: 'invalid-response-body',
    });
  });
});
