import type { HttpClient } from '../../core/http/http-client.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type {
  CreatePayoutRequest,
  Payout,
  RecipientVerification,
  SearchPayoutsQuery,
  SearchPayoutsResponse,
  VerifyRecipientRequest,
} from './payout-types.js';

const CREATE_PAYOUT = { idempotent: true, requiresIdempotencyKey: true } as const;
const GET_PAYOUT = { idempotent: true, requiresIdempotencyKey: false } as const;
const REVERSE_PAYOUT = { idempotent: true, requiresIdempotencyKey: true } as const;
const VERIFY_RECIPIENT = { idempotent: true, requiresIdempotencyKey: false } as const;

/**
 * Payout API operations.
 */
export class PayoutsResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Sends a payout synchronously.
   *
   * A generated `Idempotency-Key` is reused for every retry of this call, so a transport failure
   * cannot create a duplicate payout.
   *
   * A payout can fail in two documented ways: an HTTP error response, or a `Payout` whose
   * `payout_error` field is populated.
   *
   * @param request - Payout details.
   * @param options - Per-request overrides.
   * @returns The created payout.
   */
  create(request: CreatePayoutRequest, options: RequestOptions = {}): Promise<Payout> {
    return this.#http.request<Payout>(
      CREATE_PAYOUT,
      { method: 'POST', path: '/v1/payout', body: request },
      options,
    );
  }

  /**
   * Retrieves a single payout by identifier.
   *
   * @param payoutId - Payout identifier starting with `pt-`.
   * @param options - Per-request overrides.
   * @returns The payout.
   */
  retrieve(payoutId: string, options: RequestOptions = {}): Promise<Payout> {
    return this.#http.request<Payout>(
      GET_PAYOUT,
      { method: 'GET', path: `/v1/payout/${encodeURIComponent(payoutId)}` },
      options,
    );
  }

  /**
   * Searches payouts by client reference.
   *
   * @param query - Search criteria; only `client_reference` is documented.
   * @param options - Per-request overrides.
   * @returns Matching payouts; the array is empty when nothing matches.
   */
  search(query: SearchPayoutsQuery, options: RequestOptions = {}): Promise<SearchPayoutsResponse> {
    return this.#http.request<SearchPayoutsResponse>(
      GET_PAYOUT,
      {
        method: 'GET',
        path: '/v1/payouts/search',
        query: { client_reference: query.client_reference },
      },
      options,
    );
  }

  /**
   * Reverses a previously executed payout, including fees.
   *
   * Wave allows reversal within three days of creation. The endpoint is idempotent: reversing an
   * already reversed payout succeeds without creating another transaction.
   *
   * @param payoutId - Payout identifier starting with `pt-`.
   * @param options - Per-request overrides.
   */
  reverse(payoutId: string, options: RequestOptions = {}): Promise<void> {
    return this.#http.requestVoid(
      REVERSE_PAYOUT,
      { method: 'POST', path: `/v1/payout/${encodeURIComponent(payoutId)}/reverse` },
      options,
    );
  }

  /**
   * Verifies payout recipient details before sending money.
   *
   * This endpoint is restricted: it is disabled by default and returns HTTP 403 unless Wave has
   * enabled it for your business. Payouts to unregistered numbers still succeed without it.
   *
   * @param request - Recipient details to check.
   * @param options - Per-request overrides.
   * @returns The documented verification result.
   */
  verifyRecipient(
    request: VerifyRecipientRequest,
    options: RequestOptions = {},
  ): Promise<RecipientVerification> {
    return this.#http.request<RecipientVerification>(
      VERIFY_RECIPIENT,
      { method: 'POST', path: '/v1/verify_recipient/', body: request },
      options,
    );
  }
}
