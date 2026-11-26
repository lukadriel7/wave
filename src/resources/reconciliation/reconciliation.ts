import type { HttpClient } from '../../core/http/http-client.js';
import type { QueryParameterValue } from '../../core/http/query.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type {
  ListTransactionsQuery,
  Transaction,
  TransactionPage,
} from './reconciliation-types.js';

const LIST_TRANSACTIONS = { idempotent: true, requiresIdempotencyKey: false } as const;
const REFUND_TRANSACTION = { idempotent: true, requiresIdempotencyKey: true } as const;

/**
 * Balance & Reconciliation API operations.
 */
export class ReconciliationResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Retrieves one day of wallet transactions, oldest first.
   *
   * Responses paginate when a day has more than 1000 entries; pass
   * `page_info.end_cursor` as `after` to continue. Use {@link iterateTransactions} to walk all
   * pages.
   *
   * @param query - Day, cursor and subaccount options.
   * @param options - Per-request overrides.
   * @returns One page of transactions.
   */
  listTransactions(
    query: ListTransactionsQuery = {},
    options: RequestOptions = {},
  ): Promise<TransactionPage> {
    return this.#http.request<TransactionPage>(
      LIST_TRANSACTIONS,
      { method: 'GET', path: '/v1/transactions', query: toQuery(query) },
      options,
    );
  }

  /**
   * Iterates every transaction for the requested day, following pagination cursors.
   *
   * @param query - Day and subaccount options; `after` is managed automatically.
   * @param options - Per-request overrides applied to every page request.
   * @yields Each transaction in order.
   */
  async *iterateTransactions(
    query: ListTransactionsQuery = {},
    options: RequestOptions = {},
  ): AsyncGenerator<Transaction, void, undefined> {
    let after = query.after;

    for (;;) {
      const page = await this.listTransactions(
        { ...query, ...(after === undefined ? {} : { after }) },
        options,
      );

      for (const transaction of page.items) {
        yield transaction;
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
   * Refunds a payment received, including fees.
   *
   * Wave documents the endpoint as idempotent and returns an empty body on success.
   *
   * @param transactionId - Transaction identifier to refund.
   * @param options - Per-request overrides.
   */
  refund(transactionId: string, options: RequestOptions = {}): Promise<void> {
    return this.#http.requestVoid(
      REFUND_TRANSACTION,
      {
        method: 'POST',
        path: `/v1/transactions/${encodeURIComponent(transactionId)}/refund`,
      },
      options,
    );
  }
}

function toQuery(query: ListTransactionsQuery): Readonly<Record<string, QueryParameterValue>> {
  const result: Record<string, QueryParameterValue> = {};
  if (query.date !== undefined) {
    result['date'] = query.date;
  }
  if (query.after !== undefined) {
    result['after'] = query.after;
  }
  if (query.include_subaccounts !== undefined) {
    result['include_subaccounts'] = query.include_subaccounts;
  }
  if (query.first !== undefined) {
    result['first'] = query.first;
  }
  return result;
}
