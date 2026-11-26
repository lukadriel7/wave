import type { ServerResponse } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import type { CapturedRequest, TestServer } from '../helpers/test-server.js';
import { sendEmpty, sendJson, startTestServer } from '../helpers/test-server.js';

const MERCHANT = {
  id: 'am-7lks22ap113t4',
  name: 'Moustaphas Groceries',
  business_sector: null,
  business_type: 'other',
  business_registration_identifier: null,
  website_url: 'https://groceries.example.com',
  payout_fee_structure_name: 'one_percent',
  checkout_fee_structure_name: 'one_fifty_bps',
  business_description: 'A grocery store in the heart of the city.',
  manager_name: 'Moustapha',
  when_created: '2022-06-21T09:56:29Z',
  is_locked: true,
} as const;

let server: TestServer;
let client: WaveClient;

function handle(request: CapturedRequest, response: ServerResponse): void {
  const url = new URL(request.url, 'http://localhost');

  if (url.pathname === '/v1/aggregated_merchants' && request.method === 'GET') {
    const after = url.searchParams.get('after');
    if (after === null) {
      sendJson(response, 200, {
        page_info: { has_next_page: true, end_cursor: 'cursor-2' },
        items: [MERCHANT],
      });
      return;
    }
    sendJson(response, 200, {
      page_info: { has_next_page: false, end_cursor: null },
      items: [{ ...MERCHANT, id: 'am-2rtmi4j8973vq', name: 'Fancy Fintech' }],
    });
    return;
  }
  if (url.pathname === '/v1/aggregated_merchants' && request.method === 'POST') {
    sendJson(response, 200, MERCHANT);
    return;
  }
  if (url.pathname === '/v1/aggregated_merchants/am-7lks22ap113t4' && request.method === 'GET') {
    sendJson(response, 200, MERCHANT);
    return;
  }
  if (url.pathname === '/v1/aggregated_merchants/am-7lks22ap113t4' && request.method === 'PUT') {
    sendJson(response, 200, { ...MERCHANT, name: 'Moustaphas Candle Shop' });
    return;
  }
  if (url.pathname === '/v1/aggregated_merchants/am-7lks22ap113t4' && request.method === 'DELETE') {
    sendEmpty(response, 204);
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

describe('Aggregated Merchants API', () => {
  it('lists aggregated merchants', async () => {
    const page = await client.aggregatedMerchants.list({ first: 1 });

    expect(page.items[0]?.id).toBe(MERCHANT.id);
    expect(page.page_info.has_next_page).toBe(true);
    expect(server.requests.at(-1)?.url).toBe('/v1/aggregated_merchants?first=1');
  });

  it('iterates every page of aggregated merchants', async () => {
    const names: string[] = [];
    for await (const merchant of client.aggregatedMerchants.iterate({ first: 1 })) {
      names.push(merchant.name);
    }

    expect(names).toEqual(['Moustaphas Groceries', 'Fancy Fintech']);
    const urls = server.requests.slice(-2).map((request) => request.url);
    expect(urls).toEqual([
      '/v1/aggregated_merchants?first=1',
      '/v1/aggregated_merchants?first=1&after=cursor-2',
    ]);
  });

  it('creates an aggregated merchant', async () => {
    const request = {
      name: 'Moustaphas Groceries',
      business_type: 'other',
      business_description: 'A grocery store in the heart of the city.',
      website_url: 'https://groceries.example.com',
    } as const;

    const merchant = await client.aggregatedMerchants.create(request);

    expect(merchant.id).toBe(MERCHANT.id);
    const captured = server.requests.at(-1);
    expect(captured?.method).toBe('POST');
    expect(captured?.url).toBe('/v1/aggregated_merchants');
    expect(JSON.parse(captured?.body ?? '{}')).toEqual(request);
  });

  it('retrieves an aggregated merchant', async () => {
    await expect(client.aggregatedMerchants.retrieve(MERCHANT.id)).resolves.toEqual(MERCHANT);
    expect(server.requests.at(-1)?.url).toBe(`/v1/aggregated_merchants/${MERCHANT.id}`);
  });

  it('updates an aggregated merchant', async () => {
    const merchant = await client.aggregatedMerchants.update(MERCHANT.id, {
      name: 'Moustaphas Candle Shop',
      business_type: 'other',
      business_description: 'A candle shop.',
    });

    expect(merchant.name).toBe('Moustaphas Candle Shop');
    expect(server.requests.at(-1)?.method).toBe('PUT');
  });

  it('deletes an aggregated merchant', async () => {
    await expect(client.aggregatedMerchants.delete(MERCHANT.id)).resolves.toBeUndefined();

    const captured = server.requests.at(-1);
    expect(captured?.method).toBe('DELETE');
    expect(captured?.url).toBe(`/v1/aggregated_merchants/${MERCHANT.id}`);
  });
});
