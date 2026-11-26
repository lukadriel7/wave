import type { ValidationErrorDetail } from '../types/common.js';
import { WaveError } from './wave-error.js';

/**
 * Options for API errors.
 */
export interface WaveApiErrorOptions {
  /** HTTP status code returned by Wave. */
  readonly statusCode: number;
  /** Wave error code, preserved verbatim. */
  readonly code?: string;
  /** Field-level validation details, when documented. */
  readonly details?: readonly ValidationErrorDetail[];
  /** Raw response body, preserved for diagnostics. */
  readonly rawBody?: string;
  /** Response headers with lowercase names. */
  readonly responseHeaders?: Readonly<Record<string, string>>;
}

/**
 * Base class for errors returned by the Wave API.
 */
export class WaveApiError extends WaveError {
  /** HTTP status code returned by Wave. */
  readonly statusCode: number;
  /** Field-level validation details, when documented. */
  readonly details: readonly ValidationErrorDetail[] | undefined;
  /** Raw response body preserved for diagnostics, with known credentials redacted. */
  readonly rawBody: string | undefined;
  /** Response headers with lowercase names. */
  readonly responseHeaders: Readonly<Record<string, string>> | undefined;

  /**
   * @param message - Human-readable description that never contains credentials.
   * @param options - Status code and preserved API error metadata.
   */
  constructor(message: string, options: WaveApiErrorOptions) {
    super(message, options.code === undefined ? {} : { code: options.code });
    this.statusCode = options.statusCode;
    this.details = options.details;
    this.rawBody = options.rawBody;
    this.responseHeaders = options.responseHeaders;
  }
}

/**
 * Error returned when the API key or request signature is rejected (HTTP 401).
 */
export class WaveAuthenticationError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: Omit<WaveApiErrorOptions, 'statusCode'>) {
    super(message, { ...options, statusCode: 401 });
  }
}

/**
 * Error returned when the key lacks permission for the request, the wallet cannot use the API, or
 * the source IP is not allowlisted (HTTP 403).
 */
export class WaveAuthorizationError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: Omit<WaveApiErrorOptions, 'statusCode'>) {
    super(message, { ...options, statusCode: 403 });
  }
}

/**
 * Error returned when the requested resource does not exist (HTTP 404).
 */
export class WaveNotFoundError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: Omit<WaveApiErrorOptions, 'statusCode'>) {
    super(message, { ...options, statusCode: 404 });
  }
}

/**
 * Error returned for a malformed or semantically invalid request (HTTP 400 or 422).
 */
export class WaveValidationError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: WaveApiErrorOptions) {
    super(message, options);
  }
}

/**
 * Error returned when the request conflicts with the current resource state (HTTP 409).
 */
export class WaveConflictError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: Omit<WaveApiErrorOptions, 'statusCode'>) {
    super(message, { ...options, statusCode: 409 });
  }
}

/**
 * Options for rate-limit errors.
 */
export interface WaveRateLimitErrorOptions extends Omit<WaveApiErrorOptions, 'statusCode'> {
  /** Retry delay parsed from a `Retry-After` response header, when present. */
  readonly retryAfterSeconds?: number;
}

/**
 * Error returned when the rate limit is exceeded (HTTP 429).
 */
export class WaveRateLimitError extends WaveApiError {
  /** Retry delay parsed from `Retry-After`, when Wave provides one. */
  readonly retryAfterSeconds: number | undefined;

  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata and optional retry delay.
   */
  constructor(message: string, options: WaveRateLimitErrorOptions) {
    super(message, { ...options, statusCode: 429 });
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

/**
 * Error returned when Wave fails to process a valid request (HTTP 5xx).
 */
export class WaveServerError extends WaveApiError {
  /**
   * @param message - Human-readable description.
   * @param options - Preserved API error metadata.
   */
  constructor(message: string, options: WaveApiErrorOptions) {
    super(message, options);
  }
}
