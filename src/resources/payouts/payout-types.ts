import type { Amount, CurrencyCode, PhoneNumber, Timestamp } from '../../core/types/common.js';

/**
 * Documented payout states.
 *
 * - `processing`: submitted, execution in progress.
 * - `succeeded`: money reached the recipient.
 * - `failed`: execution failed; inspect `payout_error`.
 * - `reversed`: the payout was reversed.
 */
export type PayoutStatus = 'processing' | 'succeeded' | 'failed' | 'reversed';

/**
 * Failure details attached to an individual payout.
 *
 * Wave uses this both for failed payouts and for payouts that fail inside a batch.
 */
export interface PayoutError {
  /** Machine-readable error code; see the Payout API error list. */
  readonly error_code: string;
  /** Human-readable description, when provided. */
  readonly error_message?: string;
}

/**
 * Request body for `POST /v1/payout`.
 */
export interface CreatePayoutRequest {
  /** Currency of the payout; the business wallet and recipient must be in the same country. */
  readonly currency: CurrencyCode;
  /** Amount paid to the recipient, net of fees. Payout amounts must be whole numbers. */
  readonly receive_amount: Amount;
  /** Recipient phone number in E.164 format. */
  readonly mobile: PhoneNumber;
  /** Recipient name, up to 255 characters; may be used for verification. */
  readonly name?: string;
  /** Recipient national ID, up to 255 characters. */
  readonly national_id?: string;
  /** Payment reason shown to the customer, up to 40 characters. */
  readonly payment_reason?: string;
  /** Caller correlation string, up to 255 characters. */
  readonly client_reference?: string;
  /** Aggregated merchant identity; only available to permitted aggregators. */
  readonly aggregated_merchant_id?: string;
}

/**
 * A payout object returned by the Payout API.
 */
export interface Payout {
  /** Unique payout identifier, up to 20 characters. */
  readonly id: string;
  /** Payout currency. */
  readonly currency: CurrencyCode;
  /** Amount paid to the recipient, net of fees. */
  readonly receive_amount: Amount;
  /** Fee charged for the payout. */
  readonly fee: Amount;
  /** Recipient phone number in E.164 format. */
  readonly mobile: PhoneNumber;
  /** Current payout state. */
  readonly status: PayoutStatus;
  /** When the payout request was recorded (not when the money moved). */
  readonly timestamp: Timestamp;
  /** Recipient name, when provided. */
  readonly name?: string;
  /** Recipient national ID, when provided. */
  readonly national_id?: string;
  /** Caller correlation string, when provided. */
  readonly client_reference?: string;
  /** Payment reason, when provided. */
  readonly payment_reason?: string;
  /** Aggregated merchant identity used for this payout, when applicable. */
  readonly aggregated_merchant_id?: string;
  /** Failure details; only populated when `status` is `failed`. */
  readonly payout_error?: PayoutError;
}

/**
 * Query parameters for `GET /v1/payouts/search`.
 *
 * The Payout API currently documents search by client reference only.
 */
export interface SearchPayoutsQuery {
  /** Caller correlation string to search for. */
  readonly client_reference: string;
}

/**
 * Response body of `GET /v1/payouts/search`.
 */
export interface SearchPayoutsResponse {
  /** Matching payouts; empty when nothing matches. */
  readonly result: readonly Payout[];
}

/**
 * Request body for `POST /v1/payout-batch`.
 */
export interface CreatePayoutBatchRequest {
  /** Payouts to send; each item uses the single-payout request shape. */
  readonly payouts: readonly CreatePayoutRequest[];
}

/**
 * Response body of `POST /v1/payout-batch`.
 */
export interface CreatePayoutBatchResponse {
  /** Batch identifier used to poll the retrieve endpoint. */
  readonly id: string;
}

/**
 * Documented payout batch states.
 *
 * Batches have no success/failure status of their own; inspect each payout's `payout_error`.
 */
export type PayoutBatchStatus = 'processing' | 'complete';

/**
 * A payout batch returned by `GET /v1/payout-batch/:id`.
 */
export interface PayoutBatch {
  /** Batch identifier. */
  readonly id: string;
  /** Batch state. */
  readonly status: PayoutBatchStatus;
  /** Payouts in the batch, each with the single-payout response shape. */
  readonly payouts: readonly Payout[];
}

/**
 * Outcome of comparing a provided name with Wave's records.
 */
export type NameMatch = 'MATCH' | 'NO_MATCH' | 'NAME_NOT_KNOWN';

/**
 * Outcome of comparing a provided national ID with Wave's records.
 */
export type NationalIdMatch = 'MATCH' | 'NO_MATCH' | 'ID_NOT_KNOWN';

/**
 * Request body for the restricted `POST /v1/verify_recipient/` endpoint.
 *
 * This endpoint is disabled by default and enabled case by case for businesses with a documented
 * compliance justification; it returns HTTP 403 without access.
 */
export interface VerifyRecipientRequest {
  /** Recipient phone number in E.164 format. */
  readonly mobile: PhoneNumber;
  /** Name to compare with Wave's records. */
  readonly name?: string;
  /** National ID to compare with Wave's records. */
  readonly national_id?: string;
  /** Hypothetical amount, used to check balance and inflow limits. */
  readonly amount?: Amount;
  /** Currency of the hypothetical amount. */
  readonly currency?: CurrencyCode;
}

/**
 * Response body of `POST /v1/verify_recipient/`.
 */
export interface RecipientVerification {
  /** Whether the payout is likely to succeed; `null` when amount and currency were not provided. */
  readonly within_limits: boolean | null;
  /** Name comparison result; `null` when no name was provided. */
  readonly name_match: NameMatch | null;
  /** National ID comparison result; only included when ID verification is enabled. */
  readonly national_id_match?: NationalIdMatch | null;
}
