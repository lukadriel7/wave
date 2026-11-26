import type { JsonObject } from './json.js';

/**
 * A monetary amount.
 *
 * Wave serializes amounts as strings to preserve precision; the SDK keeps that representation
 * unchanged. The Payout API requires whole numbers, while the Balance and Checkout APIs allow up to
 * two decimal places depending on the currency (XOF does not allow decimals).
 */
export type Amount = string;

/**
 * A currency identifier.
 *
 * Wave uses ISO 4217 three-letter uppercase codes, for example `XOF` for the West African Franc.
 */
export type CurrencyCode = string;

/**
 * A timestamp.
 *
 * Wave returns ISO 8601 UTC timestamps with second precision, for example `2022-06-20T17:17:11Z`.
 */
export type Timestamp = string;

/**
 * A phone number in E.164 format, including the leading `+` country code.
 */
export type PhoneNumber = string;

/**
 * Pagination information returned by cursor-paginated Wave endpoints.
 */
export interface PageInfo {
  /** Whether another page of results exists after the current one. */
  readonly has_next_page: boolean;
  /** Opaque cursor to pass as `after` on the next request, or `null` when unavailable. */
  readonly end_cursor: string | null;
}

/**
 * A cursor-paginated Wave response.
 *
 * @typeParam TItem - The item type returned by the endpoint; this varies per API.
 */
export interface PaginatedResponse<TItem> {
  /** Pagination state for the current page. */
  readonly page_info: PageInfo;
  /** Items in the current page. */
  readonly items: readonly TItem[];
}

/**
 * A single field-level validation error returned in a documented error envelope.
 */
export interface ValidationErrorDetail {
  /** Location of the offending value, for example `['currency']` or `['payments', 1, 'mobile']`. */
  readonly loc: readonly (string | number)[];
  /** Human-readable description of the validation problem. */
  readonly msg: string;
  /** Machine-readable validation error type, when provided. */
  readonly type?: string;
  /** Additional validation context, when provided. */
  readonly ctx?: JsonObject;
}
