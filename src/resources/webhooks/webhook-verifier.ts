import { createHmac, timingSafeEqual } from 'node:crypto';
import { WaveConfigurationError } from '../../core/errors/wave-error.js';
import { WaveWebhookVerificationError } from '../../core/errors/wave-webhook-verification-error.js';
import type { WebhookEvent } from './webhook-types.js';

/** Default replay window for webhook timestamps, matching Wave's five-minute guidance. */
export const DEFAULT_WEBHOOK_TOLERANCE_SECONDS = 300;

/**
 * Input for verifying a signed webhook request.
 */
export interface VerifyWebhookSignatureInput {
  /**
   * Exact request body bytes as received.
   *
   * The signature is only valid for the original bytes; a parsed and re-serialized body will not
   * verify.
   */
  readonly rawBody: string | Uint8Array;
  /** Value of the `Wave-Signature` header. */
  readonly signatureHeader: string | null | undefined;
  /** Webhook signing secret provided by Wave when the endpoint was registered. */
  readonly secret: string;
  /** Allowed age of the timestamp in seconds; defaults to 300. */
  readonly toleranceSeconds?: number;
  /** Current Unix time in seconds; injectable for tests. */
  readonly nowSeconds?: number;
}

/**
 * Input for verifying the shared-secret authentication strategy.
 */
export interface VerifySharedSecretInput {
  /** Value of the `Authorization` header, expected to be `Bearer <secret>`. */
  readonly authorizationHeader: string | null | undefined;
  /** Webhook shared secret provided by Wave when the endpoint was registered. */
  readonly secret: string;
}

interface ParsedSignatureHeader {
  readonly timestamp: number;
  readonly signatures: readonly string[];
}

/**
 * Verifies incoming Wave webhook requests.
 *
 * This is local cryptography only; it never calls the Wave API. Use the signing-secret strategy for
 * production, and always verify against the raw request body.
 */
export class WaveWebhooks {
  /**
   * Verifies a `Wave-Signature` header.
   *
   * @param input - Raw body, header, secret and optional clock controls.
   * @throws WaveWebhookVerificationError when the header is missing, malformed, stale, or does not
   * match the raw body.
   */
  verifySignature(input: VerifyWebhookSignatureInput): void {
    const secret = assertSecret(input.secret);
    const toleranceSeconds = input.toleranceSeconds ?? DEFAULT_WEBHOOK_TOLERANCE_SECONDS;
    if (!Number.isFinite(toleranceSeconds) || toleranceSeconds < 0) {
      throw new WaveConfigurationError('toleranceSeconds must be a non-negative finite number.');
    }

    const { timestamp, signatures } = parseSignatureHeader(input.signatureHeader);
    const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);

    if (timestamp < nowSeconds - toleranceSeconds) {
      throw new WaveWebhookVerificationError(
        'timestamp-too-old',
        `Webhook timestamp is older than the ${toleranceSeconds}-second tolerance.`,
      );
    }

    const expected = computeWebhookSignature(secret, timestamp, input.rawBody);
    for (const signature of signatures) {
      if (timingSafeEqualStrings(signature, expected)) {
        return;
      }
    }

    throw new WaveWebhookVerificationError(
      'no-matching-signature',
      'Webhook signature does not match the raw request body.',
    );
  }

  /**
   * Verifies a webhook and parses its event envelope.
   *
   * @typeParam TData - Expected event data type; defaults to `unknown`.
   * @param input - Raw body, header, secret and optional clock controls.
   * @returns The parsed event envelope.
   * @throws WaveWebhookVerificationError when verification or parsing fails.
   */
  constructEvent<TData = unknown>(input: VerifyWebhookSignatureInput): WebhookEvent<TData> {
    this.verifySignature(input);

    const text =
      typeof input.rawBody === 'string'
        ? input.rawBody
        : Buffer.from(input.rawBody).toString('utf8');

    let parsed: unknown;
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      throw new WaveWebhookVerificationError('invalid-payload', 'Webhook body is not valid JSON.');
    }

    if (!isRecord(parsed)) {
      throw new WaveWebhookVerificationError(
        'invalid-payload',
        'Webhook body must be a JSON object.',
      );
    }

    const id = parsed['id'];
    const type = parsed['type'];
    if (typeof id !== 'string' || typeof type !== 'string' || !('data' in parsed)) {
      throw new WaveWebhookVerificationError(
        'invalid-payload',
        'Webhook body must contain string "id", string "type" and a "data" field.',
      );
    }

    return { id, type, data: parsed['data'] as TData };
  }

  /**
   * Verifies the shared-secret authentication strategy.
   *
   * @param input - Authorization header and expected secret.
   * @throws WaveWebhookVerificationError when the header is missing, malformed, or does not match.
   */
  verifySharedSecret(input: VerifySharedSecretInput): void {
    const secret = assertSecret(input.secret);
    const header = input.authorizationHeader;

    if (header === null || header === undefined || header.trim().length === 0) {
      throw new WaveWebhookVerificationError(
        'missing-header',
        'Missing Authorization header on webhook request.',
      );
    }

    const match = /^Bearer\s+(.+)$/iu.exec(header.trim());
    const token = match?.[1];
    if (token === undefined) {
      throw new WaveWebhookVerificationError(
        'invalid-format',
        'Webhook Authorization header must use the Bearer scheme.',
      );
    }

    if (!timingSafeEqualStrings(token, secret)) {
      throw new WaveWebhookVerificationError(
        'no-matching-signature',
        'Webhook shared secret does not match.',
      );
    }
  }
}

/**
 * Computes the documented webhook signature over `timestamp + rawBody`.
 *
 * @param secret - Webhook signing secret.
 * @param timestampSeconds - Timestamp from the `Wave-Signature` header.
 * @param rawBody - Raw request body bytes.
 * @returns Lowercase hexadecimal HMAC-SHA256 digest.
 */
export function computeWebhookSignature(
  secret: string,
  timestampSeconds: number,
  rawBody: string | Uint8Array,
): string {
  const bodyBytes =
    typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : Buffer.from(rawBody);
  return createHmac('sha256', secret)
    .update(String(timestampSeconds), 'utf8')
    .update(bodyBytes)
    .digest('hex');
}

/**
 * Parses the documented `t={timestamp},v1={signature}` header.
 *
 * Multiple `v1` signatures are accepted to support Wave's secret-rotation flow.
 *
 * @param header - Header value.
 */
export function parseWebhookSignatureHeader(header: string | null | undefined): {
  readonly timestamp: number;
  readonly signatures: readonly string[];
} {
  const parsed = parseSignatureHeader(header);
  return { timestamp: parsed.timestamp, signatures: parsed.signatures };
}

/**
 * Verifies a webhook signature using the default verifier.
 *
 * @param input - Raw body, header, secret and optional clock controls.
 */
export function verifyWaveWebhookSignature(input: VerifyWebhookSignatureInput): void {
  new WaveWebhooks().verifySignature(input);
}

/**
 * Verifies and parses a webhook event using the default verifier.
 *
 * @typeParam TData - Expected event data type; defaults to `unknown`.
 * @param input - Raw body, header, secret and optional clock controls.
 */
export function constructWaveWebhookEvent<TData = unknown>(
  input: VerifyWebhookSignatureInput,
): WebhookEvent<TData> {
  return new WaveWebhooks().constructEvent<TData>(input);
}

/**
 * Verifies the shared-secret strategy using the default verifier.
 *
 * @param input - Authorization header and expected secret.
 */
export function verifyWaveWebhookSharedSecret(input: VerifySharedSecretInput): void {
  new WaveWebhooks().verifySharedSecret(input);
}

function parseSignatureHeader(header: string | null | undefined): ParsedSignatureHeader {
  if (header === null || header === undefined || header.trim().length === 0) {
    throw new WaveWebhookVerificationError(
      'missing-header',
      'Missing Wave-Signature header on webhook request.',
    );
  }

  let timestamp: number | undefined;
  const signatures: string[] = [];

  for (const rawPart of header.split(',')) {
    const part = rawPart.trim();
    if (part.startsWith('t=')) {
      const value = part.slice(2);
      if (!/^\d+$/u.test(value)) {
        throw new WaveWebhookVerificationError(
          'invalid-format',
          'Wave-Signature timestamp must be an integer number of seconds.',
        );
      }
      timestamp = Number(value);
      continue;
    }

    if (part.startsWith('v1=')) {
      const value = part.slice(3);
      if (!/^[0-9a-fA-F]{64}$/u.test(value)) {
        throw new WaveWebhookVerificationError(
          'invalid-format',
          'Wave-Signature v1 value must be a 64-character hexadecimal HMAC-SHA256 digest.',
        );
      }
      signatures.push(value.toLowerCase());
    }
  }

  if (timestamp === undefined || signatures.length === 0) {
    throw new WaveWebhookVerificationError(
      'invalid-format',
      'Wave-Signature header must contain a timestamp and at least one v1 signature.',
    );
  }

  return { timestamp, signatures };
}

function timingSafeEqualStrings(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, 'utf8');
  const rightBytes = Buffer.from(right, 'utf8');
  if (leftBytes.length !== rightBytes.length) {
    return false;
  }
  return timingSafeEqual(leftBytes, rightBytes);
}

function assertSecret(secret: string): string {
  if (typeof secret !== 'string' || secret.trim().length === 0) {
    throw new WaveConfigurationError('Webhook secret must be a non-empty string.');
  }
  return secret;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
