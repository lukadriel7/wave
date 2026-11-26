import { createHmac } from 'node:crypto';
import type { TransportRequest } from '../../src/core/http/transport.js';

/**
 * Recomputes the documented request signature from a recorded transport request.
 *
 * @param secret - Signing secret.
 * @param request - Recorded request whose headers include `Wave-Signature`.
 */
export function isValidRequestSignature(secret: string, request: TransportRequest): boolean {
  const header = findHeader(request.headers, 'wave-signature');
  if (header === undefined) {
    return false;
  }

  const match = /^t=(\d+),v1=([0-9a-f]{64})$/u.exec(header);
  const timestamp = match?.[1];
  const signature = match?.[2];
  if (timestamp === undefined || signature === undefined) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(timestamp, 'utf8')
    .update(request.body ?? '', 'utf8')
    .digest('hex');

  return expected === signature;
}

/**
 * Extracts the timestamp from a `Wave-Signature` header.
 *
 * @param request - Recorded request.
 */
export function signatureTimestamp(request: TransportRequest): number | undefined {
  const header = findHeader(request.headers, 'wave-signature');
  const value = /^t=(\d+),/u.exec(header ?? '')?.[1];
  return value === undefined ? undefined : Number(value);
}

function findHeader(headers: Readonly<Record<string, string>>, name: string): string | undefined {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) {
      return value;
    }
  }
  return undefined;
}
