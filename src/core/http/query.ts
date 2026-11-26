/**
 * A value accepted in a query string. `undefined` and `null` values are omitted.
 */
export type QueryParameterValue = string | number | boolean | null | undefined;

/**
 * Builds a query string from documented parameters.
 *
 * Values keep their API-defined representation; booleans are serialized as `true` / `false`.
 *
 * @param query - Parameters to serialize.
 * @returns The query string including the leading `?`, or an empty string when no value is set.
 */
export function buildQueryString(
  query: Readonly<Record<string, QueryParameterValue>> | undefined,
): string {
  if (query === undefined) {
    return '';
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue;
    }
    params.append(key, String(value));
  }

  const serialized = params.toString();
  return serialized.length > 0 ? `?${serialized}` : '';
}
