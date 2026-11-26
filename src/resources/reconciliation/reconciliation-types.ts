import type { Amount, CurrencyCode, PageInfo, Timestamp } from '../../core/types/common.js';
import type { JsonObject } from '../../core/types/json.js';

/**
 * Documented transaction types.
 */
export type TransactionType =
  | 'merchant_payment'
  | 'merchant_payment_refund'
  | 'api_checkout'
  | 'api_checkout_refund'
  | 'api_payout'
  | 'api_payout_reversal'
  | 'bulk_payment'
  | 'bulk_payment_reversal'
  | 'b2b_payment'
  | 'b2b_payment_reversal'
  | 'merchant_sweep'
  | 'remittance'
  | 'remittance_reversal';

/**
 * A wallet transaction returned by `GET /v1/transactions`.
 */
export interface Transaction {
  /** Execution time of the transaction. */
  readonly timestamp: Timestamp;
  /** Unique transaction identifier, up to 20 characters. */
  readonly transaction_id: string;
  /** Transaction type; may be empty. */
  readonly transaction_type?: TransactionType | '';
  /** Amount difference applied to the wallet. */
  readonly amount: Amount;
  /** Fee charged for the transaction. */
  readonly fee: Amount;
  /** Wallet balance after the transaction, when provided. */
  readonly balance?: Amount;
  /** Currency of the transaction amount. */
  readonly currency: CurrencyCode;
  /** Whether this is a reversal or refund of a previous transaction. */
  readonly is_reversal?: boolean;
  /** Name of the counterparty, when provided. */
  readonly counterparty_name?: string;
  /** Mobile number of the counterparty, when provided. */
  readonly counterparty_mobile?: string;
  /** Counterparty identifier for B2B payments, when provided. */
  readonly counterparty_id?: string;
  /** Business user involved in the transaction, when provided. */
  readonly business_user_name?: string;
  /** Mobile number of the business user, when provided. */
  readonly business_user_mobile?: string;
  /** Employee identifier of the business user, when provided. */
  readonly employee_id?: string;
  /** Caller correlation string, when provided. */
  readonly client_reference?: string;
  /** Payment reason, when provided. */
  readonly payment_reason?: string;
  /** Linked Checkout API session identifier, when applicable. */
  readonly checkout_api_session_id?: string;
  /** Bulk payment batch identifier, when applicable. */
  readonly batch_id?: string;
  /** Aggregated merchant identifier, when applicable. */
  readonly aggregated_merchant_id?: string;
  /** Aggregated merchant name, when applicable. */
  readonly aggregated_merchant_name?: string;
  /** Custom key-value fields related to the payment, when provided. */
  readonly custom_fields?: JsonObject;
  /** Subaccount identifier that owns the transaction, when applicable. */
  readonly submerchant_id?: string;
  /** Subaccount name that owns the transaction, when applicable. */
  readonly submerchant_name?: string;
  /** Government tax applied to the transaction (Senegal only). */
  readonly government_tax_amount?: string;
  /** Government tax covered by Wave (Senegal only). */
  readonly government_tax_paid_by_wave?: string;
}

/**
 * Response body of `GET /v1/transactions`.
 */
export interface TransactionPage {
  /** Cursor pagination state. */
  readonly page_info: PageInfo;
  /** Day the transactions belong to, in `YYYY-MM-DD` form. */
  readonly date: string;
  /** Transactions for the day, oldest first. */
  readonly items: readonly Transaction[];
}

/**
 * Query parameters for `GET /v1/transactions`.
 */
export interface ListTransactionsQuery {
  /** Day to fetch, in `YYYY-MM-DD` form; defaults to the current day. */
  readonly date?: string;
  /** Opaque cursor, normally the previous page's `page_info.end_cursor`. */
  readonly after?: string;
  /** Include transactions from readable subaccounts. */
  readonly include_subaccounts?: boolean;
  /** Maximum number of items to retrieve, when the server honours it. */
  readonly first?: number;
}
