import type { ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import type { CapturedRequest, TestServer } from '../helpers/test-server.js';
import { sendEmpty, sendJson, startTestServer } from '../helpers/test-server.js';

const SESSION = {
  id: 'cos-18qq25rgr100a',
  amount: '1000',
  checkout_status: 'complete',
  client_reference: '123456',
  currency: 'XOF',
  error_url: 'https://example.com/error',
  last_payment_error: null,
  business_name: "Papa's Penguins",
  payment_status: 'succeeded',
  transaction_id: 'TDH5TEWTLFE',
  success_url: 'https://example.com/success',
  wave_launch_url: 'https://pay.wave.com/c/cos-18qq25rgr100a',
  when_completed: '2021-12-08T10:15:32Z',
  when_created: '2021-12-08T10:13:04Z',
  when_expires: '2021-12-09T10:13:04Z',
} as const;

let server: TestServer;
let client: WaveClient;

function handle(request: CapturedRequest, response: ServerResponse): void {
  const url = new URL(request.url, 'http://localhost');

  if (request.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
    sendJson(response, 200, SESSION);
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/checkout/sessions') {
    sendJson(response, 200, SESSION);
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/checkout/sessions/cos-18qq25rgr100a') {
    sendJson(response, 200, SESSION);
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/checkout/sessions/search') {
    sendJson(response, 200, { result: [SESSION] });
    return;
  }
  if (
    request.method === 'POST' &&
    url.pathname === '/v1/checkout/sessions/cos-18qq25rgr100a/refund'
  ) {
    sendEmpty(response, 200);
    return;
  }
  if (
    request.method === 'POST' &&
    url.pathname === '/v1/checkout/sessions/cos-18qq25rgr100a/expire'
  ) {
    sendEmpty(response, 200);
    return;
  }

  sendJson(response, 404, { code: 'not-found', message: `${request.method} ${url.pathname}` });
}

beforeAll(async () => {
  server = await startTestServer(handle);
  client = new WaveClient({
    apiKey: 'wave_sn_test_api_key',
    baseUrl: server.baseUrl,
    retry: false,
  });
});

afterAll(async () => {
  await server.close();
});

describe('Checkout API', () => {
  it('creates a checkout session', async () => {
    const request = {
      amount: '1000',
      currency: 'XOF',
      error_url: 'https://example.com/error',
      success_url: 'https://example.com/success',
      client_reference: '123456',
      restrict_payer_mobile: '+221761110010',
    };

    const session = await client.checkout.createSession(request);

    expect(session.id).toBe(SESSION.id);
    const captured = server.requests.at(-1);
    expect(captured?.method).toBe('POST');
    expect(captured?.url).toBe('/v1/checkout/sessions');
    expect(JSON.parse(captured?.body ?? '{}')).toEqual(request);
    expect(captured?.headers['idempotency-key']).toBeUndefined();
  });

  it('retrieves a checkout session by id', async () => {
    await expect(client.checkout.retrieve('cos-18qq25rgr100a')).resolves.toEqual(SESSION);
    expect(server.requests.at(-1)?.url).toBe('/v1/checkout/sessions/cos-18qq25rgr100a');
  });

  it('retrieves a checkout session by transaction id', async () => {
    await expect(client.checkout.retrieveByTransactionId('TDH5TEWTLFE')).resolves.toEqual(SESSION);
    expect(server.requests.at(-1)?.url).toBe('/v1/checkout/sessions?transaction_id=TDH5TEWTLFE');
  });

  it('searches checkout sessions by client reference', async () => {
    const result = await client.checkout.search({ client_reference: '123456' });

    expect(result.result[0]?.id).toBe(SESSION.id);
    expect(server.requests.at(-1)?.url).toBe(
      '/v1/checkout/sessions/search?client_reference=123456',
    );
  });

  it('refunds a checkout session', async () => {
    await expect(client.checkout.refund('cos-18qq25rgr100a')).resolves.toBeUndefined();

    const captured = server.requests.at(-1);
    expect(captured?.url).toBe('/v1/checkout/sessions/cos-18qq25rgr100a/refund');
    expect(captured?.headers['idempotency-key']).toBeDefined();
  });

  it('expires a checkout session', async () => {
    await expect(client.checkout.expire('cos-18qq25rgr100a')).resolves.toBeUndefined();

    const captured = server.requests.at(-1);
    expect(captured?.url).toBe('/v1/checkout/sessions/cos-18qq25rgr100a/expire');
    expect(captured?.headers['idempotency-key']).toBeUndefined();
  });
});
