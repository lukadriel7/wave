import { randomUUID } from 'node:crypto';
import { WaveConfigurationError } from '../errors/wave-error.js';

/**
 * Maximum idempotency key length documented by Wave.
 */
export const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

/**
 * Generates a random v4 UUID suitable as an idempotency key.
 */
export function generateIdempotencyKey(): string {
  return randomUUID();
}

/**
 * Validates a caller-supplied idempotency key before any request is sent.
 *
 * @param key - Candidate key.
 * @throws WaveConfigurationError when the key is empty or longer than 255 characters.
 */
export function assertValidIdempotencyKey(key: string): void {
  if (key.length === 0) {
    throw new WaveConfigurationError('Idempotency key must be a non-empty string.');
  }
  if (key.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new WaveConfigurationError(
      `Idempotency key must be at most ${MAX_IDEMPOTENCY_KEY_LENGTH} characters long.`,
    );
  }
}
