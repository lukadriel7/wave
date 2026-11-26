import type { QueryParameterValue } from './query.js';

/**
 * HTTP methods used by the Wave Business APIs.
 */
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

/**
 * Retry-safety metadata for an API operation.
 */
export interface OperationDefinition {
  /**
   * Whether the operation can be retried without risking an unintended side effect.
   *
   * Wave documents some mutating endpoints as idempotent; GET requests are always idempotent.
   * Operations that create a new resource without a documented idempotency mechanism are not.
   */
  readonly idempotent: boolean;
  /** Whether an `Idempotency-Key` header must be sent (documented for financial mutations). */
  readonly requiresIdempotencyKey: boolean;
}

/**
 * An endpoint-relative HTTP request.
 */
export interface HttpRequest {
  /** HTTP method. */
  readonly method: HttpMethod;
  /** Path relative to the configured base URL, starting with `/`. */
  readonly path: string;
  /** Query parameters; `undefined` and `null` values are omitted. */
  readonly query?: Readonly<Record<string, QueryParameterValue>>;
  /** JSON request body, serialized exactly once by the HTTP layer. */
  readonly body?: unknown;
  /** Caller-supplied idempotency key for this request. */
  readonly idempotencyKey?: string;
}
