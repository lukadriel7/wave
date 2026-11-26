import type { HttpClient } from '../../core/http/http-client.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type {
  CreatePayoutBatchRequest,
  CreatePayoutBatchResponse,
  PayoutBatch,
} from '../payouts/payout-types.js';

const CREATE_BATCH = { idempotent: true, requiresIdempotencyKey: true } as const;
const GET_BATCH = { idempotent: true, requiresIdempotencyKey: false } as const;

/**
 * Payout batch operations.
 */
export class PayoutBatchesResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Submits a payout batch for asynchronous processing.
   *
   * @param request - Payouts to send.
   * @param options - Per-request overrides.
   * @returns The batch identifier; poll {@link retrieve} for results.
   */
  create(
    request: CreatePayoutBatchRequest,
    options: RequestOptions = {},
  ): Promise<CreatePayoutBatchResponse> {
    return this.#http.request<CreatePayoutBatchResponse>(
      CREATE_BATCH,
      { method: 'POST', path: '/v1/payout-batch', body: request },
      options,
    );
  }

  /**
   * Retrieves a payout batch and its individual payouts.
   *
   * Wave's endpoint list writes this path as `/v1/payouts-batch/:id`, while the endpoint section and
   * curl example use `/v1/payout-batch/:id`; this SDK follows the latter.
   *
   * @param batchId - Batch identifier starting with `pb-`.
   * @param options - Per-request overrides.
   * @returns The payout batch.
   */
  retrieve(batchId: string, options: RequestOptions = {}): Promise<PayoutBatch> {
    return this.#http.request<PayoutBatch>(
      GET_BATCH,
      { method: 'GET', path: `/v1/payout-batch/${encodeURIComponent(batchId)}` },
      options,
    );
  }
}
