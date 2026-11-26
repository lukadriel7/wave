import type { TransportRequest, TransportResponse, WaveTransport } from './transport.js';

/**
 * Minimal fetch signature accepted by {@link FetchTransport}.
 *
 * Compatible with the global `fetch` in Node.js 22+ and Bun.
 */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Default transport backed by the global Fetch API.
 *
 * The request body is transmitted verbatim so that the bytes signed by the SDK are the bytes sent
 * over the network.
 */
export class FetchTransport implements WaveTransport {
  readonly #fetch: FetchLike;

  /**
   * @param fetchImplementation - Fetch implementation to use; defaults to `globalThis.fetch`.
   */
  constructor(fetchImplementation: FetchLike = globalThis.fetch) {
    this.#fetch = fetchImplementation;
  }

  /** @inheritdoc */
  async send(request: TransportRequest): Promise<TransportResponse> {
    const init: RequestInit = {
      method: request.method,
      headers: { ...request.headers },
      signal: request.signal,
    };

    if (request.body !== undefined) {
      init.body = request.body;
    }

    const response = await this.#fetch(request.url, init);
    const bodyText = await response.text();

    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    return { status: response.status, headers, bodyText };
  }
}
