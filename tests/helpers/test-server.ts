import { createServer } from 'node:http';
import type { IncomingHttpHeaders, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TransportRequest } from '../../src/core/http/transport.js';

/**
 * A request captured by the local test server.
 */
export interface CapturedRequest {
  /** HTTP method. */
  readonly method: string;
  /** Request URL including query string. */
  readonly url: string;
  /** Request headers with lowercase names. */
  readonly headers: IncomingHttpHeaders;
  /** Request body decoded as UTF-8. */
  readonly body: string;
}

/**
 * A running local HTTP test server.
 */
export interface TestServer {
  /** Base URL to configure on the SDK client. */
  readonly baseUrl: string;
  /** Requests received so far, in order. */
  readonly requests: CapturedRequest[];
  /** Stops the server. */
  close(): Promise<void>;
}

/**
 * Starts a local HTTP server that records requests.
 *
 * @param handler - Callback that writes the response.
 */
export async function startTestServer(
  handler: (request: CapturedRequest, response: ServerResponse) => void,
): Promise<TestServer> {
  const requests: CapturedRequest[] = [];

  const server = createServer((incoming, response) => {
    const chunks: Buffer[] = [];
    incoming.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    incoming.on('end', () => {
      const captured: CapturedRequest = {
        method: incoming.method ?? 'GET',
        url: incoming.url ?? '/',
        headers: incoming.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      };
      requests.push(captured);
      handler(captured, response);
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Failed to bind the local test server.');
  }
  const { port } = address as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      }),
  };
}

/**
 * Writes a JSON response.
 *
 * @param response - Server response.
 * @param status - HTTP status code.
 * @param body - JSON-serializable body.
 * @param headers - Additional headers.
 */
export function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): void {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(JSON.stringify(body));
}

/**
 * Writes an empty response.
 *
 * @param response - Server response.
 * @param status - HTTP status code.
 */
export function sendEmpty(response: ServerResponse, status = 204): void {
  response.writeHead(status);
  response.end();
}

/**
 * Converts a captured server request into the transport shape used by signature helpers.
 *
 * @param captured - Request captured by {@link startTestServer}.
 */
export function toTransportRequest(captured: CapturedRequest): TransportRequest {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(captured.headers)) {
    if (typeof value === 'string') {
      headers[name.toLowerCase()] = value;
    } else if (Array.isArray(value)) {
      const first = value[0];
      if (first !== undefined) {
        headers[name.toLowerCase()] = first;
      }
    }
  }

  return {
    url: captured.url,
    method: captured.method,
    headers,
    signal: new AbortController().signal,
    ...(captured.body.length === 0 ? {} : { body: captured.body }),
  };
}
