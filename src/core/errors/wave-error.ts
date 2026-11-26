/**
 * Options shared by all SDK errors.
 */
export interface WaveErrorOptions {
  /** Machine-readable error code, when the API or SDK provides one. */
  readonly code?: string;
  /** Underlying error that caused this one. */
  readonly cause?: unknown;
}

/**
 * Base class for every error thrown by the SDK.
 */
export class WaveError extends Error {
  /** Machine-readable error code, when available. */
  readonly code: string | undefined;

  /**
   * @param message - Human-readable description that never contains credentials.
   * @param options - Optional error code and cause.
   */
  constructor(message: string, options: WaveErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code;
  }
}

/**
 * Configuration or caller-input error raised before any request is sent.
 */
export class WaveConfigurationError extends WaveError {}
