import type { Amount, CurrencyCode, PhoneNumber, Timestamp } from '../../core/types/common.js';
import type { JsonObject } from '../../core/types/json.js';

/**
 * The event envelope Wave sends to a webhook endpoint.
 *
 * @typeParam TData - Event-specific data payload.
 * @typeParam TType - Event type string.
 */
export interface WebhookEvent<TData = unknown, TType extends string = string> {
  /** Unique event identifier; use it to detect duplicate deliveries. */
  readonly id: string;
  /** Event type, for example `checkout.session.completed`. */
  readonly type: TType;
  /** Event-specific data containing the changed state. */
  readonly data: TData;
}

/**
 * Event types documented by Wave.
 */
export type KnownWebhookEventType =
  | 'checkout.session.completed'
  | 'checkout.session.payment_failed'
  | 'b2b.payment_received'
  | 'b2b.payment_failed'
  | 'merchant.payment_received'
  | 'remittance.delivered'
  | 'remittance.reversed'
  | 'test.test_event';

/**
 * Data payload of `checkout.session.completed`.
 */
export interface CheckoutSessionCompletedEventData {
  /** Checkout session identifier. */
  readonly id: string;
  /** Amount collected. */
  readonly amount: Amount;
  /** Currency of the amount. */
  readonly currency: CurrencyCode;
  /** Payment state. */
  readonly payment_status: 'succeeded';
  /** Checkout state. */
  readonly checkout_status: 'complete';
  /** Caller correlation string, when provided. */
  readonly client_reference?: string | null;
  /** Wave transaction identifier. */
  readonly transaction_id: string;
  /** When the payment completed. */
  readonly when_completed: Timestamp;
}

/**
 * Data payload of `checkout.session.payment_failed`.
 *
 * Wave's example returns `payment_status: "failed"` and `checkout_status: "failed"`, which are not
 * part of the documented Checkout Session enums; those literal values are preserved here.
 */
export interface CheckoutSessionPaymentFailedEventData {
  /** Checkout session identifier. */
  readonly id: string;
  /** Payment state as delivered by the event. */
  readonly payment_status: 'failed';
  /** Checkout state as delivered by the event. */
  readonly checkout_status: 'failed';
  /** Reason for the failed attempt. */
  readonly last_payment_error: {
    /** Short machine-readable error code. */
    readonly code: string;
    /** Human-readable description. */
    readonly message: string;
  };
}

/**
 * Data payload of `b2b.payment_received`.
 */
export interface B2BPaymentReceivedEventData {
  /** B2B payment identifier. */
  readonly id: string;
  /** Amount received. */
  readonly amount: Amount;
  /** Currency of the amount. */
  readonly currency: CurrencyCode;
  /** Identifier of the sending business. */
  readonly sender_id: string;
  /** Caller correlation string, when provided. */
  readonly client_reference?: string | null;
  /** When the payment was created. */
  readonly when_created: Timestamp;
}

/**
 * Data payload of `merchant.payment_received`.
 */
export interface MerchantPaymentReceivedEventData {
  /** Transaction identifier. */
  readonly id: string;
  /** Amount received. */
  readonly amount: Amount;
  /** Fee charged for the payment. */
  readonly fee: Amount;
  /** Currency of the amount. */
  readonly currency: CurrencyCode;
  /** Mobile number of the payer. */
  readonly sender_mobile: PhoneNumber;
  /** Name of the receiving business. */
  readonly merchant_name: string;
  /** Custom key-value fields, when provided. */
  readonly custom_fields?: JsonObject;
  /** When the payment was created. */
  readonly when_created: Timestamp;
}

/**
 * Event payload for `checkout.session.completed`.
 */
export type CheckoutSessionCompletedEvent = WebhookEvent<
  CheckoutSessionCompletedEventData,
  'checkout.session.completed'
>;

/**
 * Event payload for `checkout.session.payment_failed`.
 */
export type CheckoutSessionPaymentFailedEvent = WebhookEvent<
  CheckoutSessionPaymentFailedEventData,
  'checkout.session.payment_failed'
>;

/**
 * Event payload for `b2b.payment_received`.
 */
export type B2BPaymentReceivedEvent = WebhookEvent<
  B2BPaymentReceivedEventData,
  'b2b.payment_received'
>;

/**
 * Event payload for `b2b.payment_failed`.
 *
 * Wave does not document the data schema for this event.
 */
export type B2BPaymentFailedEvent = WebhookEvent<unknown, 'b2b.payment_failed'>;

/**
 * Event payload for `merchant.payment_received`.
 */
export type MerchantPaymentReceivedEvent = WebhookEvent<
  MerchantPaymentReceivedEventData,
  'merchant.payment_received'
>;

/**
 * Event payload for `remittance.delivered`.
 *
 * Wave does not document the data schema for this event.
 */
export type RemittanceDeliveredEvent = WebhookEvent<unknown, 'remittance.delivered'>;

/**
 * Event payload for `remittance.reversed`.
 *
 * Wave does not document the data schema for this event.
 */
export type RemittanceReversedEvent = WebhookEvent<unknown, 'remittance.reversed'>;

/**
 * Event payload for the portal-triggered test event.
 */
export type TestWebhookEvent = WebhookEvent<unknown, 'test.test_event'>;

/**
 * Any documented Wave webhook event.
 */
export type KnownWebhookEvent =
  | CheckoutSessionCompletedEvent
  | CheckoutSessionPaymentFailedEvent
  | B2BPaymentReceivedEvent
  | B2BPaymentFailedEvent
  | MerchantPaymentReceivedEvent
  | RemittanceDeliveredEvent
  | RemittanceReversedEvent
  | TestWebhookEvent;

/**
 * Narrows an arbitrary type string to a documented event type.
 *
 * @param type - Event type string from a webhook payload.
 */
export function isKnownWebhookEventType(type: string): type is KnownWebhookEventType {
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.payment_failed':
    case 'b2b.payment_received':
    case 'b2b.payment_failed':
    case 'merchant.payment_received':
    case 'remittance.delivered':
    case 'remittance.reversed':
    case 'test.test_event':
      return true;
    default:
      return false;
  }
}

/**
 * Narrows a parsed event to the documented discriminated union.
 *
 * Event payloads are not validated at runtime because Wave does not publish JSON schemas for them;
 * the returned object keeps the parsed `data` value.
 *
 * @param event - Event returned by `constructEvent` or `constructWaveWebhookEvent`.
 * @returns The typed event, or `undefined` for an undocumented event type.
 */
export function toKnownWebhookEvent(event: WebhookEvent): KnownWebhookEvent | undefined {
  if (!isKnownWebhookEventType(event.type)) {
    return undefined;
  }
  return { id: event.id, type: event.type, data: event.data } as KnownWebhookEvent;
}
