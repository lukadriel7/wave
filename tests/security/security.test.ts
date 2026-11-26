import { describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import { WaveApiError } from '../../src/core/errors/wave-api-error.js';
import type { WaveLogger } from '../../src/core/types/configuration.js';
import {
  WaveWebhooks,
  computeWebhookSignature,
} from '../../src/resources/webhooks/webhook-verifier.js';
import { FakeTransport, emptyResponse, jsonResponse } from '../helpers/fake-transport.js';

const API_KEY = 'wave_sn_prod_SUPER_SECRET_API_KEY';
const SIGNING_SECRET = 'wave_sn_AKS_SUPER_SECRET_SIGNING_KEY';
const WEBHOOK_SECRET = 'wave_sn_WHS_SUPER_SECRET_WEBHOOK_KEY';

interface LogEntry {
  readonly level: string;
  readonly message: string;
  readonly meta: Readonly<Record<string, unknown>> | undefined;
}

function captureLogger(entries: LogEntry[]): WaveLogger {
  const record = (level: string) => (message: string, meta?: Readonly<Record<string, unknown>>) => {
    entries.push({ level, message, meta });
  };
  return {
    debug: record('debug'),
    info: record('info'),
    warn: record('warn'),
    error: record('error'),
  };
}

describe('credential handling', () => {
  it('logs request metadata without credentials, headers or bodies', async () => {
    const entries: LogEntry[] = [];
    const transport = new FakeTransport(() =>
      jsonResponse(200, { amount: '10245', currency: 'XOF' }),
    );
    const client = new WaveClient({
      apiKey: API_KEY,
      signingSecret: SIGNING_SECRET,
      transport,
      retry: false,
      logger: captureLogger(entries),
    });

    await client.balance.retrieve();

    expect(entries.length).toBeGreaterThan(0);

    for (const entry of entries) {
      expect(entry.meta).not.toHaveProperty('headers');
      expect(entry.meta).not.toHaveProperty('body');
    }

    const serialized = JSON.stringify(entries);
    expect(serialized).not.toContain(API_KEY);
    expect(serialized).not.toContain(SIGNING_SECRET);
  });

  it('redacts credentials from error messages and raw bodies', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(401, {
        code: 'invalid-auth',
        message: `Key ${API_KEY} and secret ${SIGNING_SECRET} are invalid`,
        echoed: { key: API_KEY, secret: SIGNING_SECRET },
      }),
    );
    const client = new WaveClient({
      apiKey: API_KEY,
      signingSecret: SIGNING_SECRET,
      transport,
      retry: false,
    });

    const error = await client.balance.retrieve().catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(WaveApiError);
    const apiError = error as WaveApiError;
    expect(apiError.message).not.toContain(API_KEY);
    expect(apiError.message).not.toContain(SIGNING_SECRET);
    expect(apiError.message).toContain('[REDACTED]');
    expect(apiError.rawBody).not.toContain(API_KEY);
    expect(apiError.rawBody).not.toContain(SIGNING_SECRET);
    expect(JSON.stringify(apiError)).not.toContain(API_KEY);
    expect(JSON.stringify(apiError)).not.toContain(SIGNING_SECRET);
  });

  it('does not break requests when a logger throws', async () => {
    const transport = new FakeTransport(() => jsonResponse(200, { amount: '1', currency: 'XOF' }));
    const client = new WaveClient({
      apiKey: API_KEY,
      transport,
      retry: false,
      logger: {
        debug: () => {
          throw new Error('logger failure');
        },
      },
    });

    await expect(client.balance.retrieve()).resolves.toEqual({ amount: '1', currency: 'XOF' });
  });
});

describe('request signing security', () => {
  it('produces a different signature for a different secret', async () => {
    const transport = new FakeTransport(() => emptyResponse(200));
    const client = new WaveClient({
      apiKey: API_KEY,
      signingSecret: SIGNING_SECRET,
      transport,
      retry: false,
    });

    await client.payouts.reverse('pt-1');

    const request = transport.requests[0];
    const signature = request?.headers['Wave-Signature'] ?? '';
    const timestamp = /^t=(\d+),/u.exec(signature)?.[1];
    expect(timestamp).toBeDefined();

    const withCorrectSecret = computeWebhookSignature(
      SIGNING_SECRET,
      Number(timestamp),
      request?.body ?? '',
    );
    const withWrongSecret = computeWebhookSignature(
      `${SIGNING_SECRET}x`,
      Number(timestamp),
      request?.body ?? '',
    );

    expect(signature).toContain(withCorrectSecret);
    expect(signature).not.toContain(withWrongSecret);
  });

  it('keeps the same idempotency key across retries of one logical payout', async () => {
    const transport = new FakeTransport((_request, attempt) =>
      attempt === 0
        ? jsonResponse(500, { code: 'internal-server-error' })
        : jsonResponse(200, {
            id: 'pt-1',
            currency: 'XOF',
            receive_amount: '500',
            fee: '5',
            mobile: '+221555110219',
            status: 'succeeded',
            timestamp: '2022-06-20T17:17:11Z',
          }),
    );
    const client = new WaveClient({
      apiKey: API_KEY,
      transport,
      retry: { maxRetries: 1, baseDelayMs: 0, maxDelayMs: 0, jitter: false },
    });

    await client.payouts.create({
      currency: 'XOF',
      receive_amount: '500',
      mobile: '+221555110219',
    });

    expect(transport.requests).toHaveLength(2);
    expect(transport.requests[0]?.headers['Idempotency-Key']).toBe(
      transport.requests[1]?.headers['Idempotency-Key'],
    );
  });
});

describe('webhook security', () => {
  const body = '{"id": "EV_1", "type": "test.test_event", "data": {}}';
  const timestamp = 1_700_000_000;
  const signature = computeWebhookSignature(WEBHOOK_SECRET, timestamp, body);

  it('rejects a tampered body', () => {
    expect(() =>
      new WaveWebhooks().verifySignature({
        rawBody: '{"id": "EV_2", "type": "test.test_event", "data": {}}',
        signatureHeader: `t=${timestamp},v1=${signature}`,
        secret: WEBHOOK_SECRET,
        nowSeconds: timestamp,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'no-matching-signature' }));
  });

  it('identifies duplicate deliveries by event id', () => {
    const verifier = new WaveWebhooks();
    const input = {
      rawBody: body,
      signatureHeader: `t=${timestamp},v1=${signature}`,
      secret: WEBHOOK_SECRET,
      nowSeconds: timestamp,
    };

    const first = verifier.constructEvent(input);
    const second = verifier.constructEvent(input);

    expect(first.id).toBe(second.id);
    expect(new Set([first.id, second.id]).size).toBe(1);
  });

  it('does not leak the webhook secret in verification errors', () => {
    const error = (() => {
      try {
        new WaveWebhooks().verifySharedSecret({
          authorizationHeader: 'Bearer wrong',
          secret: WEBHOOK_SECRET,
        });
        return undefined;
      } catch (thrown: unknown) {
        return thrown;
      }
    })();

    expect(error).toBeDefined();
    expect(JSON.stringify(error)).not.toContain(WEBHOOK_SECRET);
  });
});
