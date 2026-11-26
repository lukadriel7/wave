import type { HttpClient } from '../../core/http/http-client.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type {
  CheckoutSession,
  CreateCheckoutSessionRequest,
  SearchCheckoutSessionsQuery,
  SearchCheckoutSessionsResponse,
} from './checkout-types.js';

const CREATE_SESSION = { idempotent: false, requiresIdempotencyKey: false } as const;
const GET_SESSION = { idempotent: true, requiresIdempotencyKey: false } as const;
const REFUND_SESSION = { idempotent: true, requiresIdempotencyKey: true } as const;
const EXPIRE_SESSION = { idempotent: false, requiresIdempotencyKey: false } as const;

/**
 * Checkout API operations.
 */
export class CheckoutResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Creates a checkout session.
   *
   * Wave does not document an idempotency mechanism for this endpoint, so the SDK never retries it
   * automatically. Redirect the customer to `wave_launch_url` in a browser (not a webview).
   *
   * @param request - Session details.
   * @param options - Per-request overrides.
   * @returns The created checkout session.
   */
  createSession(
    request: CreateCheckoutSessionRequest,
    options: RequestOptions = {},
  ): Promise<CheckoutSession> {
    return this.#http.request<CheckoutSession>(
      CREATE_SESSION,
      { method: 'POST', path: '/v1/checkout/sessions', body: request },
      options,
    );
  }

  /**
   * Retrieves a checkout session by identifier.
   *
   * @param sessionId - Session identifier starting with `cos-`.
   * @param options - Per-request overrides.
   * @returns The checkout session.
   */
  retrieve(sessionId: string, options: RequestOptions = {}): Promise<CheckoutSession> {
    return this.#http.request<CheckoutSession>(
      GET_SESSION,
      { method: 'GET', path: `/v1/checkout/sessions/${encodeURIComponent(sessionId)}` },
      options,
    );
  }

  /**
   * Retrieves a checkout session by its Wave transaction identifier.
   *
   * @param transactionId - Transaction identifier starting with `T_`.
   * @param options - Per-request overrides.
   * @returns The checkout session.
   */
  retrieveByTransactionId(
    transactionId: string,
    options: RequestOptions = {},
  ): Promise<CheckoutSession> {
    return this.#http.request<CheckoutSession>(
      GET_SESSION,
      {
        method: 'GET',
        path: '/v1/checkout/sessions',
        query: { transaction_id: transactionId },
      },
      options,
    );
  }

  /**
   * Searches checkout sessions by client reference.
   *
   * @param query - Search criteria.
   * @param options - Per-request overrides.
   * @returns Matching checkout sessions.
   */
  search(
    query: SearchCheckoutSessionsQuery,
    options: RequestOptions = {},
  ): Promise<SearchCheckoutSessionsResponse> {
    return this.#http.request<SearchCheckoutSessionsResponse>(
      GET_SESSION,
      {
        method: 'GET',
        path: '/v1/checkout/sessions/search',
        query: { client_reference: query.client_reference },
      },
      options,
    );
  }

  /**
   * Refunds the payment associated with a checkout session.
   *
   * Refunding twice returns HTTP 200 without creating another transaction.
   *
   * @param sessionId - Session identifier starting with `cos-`.
   * @param options - Per-request overrides.
   */
  refund(sessionId: string, options: RequestOptions = {}): Promise<void> {
    return this.#http.requestVoid(
      REFUND_SESSION,
      {
        method: 'POST',
        path: `/v1/checkout/sessions/${encodeURIComponent(sessionId)}/refund`,
      },
      options,
    );
  }

  /**
   * Expires an open checkout session.
   *
   * Wave documents HTTP 409 when the session is already complete or expired, so retries are not
   * performed automatically.
   *
   * @param sessionId - Session identifier starting with `cos-`.
   * @param options - Per-request overrides.
   */
  expire(sessionId: string, options: RequestOptions = {}): Promise<void> {
    return this.#http.requestVoid(
      EXPIRE_SESSION,
      {
        method: 'POST',
        path: `/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
      },
      options,
    );
  }
}
