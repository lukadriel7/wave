import { describe, expect, it } from 'vitest';
import { FakeTransport, createTestClient, jsonResponse } from '../helpers/fake-transport.js';

const TRANSACTION = {
  timestamp: '2022-11-07T14:41:15Z',
  transaction_id: 'T_1',
  amount: '99',
  fee: '1',
  currency: 'XOF',
} as const;

describe('cursor pagination guards', () => {
  it('stops transaction iteration when has_next_page is true but the cursor is null', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(200, {
        page_info: { has_next_page: true, end_cursor: null },
        date: '2022-11-07',
        items: [TRANSACTION],
      }),
    );
    const client = createTestClient(transport);
    const ids: string[] = [];

    for await (const transaction of client.reconciliation.iterateTransactions()) {
      ids.push(transaction.transaction_id);
    }

    expect(ids).toEqual(['T_1']);
    expect(transport.requests).toHaveLength(1);
  });

  it('stops transaction iteration when the cursor does not advance', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(200, {
        page_info: { has_next_page: true, end_cursor: 'same-cursor' },
        date: '2022-11-07',
        items: [TRANSACTION],
      }),
    );
    const client = createTestClient(transport);
    const iterator = client.reconciliation.iterateTransactions({ after: 'same-cursor' });

    expect((await iterator.next()).done).toBe(false);
    expect((await iterator.next()).done).toBe(true);
    expect(transport.requests).toHaveLength(1);
  });

  it('stops aggregated merchant iteration on a repeated cursor', async () => {
    const transport = new FakeTransport(() =>
      jsonResponse(200, {
        page_info: { has_next_page: true, end_cursor: 'same-cursor' },
        items: [
          {
            id: 'am-1',
            name: 'Merchant',
            business_type: 'other',
            business_description: 'Description.',
            payout_fee_structure_name: 'one_percent',
            checkout_fee_structure_name: 'one_percent',
            is_locked: false,
            when_created: '2022-06-21T09:56:29Z',
          },
        ],
      }),
    );
    const client = createTestClient(transport);
    const iterator = client.aggregatedMerchants.iterate({ after: 'same-cursor' });

    expect((await iterator.next()).done).toBe(false);
    expect((await iterator.next()).done).toBe(true);
    expect(transport.requests).toHaveLength(1);
  });
});
