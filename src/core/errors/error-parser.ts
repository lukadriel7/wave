import { parseRetryAfter } from '../retry/retry-policy.js';
import type { ValidationErrorDetail } from '../types/common.js';
import type { JsonObject, JsonValue } from '../types/json.js';
import {
  WaveApiError,
  WaveAuthenticationError,
  WaveAuthorizationError,
  WaveConflictError,
  WaveNotFoundError,
  WaveRateLimitError,
  WaveServerError,
  WaveValidationError,
  type WaveApiErrorOptions,
} from './wave-api-error.js';
import { redactSecrets } from './redact.js';

/**
 * Raw inputs used to construct an API error.
 */
export interface ParseApiErrorInput {
  /** HTTP status code returned by Wave. */
  readonly statusCode: number;
  /** Raw response body. */
  readonly bodyText: string;
  /** Response headers with lowercase names. */
  readonly headers: Readonly<Record<string, string>>;
  /** Credential values that must never appear in the resulting message. */
  readonly secrets: readonly string[];
}

interface ErrorEnvelope {
  readonly code: string | undefined;
  readonly message: string | undefined;
  readonly details: readonly ValidationErrorDetail[] | undefined;
}

/**
 * Parses a documented Wave error response into the matching error class.
 *
 * Wave documents several envelopes (`code`/`message`/`details`, `error_code`/`error_message`, and a
 * legacy `error` field), so all of them are accepted.
 *
 * @param input - Status, body, headers and secrets to redact.
 * @returns The matching {@link WaveApiError} subclass.
 */
export function parseApiError(input: ParseApiErrorInput): WaveApiError {
  const envelope = parseEnvelope(input.bodyText);
  const fallbackMessage = `Wave API request failed with HTTP ${input.statusCode}.`;
  const message = redactSecrets(envelope.message ?? fallbackMessage, input.secrets);

  const options: Omit<WaveApiErrorOptions, 'statusCode'> = {
    rawBody: redactSecrets(input.bodyText, input.secrets),
    responseHeaders: redactHeaderValues(input.headers, input.secrets),
    ...(envelope.code === undefined ? {} : { code: envelope.code }),
    ...(envelope.details === undefined
      ? {}
      : { details: envelope.details.map((detail) => redactDetail(detail, input.secrets)) }),
  };

  switch (input.statusCode) {
    case 401:
      return new WaveAuthenticationError(message, options);
    case 403:
      return new WaveAuthorizationError(message, options);
    case 404:
      return new WaveNotFoundError(message, options);
    case 400:
    case 422:
      return new WaveValidationError(message, { ...options, statusCode: input.statusCode });
    case 409:
      return new WaveConflictError(message, options);
    case 429: {
      const retryAfterSeconds = parseRetryAfter(input.headers['retry-after']);
      return new WaveRateLimitError(message, {
        ...options,
        ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      });
    }
    default:
      if (input.statusCode >= 500) {
        return new WaveServerError(message, { ...options, statusCode: input.statusCode });
      }
      return new WaveApiError(message, { ...options, statusCode: input.statusCode });
  }
}

function parseEnvelope(bodyText: string): ErrorEnvelope {
  const parsed = tryParseJson(bodyText);
  if (!isRecord(parsed)) {
    return { code: undefined, message: undefined, details: undefined };
  }

  const code = firstString(parsed['code'], parsed['error'], parsed['error_code']);
  const message = firstString(parsed['message'], parsed['error_message']);
  const details = parseDetails(parsed['details']);

  return { code, message, details };
}

function parseDetails(value: unknown): readonly ValidationErrorDetail[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const details: ValidationErrorDetail[] = [];
  for (const item of value) {
    const detail = parseDetail(item);
    if (detail !== undefined) {
      details.push(detail);
    }
  }
  return details.length > 0 ? details : undefined;
}

function parseDetail(value: unknown): ValidationErrorDetail | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const loc = value['loc'];
  const msg = value['msg'];
  if (!Array.isArray(loc) || typeof msg !== 'string') {
    return undefined;
  }

  const location: (string | number)[] = [];
  for (const segment of loc) {
    if (typeof segment === 'string' || typeof segment === 'number') {
      location.push(segment);
    }
  }

  const type = value['type'];
  const ctx = toJsonObject(value['ctx']);

  return {
    loc: location,
    msg,
    ...(typeof type === 'string' ? { type } : {}),
    ...(ctx === undefined ? {} : { ctx }),
  };
}

function toJsonObject(value: unknown): JsonObject | undefined {
  const parsed = toJsonValue(value);
  if (
    parsed === undefined ||
    parsed === null ||
    Array.isArray(parsed) ||
    typeof parsed !== 'object'
  ) {
    return undefined;
  }
  return parsed;
}

function toJsonValue(value: unknown): JsonValue | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }
  if (Array.isArray(value)) {
    const items: JsonValue[] = [];
    for (const item of value) {
      const parsed = toJsonValue(item);
      if (parsed === undefined) {
        return undefined;
      }
      items.push(parsed);
    }
    return items;
  }
  if (isRecord(value)) {
    const result: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) {
      const parsed = toJsonValue(item);
      if (parsed === undefined) {
        return undefined;
      }
      result[key] = parsed;
    }
    return result;
  }
  return undefined;
}

function redactHeaderValues(
  headers: Readonly<Record<string, string>>,
  secrets: readonly string[],
): Readonly<Record<string, string>> {
  const redacted: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    redacted[name] = redactSecrets(value, secrets);
  }
  return redacted;
}

function redactDetail(
  detail: ValidationErrorDetail,
  secrets: readonly string[],
): ValidationErrorDetail {
  return {
    ...detail,
    msg: redactSecrets(detail.msg, secrets),
    ...(detail.ctx === undefined ? {} : { ctx: redactJsonObject(detail.ctx, secrets) }),
  };
}

function redactJsonObject(value: JsonObject, secrets: readonly string[]): JsonObject {
  const result: Record<string, JsonValue> = {};
  for (const [key, item] of Object.entries(value)) {
    result[key] = redactJson(item, secrets);
  }
  return result;
}

function redactJson(value: JsonValue, secrets: readonly string[]): JsonValue {
  if (typeof value === 'string') {
    return redactSecrets(value, secrets);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactJson(item, secrets));
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) {
      result[key] = redactJson(item, secrets);
    }
    return result;
  }
  return value;
}

function tryParseJson(value: string): unknown {
  if (value.trim().length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return undefined;
}
