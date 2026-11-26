import type { HttpClient } from '../../core/http/http-client.js';
import type { RequestOptions } from '../../core/types/configuration.js';
import type { Balance, RetrieveBalanceQuery } from './balance-types.js';

const GET_BALANCE = { idempotent: true, requiresIdempotencyKey: false } as const;

/**
 * Balance API operations.
 */
export class BalanceResource {
  readonly #http: HttpClient;

  /** @param http - Shared HTTP pipeline. */
  constructor(http: HttpClient) {
    this.#http = http;
  }

  /**
   * Retrieves the balance of the wallet associated with the API key.
   *
   * @param query - Optional subaccount inclusion.
   * @param options - Per-request overrides.
   * @returns The wallet balance.
   */
  retrieve(query: RetrieveBalanceQuery = {}, options: RequestOptions = {}): Promise<Balance> {
    return this.#http.request<Balance>(
      GET_BALANCE,
      {
        method: 'GET',
        path: '/v1/balance',
        query:
          query.include_subaccounts === undefined
            ? {}
            : { include_subaccounts: query.include_subaccounts },
      },
      options,
    );
  }
}
