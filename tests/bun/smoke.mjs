// Bun compatibility smoke test. Run after `npm run build`:
//   bun run tests/bun/smoke.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import {
  WaveClient,
  computeWebhookSignature,
  constructWaveWebhookEvent,
} from '../../dist/index.js';

const API_KEY = 'wave_sn_bun_api_key';
const SIGNING_SECRET = 'wave_sn_AKS_bun_secret';
const WEBHOOK_SECRET = 'wave_sn_WHS_bun_secret';

const requests = [];

const server = createServer((request, response) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => {
    const body = Buffer.concat(chunks).toString('utf8');
    requests.push({
      method: request.method ?? 'GET',
      url: request.url ?? '/',
      headers: request.headers,
      body,
    });

    if (request.method === 'GET' && request.url === '/v1/balance') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ amount: '100', currency: 'XOF' }));
      return;
    }
    if (request.method === 'POST' && request.url === '/v1/payout') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          id: 'pt-bun-1',
          currency: 'XOF',
          receive_amount: '500',
          fee: '5',
          mobile: '+221555110219',
          status: 'succeeded',
          timestamp: '2026-01-01T00:00:00Z',
        }),
      );
      return;
    }
    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ code: 'not-found', message: 'Not found.' }));
  });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
assert.ok(address !== null && typeof address === 'object', 'server address');

try {
  const client = new WaveClient({
    apiKey: API_KEY,
    signingSecret: SIGNING_SECRET,
    baseUrl: `http://127.0.0.1:${address.port}`,
    retry: false,
  });

  const balance = await client.balance.retrieve();
  assert.equal(balance.amount, '100');

  const payout = await client.payouts.create({
    currency: 'XOF',
    receive_amount: '500',
    mobile: '+221555110219',
  });
  assert.equal(payout.id, 'pt-bun-1');

  assert.equal(requests.length, 2);
  assert.equal(requests[0].headers.authorization, `Bearer ${API_KEY}`);
  assert.ok(requests[1].headers['idempotency-key'], 'payout sends an idempotency key');

  for (const request of requests) {
    const header = request.headers['wave-signature'];
    assert.equal(typeof header, 'string', 'signature header is present');
    const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
    assert.ok(match, 'signature header format');
    assert.equal(
      match[2],
      computeWebhookSignature(SIGNING_SECRET, Number(match[1]), request.body),
      'signature matches the transmitted bytes',
    );
  }

  const rawBody =
    '{"id":"EV_BUN","type":"checkout.session.completed","data":{"id":"cos-1","amount":"100","currency":"XOF","payment_status":"succeeded","checkout_status":"complete","transaction_id":"T_1","when_completed":"2026-01-01T00:00:00Z"}}';
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = computeWebhookSignature(WEBHOOK_SECRET, timestamp, rawBody);
  const event = constructWaveWebhookEvent({
    rawBody: Buffer.from(rawBody),
    signatureHeader: `t=${timestamp},v1=${signature}`,
    secret: WEBHOOK_SECRET,
  });
  assert.equal(event.id, 'EV_BUN');

  const runtime = globalThis.Bun?.version ?? process.version;
  console.log(`Bun smoke test passed on ${runtime}`);
} finally {
  await new Promise((resolve) => server.close(resolve));
}
