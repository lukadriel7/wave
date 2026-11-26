/**
 * A raw HTTP response returned by the transport.
 */
export interface HttpResponse {
  /** HTTP status code. */
  readonly status: number;
  /** Response headers with lowercase names. */
  readonly headers: Readonly<Record<string, string>>;
  /** Response body decoded as UTF-8 text. */
  readonly bodyText: string;
}

/**
 * Whether the response carries no payload.
 *
 * Wave documents empty responses for payout reversal, checkout refund/expire, transaction refund
 * and aggregated merchant deletion.
 */
export function hasEmptyBody(response: HttpResponse): boolean {
  return (
    response.status === 204 || response.status === 205 || response.bodyText.trim().length === 0
  );
}

/**
 * Whether the response body should be treated as JSON.
 *
 * A missing content type is accepted because some intermediaries strip it; an explicit non-JSON
 * content type is not.
 */
export function isJsonContentType(headers: Readonly<Record<string, string>>): boolean {
  const contentType = headers['content-type'];
  if (contentType === undefined) {
    return true;
  }
  return contentType.toLowerCase().includes('application/json');
}
