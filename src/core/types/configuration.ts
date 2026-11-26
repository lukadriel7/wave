import type { WaveTransport } from '../http/transport.js';

/**
 * Retry policy configuration.
 */
export interface RetryOptions {
  /** Maximum number of retries after the initial attempt. */
  readonly maxRetries: number;
  /** Base delay before the first retry, in milliseconds. */
  readonly baseDelayMs: number;
  /** Upper bound for any single backoff delay, in milliseconds. */
  readonly maxDelayMs: number;
  /** Whether to apply full jitter to computed delays. */
  readonly jitter: boolean;
}

/**
 * Structured logger used for request diagnostics.
 *
 * The SDK only passes request metadata (method, path, status, attempt, duration). It never passes
 * headers, bodies, API keys, signing secrets or webhook secrets.
 */
export interface WaveLogger {
  /** Diagnostic detail useful while integrating. */
  debug?(message: string, meta?: Readonly<Record<string, unknown>>): void;
  /** Non-fatal information, such as a scheduled retry. */
  info?(message: string, meta?: Readonly<Record<string, unknown>>): void;
  /** Recoverable problem, such as a retry after a server error. */
  warn?(message: string, meta?: Readonly<Record<string, unknown>>): void;
  /** Fatal problem for a single request. */
  error?(message: string, meta?: Readonly<Record<string, unknown>>): void;
}

/**
 * Configuration for {@link WaveClient}.
 */
export interface WaveClientOptions {
  /**
   * Wave Business API key, sent as `Authorization: Bearer <apiKey>`.
   *
   * The SDK is intended for trusted server-side environments; never expose this key in browser or
   * mobile bundles.
   */
  readonly apiKey: string;
  /**
   * Signing secret configured on the API key, used to send `Wave-Signature` on every request.
   *
   * When omitted, no signature header is generated.
   */
  readonly signingSecret?: string;
  /** Base URL of the API; defaults to `https://api.wave.com`. */
  readonly baseUrl?: string;
  /** Per-request timeout in milliseconds; defaults to 30000. */
  readonly timeoutMs?: number;
  /** Retry policy, or `false` to disable retries. Defaults to two retries. */
  readonly retry?: Partial<RetryOptions> | false;
  /** Custom transport; defaults to a global-fetch transport. */
  readonly transport?: WaveTransport;
  /** Optional diagnostics logger that never receives secrets. */
  readonly logger?: WaveLogger;
}

/**
 * Per-request overrides.
 */
export interface RequestOptions {
  /** Timeout for this request in milliseconds. */
  readonly timeoutMs?: number;
  /** Caller abort signal; aborting rejects with `WaveAbortError`. */
  readonly signal?: AbortSignal;
  /**
   * Idempotency key for this logical operation.
   *
   * When omitted, the SDK generates a random UUID for operations that require one and reuses that
   * key for every retry of the same call.
   */
  readonly idempotencyKey?: string;
  /**
   * Retry overrides for this request.
   *
   * Passing a value for a non-idempotent operation asserts that retrying is safe; the SDK does not
   * make that judgement for you.
   */
  readonly retry?: Partial<RetryOptions> | false;
}
