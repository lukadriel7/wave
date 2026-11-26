import type { Amount, CurrencyCode, Timestamp } from '../../core/types/common.js';

/**
 * Documented checkout session states.
 */
export type CheckoutStatus = 'open' | 'complete' | 'expired';

/**
 * Documented payment states for a checkout session.
 */
export type PaymentStatus = 'processing' | 'cancelled' | 'succeeded';

/**
 * Reason for the last failed payment attempt on a checkout session.
 */
export interface CheckoutPaymentError {
  /** Short machine-readable error code. */
  readonly code: string;
  /** Human-readable description. */
  readonly message: string;
}

/**
 * The Checkout Session object.
 */
export interface CheckoutSession {
  /** Unique session identifier, up to 20 characters. */
  readonly id: string;
  /** Total amount collected from the customer, gross of fees. */
  readonly amount: Amount;
  /** Checkout state. */
  readonly checkout_status: CheckoutStatus;
  /** Caller correlation string, or `null` when not provided. */
  readonly client_reference: string | null;
  /** Three-letter ISO 4217 currency code. */
  readonly currency: CurrencyCode;
  /** URL the customer is sent to when a payment attempt fails. */
  readonly error_url: string;
  /** Reason for the last failed payment attempt, or `null` when none. */
  readonly last_payment_error: CheckoutPaymentError | null;
  /** Business name shown to the customer. */
  readonly business_name: string;
  /** State of the associated payment. */
  readonly payment_status: PaymentStatus;
  /** Wave transaction identifier visible in the customer's app. */
  readonly transaction_id: string;
  /** Aggregated merchant identity used for this checkout, when applicable. */
  readonly aggregated_merchant_id?: string;
  /** Payer restriction currently stored on the session, when set. */
  readonly restrict_payer_mobile?: string;
  /** URL the customer is sent to when the payment succeeds. */
  readonly success_url: string;
  /** URL that opens the Wave app to complete the checkout. */
  readonly wave_launch_url: string;
  /** When the session succeeded or expired; absent while the session is open. */
  readonly when_completed?: Timestamp;
  /** When the session was created. */
  readonly when_created: Timestamp;
  /** When the session expires (30 minutes after creation by default). */
  readonly when_expires: Timestamp;
}

/**
 * Request body for `POST /v1/checkout/sessions`.
 */
export interface CreateCheckoutSessionRequest {
  /** Total amount to collect, gross of fees. */
  readonly amount: Amount;
  /** Three-letter ISO 4217 currency code. */
  readonly currency: CurrencyCode;
  /** Fully qualified HTTPS URL for failed payments. */
  readonly error_url: string;
  /** Fully qualified HTTPS URL for successful payments. */
  readonly success_url: string;
  /** Caller correlation string, up to 255 characters. */
  readonly client_reference?: string;
  /**
   * Restrict payment to the Wave account with this E.164 number.
   *
   * Wave previously named this field `enforce_payer_mobile`; the old name is documented as still
   * accepted but deprecated.
   */
  readonly restrict_payer_mobile?: string;
  /** Aggregated merchant identity; only available to permitted aggregators. */
  readonly aggregated_merchant_id?: string;
}

/**
 * Query parameters for `GET /v1/checkout/sessions/search`.
 */
export interface SearchCheckoutSessionsQuery {
  /** Caller correlation string to search for. */
  readonly client_reference: string;
}

/**
 * Response body of `GET /v1/checkout/sessions/search`.
 */
export interface SearchCheckoutSessionsResponse {
  /** Matching checkout sessions. */
  readonly result: readonly CheckoutSession[];
}
