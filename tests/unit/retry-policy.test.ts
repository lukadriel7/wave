import { describe, expect, it, vi } from 'vitest';
import { WaveAbortError } from '../../src/core/errors/wave-network-error.js';
import { computeBackoffDelay, delay } from '../../src/core/retry/backoff.js';
import {
  DEFAULT_RETRY_OPTIONS,
  isRetryableStatus,
  normalizeRetryOptions,
  parseRetryAfter,
  resolveRetryOptions,
} from '../../src/core/retry/retry-policy.js';

describe('retry policy', () => {
  it('documents safe defaults', () => {
    expect(DEFAULT_RETRY_OPTIONS).toEqual({
      maxRetries: 2,
      baseDelayMs: 1000,
      maxDelayMs: 30000,
      jitter: true,
    });
  });

  it('fills defaults and validates values', () => {
    expect(normalizeRetryOptions({ maxRetries: 0 })).toEqual({
      ...DEFAULT_RETRY_OPTIONS,
      maxRetries: 0,
    });
    expect(() => normalizeRetryOptions({ maxRetries: -1 })).toThrow(/maxRetries/u);
    expect(() => normalizeRetryOptions({ maxRetries: 1.5 })).toThrow(/maxRetries/u);
    expect(() => normalizeRetryOptions({ baseDelayMs: Number.NaN })).toThrow(/baseDelayMs/u);
  });

  it('resolves overrides', () => {
    expect(resolveRetryOptions(false, undefined)).toBe(false);
    expect(resolveRetryOptions(false, false)).toBe(false);
    expect(resolveRetryOptions(false, { maxRetries: 1 })).toMatchObject({ maxRetries: 1 });
    expect(resolveRetryOptions(DEFAULT_RETRY_OPTIONS, false)).toBe(false);
    expect(resolveRetryOptions(DEFAULT_RETRY_OPTIONS, { maxRetries: 5 })).toMatchObject({
      maxRetries: 5,
      baseDelayMs: DEFAULT_RETRY_OPTIONS.baseDelayMs,
    });
  });

  it.each([
    [408, true],
    [429, true],
    [500, true],
    [503, true],
    [504, true],
    [400, false],
    [401, false],
    [404, false],
    [422, false],
  ])('classifies HTTP %i retryability as %s', (status, retryable) => {
    expect(isRetryableStatus(status)).toBe(retryable);
  });

  it('parses Retry-After seconds and dates', () => {
    expect(parseRetryAfter('9')).toBe(9);
    expect(parseRetryAfter('')).toBeUndefined();
    expect(parseRetryAfter(undefined)).toBeUndefined();
    expect(parseRetryAfter('not-a-date')).toBeUndefined();
    expect(parseRetryAfter('-1')).toBeUndefined();
    expect(
      parseRetryAfter('Mon, 01 Jan 2024 00:00:10 GMT', Date.parse('2024-01-01T00:00:00Z')),
    ).toBe(10);
  });
});

describe('backoff', () => {
  const options = { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 4000, jitter: false };

  it('grows exponentially with a cap', () => {
    expect(computeBackoffDelay(0, options)).toBe(1000);
    expect(computeBackoffDelay(1, options)).toBe(2000);
    expect(computeBackoffDelay(2, options)).toBe(4000);
    expect(computeBackoffDelay(5, options)).toBe(4000);
  });

  it('applies full jitter within the capped window', () => {
    const jittered = { ...options, jitter: true };

    expect(computeBackoffDelay(2, jittered, () => 0)).toBe(0);
    expect(computeBackoffDelay(2, jittered, () => 0.5)).toBe(2000);
    expect(computeBackoffDelay(2, jittered, () => 1)).toBe(4000);
  });
});

describe('delay', () => {
  it('resolves after the requested time', async () => {
    vi.useFakeTimers();
    try {
      const promise = delay(10, undefined);
      await vi.advanceTimersByTimeAsync(10);
      await expect(promise).resolves.toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('rejects when the caller already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(delay(10, controller.signal)).rejects.toBeInstanceOf(WaveAbortError);
  });

  it('rejects when the caller aborts during the wait', async () => {
    const controller = new AbortController();
    const promise = delay(1000, controller.signal);
    controller.abort();

    await expect(promise).rejects.toBeInstanceOf(WaveAbortError);
  });
});
