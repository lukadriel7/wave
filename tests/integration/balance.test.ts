import type { ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import type { CapturedRequest, TestServer } from '../helpers/test-server.js';
import { sendEmpty, sendJson, startTestServer } from '../helpers/test-server.js';

const TRANSACTION = {
  timestamp: '2022-11-07T14:41:15Z',
  transaction_id: 'T_V3TFOUE7VU',
  amount: '99',
  fee: '1',
  currency: 'XOF',
  counterparty_name: 'Mame Diop',
  counterparty_mobile: '+221761110000',
} as const;

let server: TestServer;
let client: WaveClient;

function handle(request: CapturedRequest, response: ServerResponse): void {
  const url = new URL(request.url, 'http://localhost');

  if (request.method === 'GET' && url.pathname === '/v1/balance') {
    sendJson(response, 200, { amount: '10245', currency: 'XOF' });
    return;
  }

  if (request.method === 'GET' && url.pathname === '/v1/transactions') {
    const after = url.searchParams.get('after');
    if (after === null) {
      sendJson(response, 200, {
        page_info: { has_next_page: true, end_cursor: 'cursor-2' },
        date: '2022-11-07',
        items: [TRANSACTION],
      });
      return;
    }
    sendJson(response, 200, {
      page_info: { has_next_page: false, end_cursor: null },
      date: '2022-11-07',
      items: [{ ...TRANSACTION, transaction_id: 'T_2YJNPWMCIY' }],
    });
    return;
  }

  if (request.method === 'POST' && url.pathname === '/v1/transactions/T_1/refund') {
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

describe('Balance API', () => {
  it('retrieves the balance with subaccount inclusion', async () => {
    const balance = await client.balance.retrieve({ include_subaccounts: true });

    expect(balance).toEqual({ amount: '10245', currency: 'XOF' });
    expect(server.requests.at(-1)?.url).toBe('/v1/balance?include_subaccounts=true');
  });

  it('retrieves the balance without query parameters', async () => {
    await client.balance.retrieve();

    expect(server.requests.at(-1)?.url).toBe('/v1/balance');
  });
});

describe('Reconciliation API', () => {
  it('lists transactions for a day', async () => {
    const page = await client.reconciliation.listTransactions({
      date: '2022-11-07',
      include_subaccounts: false,
      first: 2,
    });

    expect(page.items[0]?.transaction_id).toBe(TRANSACTION.transaction_id);
    expect(page.page_info.has_next_page).toBe(true);
    expect(server.requests.at(-1)?.url).toBe(
      '/v1/transactions?date=2022-11-07&include_subaccounts=false&first=2',
    );
  });

  it('iterates every page of transactions', async () => {
    const ids: string[] = [];
    for await (const transaction of client.reconciliation.iterateTransactions({
      date: '2022-11-07',
      first: 1,
    })) {
      ids.push(transaction.transaction_id);
    }

    expect(ids).toEqual(['T_V3TFOUE7VU', 'T_2YJNPWMCIY']);
    const urls = server.requests.slice(-2).map((request) => request.url);
    expect(urls).toEqual([
      '/v1/transactions?date=2022-11-07&first=1',
      '/v1/transactions?date=2022-11-07&after=cursor-2&first=1',
    ]);
  });

  it('refunds a transaction', async () => {
    await expect(client.reconciliation.refund('T_1')).resolves.toBeUndefined();

    const captured = server.requests.at(-1);
    expect(captured?.method).toBe('POST');
    expect(captured?.url).toBe('/v1/transactions/T_1/refund');
    expect(captured?.headers['idempotency-key']).toBeDefined();
  });
});
