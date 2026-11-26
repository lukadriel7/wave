import { WaveError } from './wave-error.js';

/**
 * Error raised when a request cannot reach Wave or the connection fails.
 */
export class WaveNetworkError extends WaveError {
  /**
   * @param message - Human-readable description.
   * @param options - Optional underlying cause.
   */
  constructor(message: string, options: { readonly cause?: unknown } = {}) {
    super(message, options.cause === undefined ? {} : { cause: options.cause });
  }
}

/**
 * Error raised when a request exceeds its configured timeout.
 */
export class WaveTimeoutError extends WaveNetworkError {}

/**
 * Error raised when the caller aborts a request through an `AbortSignal`.
 */
export class WaveAbortError extends WaveError {}
