import { WaveConfigurationError } from '../errors/wave-error.js';
import type { RetryOptions } from '../types/configuration.js';

/**
 * Default retry policy.
 *
 * Two retries with a one-second base delay and full jitter follow Wave's own guidance to wait a
 * few seconds between retries of idempotent operations.
 */
export const DEFAULT_RETRY_OPTIONS: RetryOptions = Object.freeze({
  maxRetries: 2,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  jitter: true,
});

/**
 * Validates and fills a partial retry configuration.
 *
 * @param options - Partial retry configuration.
 * @returns A complete, validated retry policy.
 */
export function normalizeRetryOptions(options: Partial<RetryOptions>): RetryOptions {
  const merged: RetryOptions = { ...DEFAULT_RETRY_OPTIONS, ...options };

  if (!Number.isInteger(merged.maxRetries) || merged.maxRetries < 0) {
    throw new WaveConfigurationError('retry.maxRetries must be a non-negative integer.');
  }
  if (!Number.isFinite(merged.baseDelayMs) || merged.baseDelayMs < 0) {
    throw new WaveConfigurationError('retry.baseDelayMs must be a non-negative finite number.');
  }
  if (!Number.isFinite(merged.maxDelayMs) || merged.maxDelayMs < 0) {
    throw new WaveConfigurationError('retry.maxDelayMs must be a non-negative finite number.');
  }

  return merged;
}

/**
 * Resolves the retry policy for one request.
 *
 * @param base - Client-level retry policy.
 * @param override - Per-request override.
 * @returns The effective policy, or `false` when retries are disabled.
 */
export function resolveRetryOptions(
  base: RetryOptions | false,
  override: Partial<RetryOptions> | false | undefined,
): RetryOptions | false {
  if (override === false) {
    return false;
  }
  if (override === undefined) {
    return base;
  }
  if (base === false) {
    return normalizeRetryOptions(override);
  }
  return normalizeRetryOptions({ ...base, ...override });
}

/**
 * Whether a status code is safe to retry at the transport level.
 *
 * Wave documents retries for 408, 429 and 5xx responses; other 4xx responses are final.
 *
 * @param status - HTTP status code.
 */
export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/**
 * Parses a `Retry-After` header value.
 *
 * Wave's documentation does not currently describe this header, so it is honoured only when
 * present.
 *
 * @param value - Header value, either delay seconds or an HTTP date.
 * @param nowMs - Current time in milliseconds; injectable for tests.
 * @returns Delay in seconds, or `undefined` when missing or invalid.
 */
export function parseRetryAfter(
  value: string | undefined,
  nowMs: number = Date.now(),
): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds)) {
    return seconds >= 0 ? Math.ceil(seconds) : undefined;
  }

  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) {
    return undefined;
  }
  return Math.max(0, Math.ceil((dateMs - nowMs) / 1000));
}
