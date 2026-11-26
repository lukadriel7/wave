import type { Amount, CurrencyCode } from '../../core/types/common.js';

/**
 * The Balance object.
 */
export interface Balance {
  /** Balance amount. */
  readonly amount: Amount;
  /** Three-letter ISO 4217 currency code. */
  readonly currency: CurrencyCode;
}

/**
 * Query parameters for `GET /v1/balance`.
 */
export interface RetrieveBalanceQuery {
  /** Include readable subaccount balances in the total. */
  readonly include_subaccounts?: boolean;
}
