import { createHmac } from 'node:crypto';
import { WaveConfigurationError } from '../errors/wave-error.js';

/**
 * Header carrying the request signature.
 */
export const SIGNATURE_HEADER = 'Wave-Signature';

/**
 * Signs outgoing requests with Wave's documented HMAC-SHA256 algorithm.
 *
 * The payload is the Unix timestamp in seconds concatenated with the exact request body. For GET
 * requests without a body, the payload is the timestamp alone.
 */
export class RequestSigner {
  readonly #secret: string;

  /**
   * @param signingSecret - Signing secret configured on the API key.
   */
  constructor(signingSecret: string) {
    if (typeof signingSecret !== 'string' || signingSecret.length === 0) {
      throw new WaveConfigurationError('signingSecret must be a non-empty string when provided.');
    }
    this.#secret = signingSecret;
  }

  /**
   * Produces the `Wave-Signature` header value.
   *
   * @param body - Exact serialized request body; use an empty string for GET requests.
   * @param timestampSeconds - Unix timestamp in seconds; a fresh value must be used per attempt.
   * @returns Header value in the documented `t={timestamp},v1={signature}` form.
   */
  sign(body: string, timestampSeconds: number = Math.floor(Date.now() / 1000)): string {
    const signature = createHmac('sha256', this.#secret)
      .update(String(timestampSeconds), 'utf8')
      .update(body, 'utf8')
      .digest('hex');
    return `t=${timestampSeconds},v1=${signature}`;
  }
}
