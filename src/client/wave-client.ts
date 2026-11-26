import { HttpClient } from '../core/http/http-client.js';
import type { WaveClientOptions } from '../core/types/configuration.js';
import { AggregatedMerchantsResource } from '../resources/aggregated-merchants/aggregated-merchants.js';
import { BalanceResource } from '../resources/balance/balance.js';
import { CheckoutResource } from '../resources/checkout/checkout.js';
import { PayoutBatchesResource } from '../resources/payout-batches/payout-batches.js';
import { PayoutsResource } from '../resources/payouts/payouts.js';
import { ReconciliationResource } from '../resources/reconciliation/reconciliation.js';
import { WaveWebhooks } from '../resources/webhooks/webhook-verifier.js';
import { resolveClientOptions } from './wave-client-options.js';

/**
 * Unified entry point for the Wave Business APIs.
 *
 * The client is intended for trusted server-side environments. It never persists credentials and
 * never exposes them through errors or logs.
 *
 * @example
 * ```ts
 * const wave = new WaveClient({ apiKey: process.env.WAVE_API_KEY! });
 * const payout = await wave.payouts.create({
 *   currency: 'XOF',
 *   receive_amount: '5000',
 *   name: 'John Doe',
 *   mobile: '+2250700000000',
 * });
 * ```
 */
export class WaveClient {
  /** Payout API operations. */
  readonly payouts: PayoutsResource;
  /** Payout batch operations. */
  readonly payoutBatches: PayoutBatchesResource;
  /** Balance API operations. */
  readonly balance: BalanceResource;
  /** Transaction listing and refund operations. */
  readonly reconciliation: ReconciliationResource;
  /** Checkout API operations. */
  readonly checkout: CheckoutResource;
  /** Aggregated Merchants API operations. */
  readonly aggregatedMerchants: AggregatedMerchantsResource;
  /** Local webhook signature verification helpers; no HTTP calls are made. */
  readonly webhooks: WaveWebhooks;

  /**
   * @param options - API credentials and transport configuration.
   * @throws WaveConfigurationError when required options are missing or invalid.
   */
  constructor(options: WaveClientOptions) {
    const resolved = resolveClientOptions(options);

    const http = new HttpClient({
      baseUrl: resolved.baseUrl,
      apiKey: resolved.apiKey,
      signingSecret: resolved.signingSecret,
      transport: resolved.transport,
      timeoutMs: resolved.timeoutMs,
      retry: resolved.retry,
      logger: resolved.logger,
    });

    this.payouts = new PayoutsResource(http);
    this.payoutBatches = new PayoutBatchesResource(http);
    this.balance = new BalanceResource(http);
    this.reconciliation = new ReconciliationResource(http);
    this.checkout = new CheckoutResource(http);
    this.aggregatedMerchants = new AggregatedMerchantsResource(http);
    this.webhooks = new WaveWebhooks();
  }
}
