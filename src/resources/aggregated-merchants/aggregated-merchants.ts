import type { HttpClient } from '../../core/http/http-client.js';
import type { QueryParameterValue } from '../../core/http/query.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type {
  AggregatedMerchant,
  AggregatedMerchantRequest,
  AggregatedMerchantsPage,
  ListAggregatedMerchantsQuery,
} from './aggregated-merchant-types.js';

const LIST_MERCHANTS = { idempotent: true, requiresIdempotencyKey: false } as const;
const CREATE_MERCHANT = { idempotent: false, requiresIdempotencyKey: false } as const;
const GET_MERCHANT = { idempotent: true, requiresIdempotencyKey: false } as const;
const UPDATE_MERCHANT = { idempotent: true, requiresIdempotencyKey: false } as const;
const DELETE_MERCHANT = { idempotent: true, requiresIdempotencyKey: false } as const;

/**
 * Aggregated Merchants API operations.
 */
export class AggregatedMerchantsResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Retrieves a page of aggregated merchants available to the account.
   *
   * @param query - Cursor pagination parameters.
   * @param options - Per-request overrides.
   * @returns One page of aggregated merchants.
   */
  list(
    query: ListAggregatedMerchantsQuery = {},
    options: RequestOptions = {},
  ): Promise<AggregatedMerchantsPage> {
    return this.#http.request<AggregatedMerchantsPage>(
      LIST_MERCHANTS,
      { method: 'GET', path: '/v1/aggregated_merchants', query: toQuery(query) },
      options,
    );
  }

  /**
   * Iterates every aggregated merchant, following pagination cursors.
   *
   * @param query - Cursor and page-size options; `after` is managed automatically.
   * @param options - Per-request overrides applied to every page request.
   * @yields Each aggregated merchant.
   */
  async *iterate(
    query: ListAggregatedMerchantsQuery = {},
    options: RequestOptions = {},
  ): AsyncGenerator<AggregatedMerchant, void, undefined> {
    let after = query.after;

    for (;;) {
      const page = await this.list(
        { ...query, ...(after === undefined ? {} : { after }) },
        options,
      );

      for (const merchant of page.items) {
        yield merchant;
      }

      if (!page.page_info.has_next_page) {
        return;
      }

      const nextCursor = page.page_info.end_cursor;
      if (nextCursor === null || nextCursor === after) {
        return;
      }
      after = nextCursor;
    }
  }

  /**
   * Creates an aggregated merchant.
   *
   * Merchant names must be unique. Wave does not document an idempotency mechanism for this
   * endpoint, so the SDK never retries it automatically.
   *
   * @param request - Merchant details.
   * @param options - Per-request overrides.
   * @returns The created merchant.
   */
  create(
    request: AggregatedMerchantRequest,
    options: RequestOptions = {},
  ): Promise<AggregatedMerchant> {
    return this.#http.request<AggregatedMerchant>(
      CREATE_MERCHANT,
      { method: 'POST', path: '/v1/aggregated_merchants', body: request },
      options,
    );
  }

  /**
   * Retrieves a single aggregated merchant.
   *
   * @param merchantId - Merchant identifier starting with `am-`.
   * @param options - Per-request overrides.
   * @returns The aggregated merchant.
   */
  retrieve(merchantId: string, options: RequestOptions = {}): Promise<AggregatedMerchant> {
    return this.#http.request<AggregatedMerchant>(
      GET_MERCHANT,
      { method: 'GET', path: `/v1/aggregated_merchants/${encodeURIComponent(merchantId)}` },
      options,
    );
  }

  /**
   * Updates an aggregated merchant.
   *
   * Wave returns HTTP 403 with `record-locked` once the merchant is locked after review.
   *
   * @param merchantId - Merchant identifier starting with `am-`.
   * @param request - Replacement merchant details.
   * @param options - Per-request overrides.
   * @returns The updated merchant.
   */
  update(
    merchantId: string,
    request: AggregatedMerchantRequest,
    options: RequestOptions = {},
  ): Promise<AggregatedMerchant> {
    return this.#http.request<AggregatedMerchant>(
      UPDATE_MERCHANT,
      {
        method: 'PUT',
        path: `/v1/aggregated_merchants/${encodeURIComponent(merchantId)}`,
        body: request,
      },
      options,
    );
  }

  /**
   * Deletes an aggregated merchant.
   *
   * Wave returns HTTP 204 with no body on success.
   *
   * @param merchantId - Merchant identifier starting with `am-`.
   * @param options - Per-request overrides.
   */
  delete(merchantId: string, options: RequestOptions = {}): Promise<void> {
    return this.#http.requestVoid(
      DELETE_MERCHANT,
      { method: 'DELETE', path: `/v1/aggregated_merchants/${encodeURIComponent(merchantId)}` },
      options,
    );
  }
}

function toQuery(
  query: ListAggregatedMerchantsQuery,
): Readonly<Record<string, QueryParameterValue>> {
  const result: Record<string, QueryParameterValue> = {};
  if (query.first !== undefined) {
    result['first'] = query.first;
  }
  if (query.after !== undefined) {
    result['after'] = query.after;
  }
  return result;
}
