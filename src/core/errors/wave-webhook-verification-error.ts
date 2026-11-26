import { WaveError } from './wave-error.js';

/**
 * Reason a webhook request failed verification.
 */
export type WebhookVerificationFailureReason =
  | 'missing-header'
  | 'invalid-format'
  | 'invalid-payload'
  | 'no-matching-signature'
  | 'timestamp-too-old';

/**
 * Error raised when an incoming webhook cannot be verified as originating from Wave.
 */
export class WaveWebhookVerificationError extends WaveError {
  /** Specific verification failure. */
  readonly reason: WebhookVerificationFailureReason;

  /**
   * @param reason - Specific verification failure.
   * @param message - Human-readable description that never contains the webhook secret.
   */
  constructor(reason: WebhookVerificationFailureReason, message: string) {
    super(message, { code: `webhook-${reason}` });
    this.reason = reason;
  }
}
