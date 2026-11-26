/**
 * A fully prepared transport request.
 *
 * The body is the exact serialized string that was signed, so custom transports must transmit it
 * without re-serializing.
 */
export interface TransportRequest {
  /** Absolute request URL, including any query string. */
  readonly url: string;
  /** HTTP method, for example `GET` or `POST`. */
  readonly method: string;
  /** Request headers, including authentication, idempotency and signature headers. */
  readonly headers: Readonly<Record<string, string>>;
  /** Exact serialized request body, omitted for bodyless requests. */
  readonly body?: string;
  /** Signal that aborts when the caller cancels or the request times out. */
  readonly signal: AbortSignal;
}

/**
 * A raw transport response.
 */
export interface TransportResponse {
  /** HTTP status code. */
  readonly status: number;
  /** Response headers with lowercase names. */
  readonly headers: Readonly<Record<string, string>>;
  /** Response body decoded as UTF-8 text. */
  readonly bodyText: string;
}

/**
 * Pluggable HTTP transport used by the SDK.
 *
 * The default implementation uses the global `fetch` API. Implement this interface to integrate a
 * custom HTTP stack; the SDK still applies authentication, signing, idempotency and retries.
 */
export interface WaveTransport {
  /**
   * Sends a prepared request and resolves with the raw response.
   *
   * Implementations must reject on network failures and must honour the provided abort signal.
   */
  send(request: TransportRequest): Promise<TransportResponse>;
}
