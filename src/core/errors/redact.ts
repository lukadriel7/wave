/** Replacement text used when a credential would otherwise appear in output. */
export const REDACTED = '[REDACTED]';

/**
 * Removes known secrets from a string.
 *
 * @param value - Text that may contain a credential.
 * @param secrets - Credential values to remove; empty entries are ignored.
 * @returns The text with every occurrence of each secret replaced by `[REDACTED]`.
 */
export function redactSecrets(value: string, secrets: readonly string[]): string {
  let result = value;
  for (const secret of secrets) {
    if (secret.length === 0 || result.length === 0) {
      continue;
    }
    result = result.split(secret).join(REDACTED);
  }
  return result;
}
