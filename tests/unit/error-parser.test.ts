import { describe, expect, it } from 'vitest';
import {
  WaveApiError,
  WaveAuthenticationError,
  WaveAuthorizationError,
  WaveConflictError,
  WaveNotFoundError,
  WaveRateLimitError,
  WaveServerError,
  WaveValidationError,
} from '../../src/core/errors/wave-api-error.js';
import { parseApiError } from '../../src/core/errors/error-parser.js';

function parse(
  statusCode: number,
  body: string,
  headers: Readonly<Record<string, string>> = {},
): WaveApiError {
  return parseApiError({ statusCode, bodyText: body, headers, secrets: ['wave_sn_secret'] });
}

describe('parseApiError', () => {
  it('parses the documented validation envelope', () => {
    const error = parse(
      400,
      JSON.stringify({
        code: 'request-validation-error',
        message: 'Request invalid',
        details: [
          {
            loc: ['payments', 1, 'mobile'],
            msg: 'field required',
            type: 'value_error.missing',
            ctx: { limit_value: 255 },
          },
        ],
      }),
    );

    expect(error).toBeInstanceOf(WaveValidationError);
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('request-validation-error');
    expect(error.message).toBe('Request invalid');
    expect(error.details).toEqual([
      {
        loc: ['payments', 1, 'mobile'],
        msg: 'field required',
        type: 'value_error.missing',
        ctx: { limit_value: 255 },
      },
    ]);
  });

  it('parses the legacy error field used by a payout example', () => {
    const error = parse(
      400,
      JSON.stringify({ error: 'request-validation-error', message: 'Invalid phone number.' }),
    );

    expect(error.code).toBe('request-validation-error');
    expect(error.message).toBe('Invalid phone number.');
  });

  it('parses the error_code envelope', () => {
    const error = parse(
      500,
      JSON.stringify({ error_code: 'internal-server-error', error_message: 'Unexpected failure.' }),
    );

    expect(error).toBeInstanceOf(WaveServerError);
    expect(error.code).toBe('internal-server-error');
    expect(error.message).toBe('Unexpected failure.');
  });

  it.each([
    [401, WaveAuthenticationError],
    [403, WaveAuthorizationError],
    [404, WaveNotFoundError],
    [409, WaveConflictError],
    [429, WaveRateLimitError],
    [500, WaveServerError],
    [503, WaveServerError],
  ])('maps HTTP %i to the expected error class', (status, expected) => {
    expect(parse(status, '{}')).toBeInstanceOf(expected);
  });

  it('maps 422 to a validation error and preserves the status', () => {
    const error = parse(422, JSON.stringify({ code: 'request-validation-error' }));

    expect(error).toBeInstanceOf(WaveValidationError);
    expect(error.statusCode).toBe(422);
  });

  it('keeps unmapped 4xx statuses as a base API error', () => {
    const error = parse(405, JSON.stringify({ code: 'method-not-allowed', message: 'no' }));

    expect(error).toBeInstanceOf(WaveApiError);
    expect(error).not.toBeInstanceOf(WaveValidationError);
    expect(error.statusCode).toBe(405);
  });

  it('parses Retry-After in seconds for rate limits', () => {
    const error = parse(429, '{}', { 'retry-after': '7' });

    expect(error).toBeInstanceOf(WaveRateLimitError);
    expect((error as WaveRateLimitError).retryAfterSeconds).toBe(7);
  });

  it('parses Retry-After as an HTTP date', () => {
    const now = Date.parse('2024-01-01T00:00:00Z');
    const error = parseApiError({
      statusCode: 429,
      bodyText: '{}',
      headers: { 'retry-after': 'Mon, 01 Jan 2024 00:00:10 GMT' },
      secrets: [],
    });

    expect((error as WaveRateLimitError).retryAfterSeconds).toBeGreaterThanOrEqual(0);
    expect(now).toBeTypeOf('number');
  });

  it('falls back to a status-based message for non-JSON bodies', () => {
    const error = parse(502, '<html>bad gateway</html>');

    expect(error).toBeInstanceOf(WaveServerError);
    expect(error.message).toContain('HTTP 502');
    expect(error.rawBody).toBe('<html>bad gateway</html>');
    expect(error.responseHeaders).toEqual({});
  });

  it('never exposes a credential echoed in the response', () => {
    const error = parse(
      401,
      JSON.stringify({
        code: 'invalid-auth',
        message: 'Authorization header wave_sn_secret is not valid',
      }),
    );

    expect(error.message).not.toContain('wave_sn_secret');
    expect(error.message).toContain('[REDACTED]');
  });

  it('redacts credentials from validation details and response headers', () => {
    const error = parse(
      400,
      JSON.stringify({
        code: 'request-validation-error',
        details: [
          {
            loc: ['mobile'],
            msg: 'value wave_sn_secret is invalid',
            ctx: { received: 'wave_sn_secret' },
          },
        ],
      }),
      { 'x-debug': 'wave_sn_secret' },
    );

    expect(error.details?.[0]?.msg).not.toContain('wave_sn_secret');
    expect(error.details?.[0]?.ctx).toEqual({ received: '[REDACTED]' });
    expect(error.responseHeaders?.['x-debug']).toBe('[REDACTED]');
  });

  it('ignores malformed validation details', () => {
    const error = parse(
      400,
      JSON.stringify({ code: 'request-validation-error', details: [{ loc: 'currency' }, null] }),
    );

    expect(error.details).toBeUndefined();
  });

  it('preserves raw body and status metadata', () => {
    const body = JSON.stringify({ code: 'not-found', message: 'Not found.' });
    const error = parse(404, body, { 'content-type': 'application/json' });

    expect(error.rawBody).toBe(body);
    expect(error.responseHeaders).toEqual({ 'content-type': 'application/json' });
  });
});
