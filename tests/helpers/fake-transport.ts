import { WaveClient } from '../../src/client/wave-client.js';
import type {
  TransportRequest,
  TransportResponse,
  WaveTransport,
} from '../../src/core/http/transport.js';
import type { RetryOptions, WaveLogger } from '../../src/core/types/configuration.js';

/**
 * Handler invoked for each transport call; `attempt` is zero-based.
 */
export type TransportHandler = (
  request: TransportRequest,
  attempt: number,
) => TransportResponse | Promise<TransportResponse>;

/**
 * Transport that records requests and delegates responses to a handler.
 */
export class FakeTransport implements WaveTransport {
  readonly requests: TransportRequest[] = [];
  readonly #handler: TransportHandler;

  constructor(handler: TransportHandler) {
    this.#handler = handler;
  }

  async send(request: TransportRequest): Promise<TransportResponse> {
    this.requests.push(request);
    return this.#handler(request, this.requests.length - 1);
  }
}

/**
 * Builds a successful JSON transport response.
 *
 * @param status - HTTP status code.
 * @param body - JSON-serializable body.
 * @param headers - Additional response headers.
 */
export function jsonResponse(
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): TransportResponse {
  return {
    status,
    headers: { 'content-type': 'application/json', ...headers },
    bodyText: JSON.stringify(body),
  };
}

/**
 * Builds a response with an empty body.
 *
 * @param status - HTTP status code.
 */
export function emptyResponse(status = 204): TransportResponse {
  return { status, headers: {}, bodyText: '' };
}

/**
 * Overrides accepted by {@link createTestClient}.
 */
export interface TestClientOverrides {
  readonly signingSecret?: string;
  readonly baseUrl?: string;
  readonly retry?: Partial<RetryOptions> | false;
  readonly logger?: WaveLogger;
  readonly timeoutMs?: number;
}

/**
 * Creates a client wired to a fake transport.
 *
 * @param transport - Fake transport.
 * @param overrides - Optional client overrides.
 */
export function createTestClient(
  transport: WaveTransport,
  overrides: TestClientOverrides = {},
): WaveClient {
  return new WaveClient({
    apiKey: 'wave_sn_test_api_key',
    transport,
    retry: overrides.retry ?? false,
    ...(overrides.signingSecret === undefined ? {} : { signingSecret: overrides.signingSecret }),
    ...(overrides.baseUrl === undefined ? {} : { baseUrl: overrides.baseUrl }),
    ...(overrides.logger === undefined ? {} : { logger: overrides.logger }),
    ...(overrides.timeoutMs === undefined ? {} : { timeoutMs: overrides.timeoutMs }),
  });
}
