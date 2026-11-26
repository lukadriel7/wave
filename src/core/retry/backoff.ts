import { WaveAbortError } from '../errors/wave-network-error.js';
import type { RetryOptions } from '../types/configuration.js';

/**
 * Computes the delay before a retry using exponential backoff with optional full jitter.
 *
 * @param attempt - Zero-based retry index (0 for the first retry).
 * @param options - Retry configuration.
 * @param random - Random source in `[0, 1)`; injectable for deterministic tests.
 * @returns Delay in milliseconds, never above `maxDelayMs`.
 */
export function computeBackoffDelay(
  attempt: number,
  options: RetryOptions,
  random: () => number = Math.random,
): number {
  const exponential = options.baseDelayMs * 2 ** Math.max(0, attempt);
  const capped = Math.min(options.maxDelayMs, exponential);
  return Math.round(options.jitter ? random() * capped : capped);
}

/**
 * Waits for a delay, rejecting immediately if the caller aborts.
 *
 * @param delayMs - Time to wait in milliseconds.
 * @param signal - Caller abort signal.
 */
export function delay(delayMs: number, signal: AbortSignal | undefined): Promise<void> {
  if (signal?.aborted === true) {
    return Promise.reject(
      new WaveAbortError('Wave API request was aborted by the caller.', { cause: signal.reason }),
    );
  }

  if (delayMs <= 0) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const cleanup = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = (): void => {
      cleanup();
      reject(
        new WaveAbortError('Wave API request was aborted by the caller.', {
          cause: signal?.reason,
        }),
      );
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, delayMs);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
