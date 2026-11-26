import { buildAuthorizationHeader } from '../auth/authentication.js';
import { RequestSigner, SIGNATURE_HEADER } from '../auth/request-signer.js';
import { WaveError, WaveConfigurationError } from '../errors/wave-error.js';
import { WaveRateLimitError } from '../errors/wave-api-error.js';
import type { WaveApiError } from '../errors/wave-api-error.js';
import { parseApiError } from '../errors/error-parser.js';
import {
  WaveAbortError,
  WaveNetworkError,
  WaveTimeoutError,
} from '../errors/wave-network-error.js';
import { assertValidIdempotencyKey, generateIdempotencyKey } from '../idempotency/idempotency.js';
import { computeBackoffDelay, delay } from '../retry/backoff.js';
import { isRetryableStatus, resolveRetryOptions } from '../retry/retry-policy.js';
import type { RequestOptions, RetryOptions, WaveLogger } from '../types/configuration.js';
import type { HttpRequest, OperationDefinition } from './http-request.js';
import { hasEmptyBody, isJsonContentType } from './http-response.js';
import type { HttpResponse } from './http-response.js';
import { buildQueryString } from './query.js';
import type { TransportResponse, WaveTransport } from './transport.js';

/** Default Wave API base URL. */
export const DEFAULT_BASE_URL = 'https://api.wave.com';

/** Default request timeout in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 30000;

const USER_AGENT = 'wave-sdk-typescript/0.1.0';

/**
 * Resolved HTTP client configuration.
 */
export interface HttpClientConfig {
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

interface AttemptSignal {
  readonly signal: AbortSignal;
  readonly timedOut: () => boolean;
  readonly dispose: () => void;
}

/**
 * Shared request pipeline used by every API module.
 *
 * Responsibilities: URL and query construction, single body serialization, authentication, request
 * signing, idempotency headers, timeouts, status validation, error mapping and safe retries.
 */
export class HttpClient {
  readonly #config: HttpClientConfig;
  readonly #signer: RequestSigner | undefined;
  readonly #secrets: readonly string[];

  /**
   * @param config - Resolved client configuration.
   */
  constructor(config: HttpClientConfig) {
    this.#config = config;
    this.#signer =
      config.signingSecret === undefined ? undefined : new RequestSigner(config.signingSecret);
    this.#secrets =
      config.signingSecret === undefined ? [config.apiKey] : [config.apiKey, config.signingSecret];
  }

  /**
   * Executes a request that returns a JSON response body.
   *
   * @typeParam T - Expected response type.
   * @param operation - Retry-safety metadata.
   * @param request - Request definition.
   * @param options - Per-request overrides.
   */
  async request<T>(
    operation: OperationDefinition,
    request: HttpRequest,
    options: RequestOptions = {},
  ): Promise<T> {
    const body = await this.#execute(operation, request, options);
    if (body === undefined) {
      throw new WaveError('Wave API returned an empty response body.', {
        code: 'invalid-response-body',
      });
    }
    return body as T;
  }

  /**
   * Executes a request whose documented response has no body.
   *
   * @param operation - Retry-safety metadata.
   * @param request - Request definition.
   * @param options - Per-request overrides.
   */
  async requestVoid(
    operation: OperationDefinition,
    request: HttpRequest,
    options: RequestOptions = {},
  ): Promise<void> {
    await this.#execute(operation, request, options);
  }

  async #execute(
    operation: OperationDefinition,
    request: HttpRequest,
    options: RequestOptions,
  ): Promise<unknown> {
    if (
      options.timeoutMs !== undefined &&
      (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0)
    ) {
      throw new WaveConfigurationError('timeoutMs must be a positive finite number.');
    }

    const url = `${this.#config.baseUrl}${request.path}${buildQueryString(request.query)}`;
    const serializedBody = request.body === undefined ? undefined : JSON.stringify(request.body);
    const idempotencyKey = this.#resolveIdempotencyKey(
      operation,
      request.idempotencyKey,
      options.idempotencyKey,
    );
    const retry =
      operation.idempotent || options.retry !== undefined
        ? resolveRetryOptions(this.#config.retry, options.retry)
        : false;
    const maxAttempts = retry === false ? 1 : retry.maxRetries + 1;
    const timeoutMs = options.timeoutMs ?? this.#config.timeoutMs;

    for (let attempt = 0; ; attempt += 1) {
      const attemptNumber = attempt + 1;
      const attemptSignal = createAttemptSignal(options.signal, timeoutMs);
      const startedAt = Date.now();

      this.#log('debug', 'wave.request', {
        method: request.method,
        path: request.path,
        attempt: attemptNumber,
      });

      let response: TransportResponse;
      try {
        response = await this.#config.transport.send({
          url,
          method: request.method,
          headers: this.#buildHeaders(serializedBody, idempotencyKey),
          ...(serializedBody === undefined ? {} : { body: serializedBody }),
          signal: attemptSignal.signal,
        });
      } catch (error) {
        attemptSignal.dispose();

        if (attemptSignal.timedOut()) {
          throw new WaveTimeoutError(`Wave API request timed out after ${timeoutMs} ms.`, {
            cause: error,
          });
        }
        if (options.signal?.aborted === true) {
          throw new WaveAbortError('Wave API request was aborted by the caller.', { cause: error });
        }
        if (retry !== false && attempt < maxAttempts - 1) {
          await this.#waitBeforeRetry(attempt, undefined, retry, options.signal, request);
          continue;
        }
        throw new WaveNetworkError('Could not reach the Wave API.', { cause: error });
      }

      attemptSignal.dispose();
      const durationMs = Date.now() - startedAt;
      this.#log('debug', 'wave.response', {
        method: request.method,
        path: request.path,
        status: response.status,
        attempt: attemptNumber,
        durationMs,
      });

      if (response.status >= 200 && response.status < 300) {
        return parseSuccessBody(response);
      }

      const apiError = parseApiError({
        statusCode: response.status,
        bodyText: response.bodyText,
        headers: response.headers,
        secrets: this.#secrets,
      });

      if (retry !== false && isRetryableStatus(response.status) && attempt < maxAttempts - 1) {
        await this.#waitBeforeRetry(attempt, apiError, retry, options.signal, request);
        continue;
      }

      throw apiError;
    }
  }

  #resolveIdempotencyKey(
    operation: OperationDefinition,
    requestKey: string | undefined,
    optionKey: string | undefined,
  ): string | undefined {
    const explicit = optionKey ?? requestKey;
    if (explicit !== undefined) {
      assertValidIdempotencyKey(explicit);
      return explicit;
    }
    if (!operation.requiresIdempotencyKey) {
      return undefined;
    }
    return generateIdempotencyKey();
  }

  #buildHeaders(
    serializedBody: string | undefined,
    idempotencyKey: string | undefined,
  ): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: buildAuthorizationHeader(this.#config.apiKey),
      'User-Agent': USER_AGENT,
    };

    if (serializedBody !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (idempotencyKey !== undefined) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    if (this.#signer !== undefined) {
      headers[SIGNATURE_HEADER] = this.#signer.sign(serializedBody ?? '');
    }

    return headers;
  }

  async #waitBeforeRetry(
    attempt: number,
    error: WaveApiError | undefined,
    retry: RetryOptions,
    signal: AbortSignal | undefined,
    request: HttpRequest,
  ): Promise<void> {
    const retryAfterSeconds =
      error instanceof WaveRateLimitError ? error.retryAfterSeconds : undefined;
    const waitMs =
      retryAfterSeconds === undefined
        ? computeBackoffDelay(attempt, retry)
        : retryAfterSeconds * 1000;

    this.#log('warn', 'wave.retry', {
      method: request.method,
      path: request.path,
      attempt: attempt + 1,
      status: error?.statusCode,
      waitMs,
    });

    await delay(waitMs, signal);
  }

  #log(level: 'debug' | 'warn', message: string, meta: Readonly<Record<string, unknown>>): void {
    const logger = this.#config.logger;
    if (logger === undefined) {
      return;
    }
    try {
      if (level === 'debug') {
        logger.debug?.(message, meta);
      } else {
        logger.warn?.(message, meta);
      }
    } catch {
      // Diagnostics must never break an API request.
    }
  }
}

function parseSuccessBody(response: TransportResponse): unknown {
  const httpResponse: HttpResponse = {
    status: response.status,
    headers: response.headers,
    bodyText: response.bodyText,
  };

  if (hasEmptyBody(httpResponse)) {
    return undefined;
  }
  if (!isJsonContentType(response.headers)) {
    throw new WaveError(`Wave API returned a non-JSON response with HTTP ${response.status}.`, {
      code: 'invalid-response-body',
    });
  }

  try {
    return JSON.parse(response.bodyText) as unknown;
  } catch (cause) {
    throw new WaveError(`Wave API returned invalid JSON with HTTP ${response.status}.`, {
      code: 'invalid-response-body',
      cause,
    });
  }
}

function createAttemptSignal(caller: AbortSignal | undefined, timeoutMs: number): AttemptSignal {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  timer.unref();

  const onAbort = (): void => {
    controller.abort();
  };

  const abortIfCallerAlreadyAborted = (): void => {
    if (caller?.aborted === true) {
      controller.abort();
    }
  };

  if (caller?.aborted === true) {
    controller.abort();
  } else {
    caller?.addEventListener('abort', onAbort, { once: true });
    // Re-check to close the race between the check above and listener registration.
    abortIfCallerAlreadyAborted();
  }

  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      caller?.removeEventListener('abort', onAbort);
    },
  };
}
