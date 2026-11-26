import { describe, expect, it } from 'vitest';
import { WaveClient } from '../../src/client/wave-client.js';
import { WaveConfigurationError } from '../../src/core/errors/wave-error.js';
import type { WaveTransport } from '../../src/core/http/transport.js';

const transport: WaveTransport = {
  send: () =>
    Promise.resolve({ status: 200, headers: {}, bodyText: '{"amount":"1","currency":"XOF"}' }),
};

describe('client option validation', () => {
  it('requires a non-empty apiKey', () => {
    expect(() => new WaveClient({ apiKey: '' })).toThrow(WaveConfigurationError);
    expect(() => new WaveClient({ apiKey: '   ' })).toThrow(WaveConfigurationError);
  });

  it('rejects an empty signingSecret when provided', () => {
    expect(() => new WaveClient({ apiKey: 'key', signingSecret: '' })).toThrow(
      WaveConfigurationError,
    );
  });

  it.each([
    'not-a-url',
    'ftp://api.wave.com',
    'https://api.wave.com?x=1',
    'https://api.wave.com#x',
  ])('rejects an invalid baseUrl: %s', (baseUrl) => {
    expect(() => new WaveClient({ apiKey: 'key', baseUrl })).toThrow(WaveConfigurationError);
  });

  it('accepts and normalizes a valid baseUrl', () => {
    expect(() => new WaveClient({ apiKey: 'key', baseUrl: 'https://example.test/' })).not.toThrow();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects an invalid timeoutMs: %s',
    (timeoutMs) => {
      expect(() => new WaveClient({ apiKey: 'key', timeoutMs })).toThrow(WaveConfigurationError);
    },
  );

  it('rejects an invalid retry policy', () => {
    expect(() => new WaveClient({ apiKey: 'key', retry: { maxRetries: -1 } })).toThrow(
      /maxRetries/u,
    );
  });

  it('accepts disabled retries', () => {
    expect(() => new WaveClient({ apiKey: 'key', retry: false })).not.toThrow();
  });

  it('rejects a transport without send()', () => {
    const invalid = {} as WaveTransport;
    expect(() => new WaveClient({ apiKey: 'key', transport: invalid })).toThrow(
      /transport must implement send/u,
    );
  });

  it('accepts a custom transport', () => {
    expect(() => new WaveClient({ apiKey: 'key', transport })).not.toThrow();
  });
});
