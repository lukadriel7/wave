/**
 * Unified, strongly typed SDK for the Wave Business APIs.
 *
 * @packageDocumentation
 */

export { WaveClient } from './client/wave-client.js';

export type {
  RetryOptions,
  RequestOptions,
  WaveClientOptions,
  WaveLogger,
} from './core/types/configuration.js';
export type {
  Amount,
  CurrencyCode,
  PageInfo,
  PaginatedResponse,
  PhoneNumber,
  Timestamp,
  ValidationErrorDetail,
} from './core/types/common.js';
export type { JsonObject, JsonPrimitive, JsonValue } from './core/types/json.js';

export type { FetchLike } from './core/http/fetch-transport.js';
export { FetchTransport } from './core/http/fetch-transport.js';
export type { TransportRequest, TransportResponse, WaveTransport } from './core/http/transport.js';
export { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS } from './core/http/http-client.js';

export { WaveConfigurationError, WaveError } from './core/errors/wave-error.js';
export type { WaveErrorOptions } from './core/errors/wave-error.js';
export {
  WaveApiError,
  WaveAuthenticationError,
  WaveAuthorizationError,
  WaveConflictError,
  WaveNotFoundError,
  WaveRateLimitError,
  WaveServerError,
  WaveValidationError,
} from './core/errors/wave-api-error.js';
export type {
  WaveApiErrorOptions,
  WaveRateLimitErrorOptions,
} from './core/errors/wave-api-error.js';
export {
  WaveAbortError,
  WaveNetworkError,
  WaveTimeoutError,
} from './core/errors/wave-network-error.js';
export { WaveWebhookVerificationError } from './core/errors/wave-webhook-verification-error.js';
export type { WebhookVerificationFailureReason } from './core/errors/wave-webhook-verification-error.js';
export { REDACTED, redactSecrets } from './core/errors/redact.js';

export { DEFAULT_RETRY_OPTIONS } from './core/retry/retry-policy.js';
export {
  MAX_IDEMPOTENCY_KEY_LENGTH,
  generateIdempotencyKey,
} from './core/idempotency/idempotency.js';

export { PayoutsResource } from './resources/payouts/payouts.js';
export type {
  CreatePayoutBatchRequest,
  CreatePayoutBatchResponse,
  CreatePayoutRequest,
  NameMatch,
  NationalIdMatch,
  Payout,
  PayoutBatch,
  PayoutBatchStatus,
  PayoutError,
  PayoutStatus,
  RecipientVerification,
  SearchPayoutsQuery,
  SearchPayoutsResponse,
  VerifyRecipientRequest,
} from './resources/payouts/payout-types.js';
export { PayoutBatchesResource } from './resources/payout-batches/payout-batches.js';

export { BalanceResource } from './resources/balance/balance.js';
export type { Balance, RetrieveBalanceQuery } from './resources/balance/balance-types.js';

export { ReconciliationResource } from './resources/reconciliation/reconciliation.js';
export type {
  ListTransactionsQuery,
  Transaction,
  TransactionPage,
  TransactionType,
} from './resources/reconciliation/reconciliation-types.js';

export { CheckoutResource } from './resources/checkout/checkout.js';
export type {
  CheckoutPaymentError,
  CheckoutSession,
  CheckoutStatus,
  CreateCheckoutSessionRequest,
  PaymentStatus,
  SearchCheckoutSessionsQuery,
  SearchCheckoutSessionsResponse,
} from './resources/checkout/checkout-types.js';

export { AggregatedMerchantsResource } from './resources/aggregated-merchants/aggregated-merchants.js';
export type {
  AggregatedMerchant,
  AggregatedMerchantRequest,
  AggregatedMerchantsPage,
  BusinessType,
  FeeStructure,
  ListAggregatedMerchantsQuery,
} from './resources/aggregated-merchants/aggregated-merchant-types.js';

export {
  DEFAULT_WEBHOOK_TOLERANCE_SECONDS,
  WaveWebhooks,
  computeWebhookSignature,
  constructWaveWebhookEvent,
  parseWebhookSignatureHeader,
  verifyWaveWebhookSharedSecret,
  verifyWaveWebhookSignature,
} from './resources/webhooks/webhook-verifier.js';
export type {
  VerifySharedSecretInput,
  VerifyWebhookSignatureInput,
} from './resources/webhooks/webhook-verifier.js';
export {
  isKnownWebhookEventType,
  toKnownWebhookEvent,
} from './resources/webhooks/webhook-types.js';
export type {
  B2BPaymentFailedEvent,
  B2BPaymentReceivedEvent,
  B2BPaymentReceivedEventData,
  CheckoutSessionCompletedEvent,
  CheckoutSessionCompletedEventData,
  CheckoutSessionPaymentFailedEvent,
  CheckoutSessionPaymentFailedEventData,
  KnownWebhookEvent,
  KnownWebhookEventType,
  MerchantPaymentReceivedEvent,
  MerchantPaymentReceivedEventData,
  RemittanceDeliveredEvent,
  RemittanceReversedEvent,
  TestWebhookEvent,
  WebhookEvent,
} from './resources/webhooks/webhook-types.js';
