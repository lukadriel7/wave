import { describe, expect, it } from 'vitest';
import { WaveConfigurationError } from '../../src/core/errors/wave-error.js';
import {
  MAX_IDEMPOTENCY_KEY_LENGTH,
  assertValidIdempotencyKey,
  generateIdempotencyKey,
} from '../../src/core/idempotency/idempotency.js';

describe('idempotency', () => {
  it('generates v4 UUIDs', () => {
    const key = generateIdempotencyKey();

    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it('generates a different key for each logical call', () => {
    expect(generateIdempotencyKey()).not.toBe(generateIdempotencyKey());
  });

  it('accepts keys up to the documented maximum length', () => {
    expect(() => assertValidIdempotencyKey('a'.repeat(MAX_IDEMPOTENCY_KEY_LENGTH))).not.toThrow();
    expect(() => assertValidIdempotencyKey('a')).not.toThrow();
  });

  it('rejects empty and over-long keys', () => {
    expect(() => assertValidIdempotencyKey('')).toThrow(WaveConfigurationError);
    expect(() => assertValidIdempotencyKey('a'.repeat(MAX_IDEMPOTENCY_KEY_LENGTH + 1))).toThrow(
      /255/u,
    );
  });
});
