import type { ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import type { CapturedRequest, TestServer } from '../helpers/test-server.js';
import {
  sendEmpty,
  sendJson,
  startTestServer,
  toTransportRequest,
} from '../helpers/test-server.js';
import { isValidRequestSignature } from '../helpers/signing.js';

const SECRET = 'wave_sn_AKS_integration_secret';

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

let server: TestServer;
let client: WaveClient;

function lastRequest(): CapturedRequest {
  const request = server.requests.at(-1);
  if (request === undefined) {
    throw new Error('No request was received.');
  }
  return request;
}

function handle(request: CapturedRequest, response: ServerResponse): void {
  const url = new URL(request.url, 'http://localhost');

  if (request.method === 'POST' && url.pathname === '/v1/payout') {
    sendJson(response, 200, PAYOUT);
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/payout/pt-1') {
    sendJson(response, 200, PAYOUT);
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/payouts/search') {
    sendJson(response, 200, { result: [PAYOUT] });
    return;
  }
  if (request.method === 'POST' && url.pathname === '/v1/payout/pt-1/reverse') {
    sendEmpty(response, 200);
    return;
  }
  if (request.method === 'POST' && url.pathname === '/v1/verify_recipient/') {
    sendJson(response, 200, {
      within_limits: true,
      name_match: 'NAME_NOT_KNOWN',
      national_id_match: 'NO_MATCH',
    });
    return;
  }
  if (request.method === 'POST' && url.pathname === '/v1/payout-batch') {
    sendJson(response, 200, { id: 'pb-185skxq8g1006' });
    return;
  }
  if (request.method === 'GET' && url.pathname === '/v1/payout-batch/pb-185skxq8g1006') {
    sendJson(response, 200, {
      id: 'pb-185skxq8g1006',
      status: 'complete',
      payouts: [PAYOUT],
    });
    return;
  }

  sendJson(response, 404, { code: 'not-found', message: `${request.method} ${url.pathname}` });
}

beforeAll(async () => {
  server = await startTestServer(handle);
  client = new WaveClient({
    apiKey: 'wave_sn_test_api_key',
    signingSecret: SECRET,
    baseUrl: server.baseUrl,
    retry: false,
  });
});

afterAll(async () => {
  await server.close();
});

describe('Payout API', () => {
  it('creates a payout with auth, idempotency and a valid signature', async () => {
    const request = {
      currency: 'XOF',
      receive_amount: '500',
      name: 'Fatou Ndiaye',
      mobile: '+221555110219',
    };

    const payout = await client.payouts.create(request);

    expect(payout).toEqual(PAYOUT);
    const captured = lastRequest();
    expect(captured.method).toBe('POST');
    expect(captured.url).toBe('/v1/payout');
    expect(captured.headers.authorization).toBe('Bearer wave_sn_test_api_key');
    expect(captured.headers['content-type']).toBe('application/json');
    expect(captured.headers['idempotency-key']).toMatch(/^[0-9a-f-]{36}$/u);
    expect(JSON.parse(captured.body)).toEqual(request);
    expect(isValidRequestSignature(SECRET, toTransportRequest(captured))).toBe(true);
  });

  it('retrieves a payout', async () => {
    await expect(client.payouts.retrieve('pt-1')).resolves.toEqual(PAYOUT);

    const captured = lastRequest();
    expect(captured.method).toBe('GET');
    expect(captured.url).toBe('/v1/payout/pt-1');
    expect(captured.body).toBe('');
    expect(isValidRequestSignature(SECRET, toTransportRequest(captured))).toBe(true);
  });

  it('searches payouts by client reference', async () => {
    const result = await client.payouts.search({ client_reference: 'FAH.4827.1734' });

    expect(result.result).toEqual([PAYOUT]);
    expect(lastRequest().url).toBe('/v1/payouts/search?client_reference=FAH.4827.1734');
  });

  it('reverses a payout with an empty response', async () => {
    await expect(client.payouts.reverse('pt-1')).resolves.toBeUndefined();

    const captured = lastRequest();
    expect(captured.method).toBe('POST');
    expect(captured.url).toBe('/v1/payout/pt-1/reverse');
    expect(captured.headers['idempotency-key']).toBeDefined();
    expect(captured.body).toBe('');
  });

  it('verifies a recipient using the documented trailing-slash path', async () => {
    const result = await client.payouts.verifyRecipient({
      amount: '1000',
      currency: 'XOF',
      mobile: '+221761110010',
      name: 'Alice Adams',
      national_id: 'G4023458',
    });

    expect(result.within_limits).toBe(true);
    expect(result.name_match).toBe('NAME_NOT_KNOWN');
    const captured = lastRequest();
    expect(captured.url).toBe('/v1/verify_recipient/');
    expect(captured.headers['idempotency-key']).toBeUndefined();
  });
});

describe('Payout batches', () => {
  it('creates a batch', async () => {
    const result = await client.payoutBatches.create({
      payouts: [
        { currency: 'XOF', receive_amount: '1000', mobile: '+221555110219' },
        { currency: 'XOF', receive_amount: '1200', mobile: '+221555110233' },
      ],
    });

    expect(result.id).toBe('pb-185skxq8g1006');
    const captured = lastRequest();
    expect(captured.url).toBe('/v1/payout-batch');
    expect(captured.headers['idempotency-key']).toBeDefined();
    expect((JSON.parse(captured.body) as { payouts: unknown[] }).payouts).toHaveLength(2);
  });

  it('retrieves a batch', async () => {
    const batch = await client.payoutBatches.retrieve('pb-185skxq8g1006');

    expect(batch.status).toBe('complete');
    expect(batch.payouts[0]?.id).toBe(PAYOUT.id);
    expect(lastRequest().url).toBe('/v1/payout-batch/pb-185skxq8g1006');
  });
});
