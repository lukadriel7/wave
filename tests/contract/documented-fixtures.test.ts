import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  WaveWebhooks,
  computeWebhookSignature,
} from '../../src/resources/webhooks/webhook-verifier.js';
import type {
  AggregatedMerchantsPage,
  CheckoutSession,
  CheckoutSessionCompletedEventData,
  Payout,
  PayoutBatch,
  RecipientVerification,
  TransactionPage,
} from '../../src/index.js';
import type { WebhookEvent } from '../../src/resources/webhooks/webhook-types.js';
import { FakeTransport, createTestClient, jsonResponse } from '../helpers/fake-transport.js';

/**
 * Loads a documented example as its public SDK type.
 *
 * The assertion sits at the fixture boundary; every field used below is then type-checked.
 */
function loadFixture<T>(name: string): T {
  const text = readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
  return JSON.parse(text) as T;
}

describe('documented response fixtures', () => {
  it('parses a succeeded payout', async () => {
    const fixture = loadFixture<Payout>('payout-succeeded.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const payout = await client.payouts.retrieve(fixture.id);

    expect(payout).toEqual(fixture);
    expect(payout.status).toBe('succeeded');
    expect(payout.fee).toBe('5');
    expect(payout.receive_amount).toBe('500');
  });

  it('parses a failed payout with its payout_error', async () => {
    const fixture = loadFixture<Payout>('payout-failed.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const payout = await client.payouts.retrieve(fixture.id);

    expect(payout.status).toBe('failed');
    expect(payout.payout_error?.error_code).toBe('recipient-limit-exceeded');
    expect(payout.payout_error?.error_message).toContain('monthly limit');
  });

  it('parses a completed payout batch with mixed payout states', async () => {
    const fixture = loadFixture<PayoutBatch>('payout-batch.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const batch = await client.payoutBatches.retrieve(fixture.id);

    expect(batch.status).toBe('complete');
    expect(batch.payouts.map((payout) => payout.status)).toEqual([
      'succeeded',
      'processing',
      'failed',
    ]);
    expect(batch.payouts[1]?.aggregated_merchant_id).toBe('am-7lks22ap113t4');
  });

  it('parses a transaction page with reversal and custom fields', async () => {
    const fixture = loadFixture<TransactionPage>('transaction-page.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const page = await client.reconciliation.listTransactions({ date: fixture.date });

    expect(page.date).toBe('2022-11-07');
    expect(page.page_info.has_next_page).toBe(true);
    expect(page.items[0]?.transaction_type).toBe('merchant_payment');
    expect(page.items[0]?.custom_fields).toEqual({ account_number: 'abc-123' });
    expect(page.items[1]?.is_reversal).toBe(true);
    expect(page.items[1]?.amount).toBe('-99');
  });

  it('parses a checkout session with nullable fields', async () => {
    const fixture = loadFixture<CheckoutSession>('checkout-session.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const session = await client.checkout.retrieve(fixture.id);

    expect(session.checkout_status).toBe('complete');
    expect(session.payment_status).toBe('succeeded');
    expect(session.client_reference).toBeNull();
    expect(session.last_payment_error).toBeNull();
    expect(session.when_completed).toBe('2021-12-08T10:15:32Z');
  });

  it('parses a paginated aggregated merchants response', async () => {
    const fixture = loadFixture<AggregatedMerchantsPage>('aggregated-merchants-page.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const page = await client.aggregatedMerchants.list();

    expect(page.page_info.has_next_page).toBe(false);
    expect(page.items.map((merchant) => merchant.business_type)).toEqual(['other', 'fintech']);
    expect(page.items[0]?.payout_fee_structure_name).toBe('one_percent');
    expect(page.items[0]?.business_sector).toBeNull();
    expect(page.items[1]?.business_registration_identifier).toBe('A-12234-M');
  });

  it('parses a restricted recipient verification response', async () => {
    const fixture = loadFixture<RecipientVerification>('verify-recipient.json');
    const transport = new FakeTransport(() => jsonResponse(200, fixture));
    const client = createTestClient(transport);

    const verification = await client.payouts.verifyRecipient({ mobile: '+221761110010' });

    expect(verification).toEqual(fixture);
    expect(verification.within_limits).toBe(true);
    expect(verification.name_match).toBe('NAME_NOT_KNOWN');
  });
});

describe('documented webhook fixtures', () => {
  const SECRET = 'wave_sn_WHS_contract_secret';

  function construct<TData>(body: string): WebhookEvent<TData> {
    const timestamp = 1_700_000_000;
    const signature = computeWebhookSignature(SECRET, timestamp, body);

    return new WaveWebhooks().constructEvent<TData>({
      rawBody: body,
      signatureHeader: `t=${timestamp},v1=${signature}`,
      secret: SECRET,
      nowSeconds: timestamp,
    });
  }

  it('parses checkout.session.completed', () => {
    const body = readFileSync(
      new URL('../fixtures/webhook-checkout-completed.json', import.meta.url),
      'utf8',
    );
    const event = construct<CheckoutSessionCompletedEventData>(body);

    expect(event.id).toBe('EV_QvEZuDSQbLdI');
    expect(event.type).toBe('checkout.session.completed');
    expect(event.data.checkout_status).toBe('complete');
    expect(event.data.transaction_id).toBe('TCN4Y4ZC3FM');
  });

  it('preserves the documented failed-status literals of payment_failed events', () => {
    const body = readFileSync(
      new URL('../fixtures/webhook-checkout-payment-failed.json', import.meta.url),
      'utf8',
    );
    const event = construct<{
      payment_status: 'failed';
      checkout_status: 'failed';
      last_payment_error: { code: string; message: string };
    }>(body);

    expect(event.type).toBe('checkout.session.payment_failed');
    expect(event.data.payment_status).toBe('failed');
    expect(event.data.last_payment_error.code).toBe('insufficient-funds');
  });
});
