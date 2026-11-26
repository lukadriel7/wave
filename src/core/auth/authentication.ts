/**
 * Builds the documented bearer authorization header.
 *
 * @param apiKey - Wave Business API key.
 * @returns The header value, for example `Bearer wave_sn_prod_...`.
 */
export function buildAuthorizationHeader(apiKey: string): string {
  return `Bearer ${apiKey}`;
}
