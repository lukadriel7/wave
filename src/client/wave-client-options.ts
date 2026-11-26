import { WaveConfigurationError } from '../core/errors/wave-error.js';
import { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS } from '../core/http/http-client.js';
import { FetchTransport } from '../core/http/fetch-transport.js';
import type { WaveTransport } from '../core/http/transport.js';
import { normalizeRetryOptions } from '../core/retry/retry-policy.js';
import type { RetryOptions, WaveClientOptions, WaveLogger } from '../core/types/configuration.js';

/**
 * Validated client configuration used internally.
 */
export interface ResolvedClientOptions {
  /** Normalized base URL without a trailing slash. */
  readonly baseUrl: string;
  /** Wave Business API key. */
  readonly apiKey: string;
  /** Optional signing secret. */
  readonly signingSecret: string | undefined;
  /** HTTP transport. */
  readonly transport: WaveTransport;
  /** Default request timeout in milliseconds. */
  readonly timeoutMs: number;
  /** Default retry policy, or `false` when disabled. */
  readonly retry: RetryOptions | false;
  /** Optional diagnostics logger. */
  readonly logger: WaveLogger | undefined;
}

/**
 * Validates and normalizes {@link WaveClientOptions}.
 *
 * @param options - Caller-provided client options.
 * @returns Resolved configuration with defaults applied.
 */
export function resolveClientOptions(options: WaveClientOptions): ResolvedClientOptions {
  if (typeof options !== 'object' || options === null) {
    throw new WaveConfigurationError('WaveClient options are required.');
  }

  if (typeof options.apiKey !== 'string' || options.apiKey.trim().length === 0) {
    throw new WaveConfigurationError('apiKey must be a non-empty string.');
  }

  if (
    options.signingSecret !== undefined &&
    (typeof options.signingSecret !== 'string' || options.signingSecret.trim().length === 0)
  ) {
    throw new WaveConfigurationError('signingSecret must be a non-empty string when provided.');
  }

  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new WaveConfigurationError('timeoutMs must be a positive finite number.');
  }

  const retry = options.retry === false ? false : normalizeRetryOptions(options.retry ?? {});
  const transport = options.transport ?? new FetchTransport();

  if (typeof transport.send !== 'function') {
    throw new WaveConfigurationError('transport must implement send(request).');
  }

  return {
    baseUrl,
    apiKey: options.apiKey,
    signingSecret: options.signingSecret,
    transport,
    timeoutMs,
    retry,
    logger: options.logger,
  };
}

function normalizeBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new WaveConfigurationError('baseUrl must be a valid absolute URL.');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new WaveConfigurationError('baseUrl must use the http or https scheme.');
  }
  if (url.search.length > 0 || url.hash.length > 0) {
    throw new WaveConfigurationError('baseUrl must not contain a query string or fragment.');
  }

  return url.toString().replace(/\/+$/u, '');
}
