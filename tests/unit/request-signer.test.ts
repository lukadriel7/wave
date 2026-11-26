import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { RequestSigner } from '../../src/core/auth/request-signer.js';

const DOCUMENTED_SECRET = 'wave_sn_AKS_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
const DOCUMENTED_TIMESTAMP = 1639081943;
const DOCUMENTED_BODY = '{"amount": "1000", "currency": "XOF"}';

// Wave's webhook documentation publishes a complete secret + header + body triple that it states
// is valid. The signing algorithm is the same for API requests and webhooks.
const REPRODUCIBLE_SECRET = 'wave_sn_WHS_xz4m6g8rjs9bshxy05xj4khcvjv7j3hcp4fbpvv6met0zdrjvezg';
const REPRODUCIBLE_TIMESTAMP = 1667920421;
const REPRODUCIBLE_BODY =
  '{"id": "AE_ijzo7oGgrlM7", "type": "checkout.session.completed", "data": {"id": "cos-1b01sghpg100j", "amount": "100", "checkout_status": "complete", "client_reference": null, "currency": "XOF", "error_url": "https://example.com/error", "last_payment_error": null, "business_name": "Annas Apiaries", "payment_status": "succeeded", "success_url": "https://example.com/success", "wave_launch_url": "https://pay.wave.com/c/cos-1b01sghpg100j?a=100&c=XOF&m=Annas%20Apiaries", "when_completed": "2022-11-08T15:05:45Z", "when_created": "2022-11-08T15:05:32Z", "when_expires": "2022-11-09T15:05:32Z", "transaction_id": "TCN4Y4ZC3FM"}}';
const REPRODUCIBLE_SIGNATURE =
  't=1667920421,v1=53c971695230e9c51b1030d673eee76e70bbcdf8a7c5b8c1d44e0b8b1329647b';

describe('RequestSigner', () => {
  it('reproduces the reproducible signature published in the Wave documentation', () => {
    const signer = new RequestSigner(REPRODUCIBLE_SECRET);

    expect(signer.sign(REPRODUCIBLE_BODY, REPRODUCIBLE_TIMESTAMP)).toBe(REPRODUCIBLE_SIGNATURE);
  });

  it('signs the timestamp alone for GET requests without a body', () => {
    const signer = new RequestSigner(DOCUMENTED_SECRET);
    const expected = createHmac('sha256', DOCUMENTED_SECRET)
      .update(String(DOCUMENTED_TIMESTAMP))
      .digest('hex');

    expect(signer.sign('', DOCUMENTED_TIMESTAMP)).toBe(`t=${DOCUMENTED_TIMESTAMP},v1=${expected}`);
  });

  it('uses lowercase hexadecimal output', () => {
    const signer = new RequestSigner(DOCUMENTED_SECRET);
    const header = signer.sign(DOCUMENTED_BODY, DOCUMENTED_TIMESTAMP);
    const signature = header.split('v1=')[1] ?? '';

    expect(signature).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('produces a different signature when the body changes', () => {
    const signer = new RequestSigner(DOCUMENTED_SECRET);

    expect(signer.sign(DOCUMENTED_BODY, DOCUMENTED_TIMESTAMP)).not.toBe(
      signer.sign(`${DOCUMENTED_BODY} `, DOCUMENTED_TIMESTAMP),
    );
  });

  it('produces a different signature with a different secret', () => {
    const first = new RequestSigner(DOCUMENTED_SECRET).sign(DOCUMENTED_BODY, DOCUMENTED_TIMESTAMP);
    const second = new RequestSigner(`${DOCUMENTED_SECRET}x`).sign(
      DOCUMENTED_BODY,
      DOCUMENTED_TIMESTAMP,
    );

    expect(first).not.toBe(second);
  });

  it('defaults the timestamp to the current time in seconds', () => {
    const signer = new RequestSigner(DOCUMENTED_SECRET);
    const before = Math.floor(Date.now() / 1000);
    const header = signer.sign(DOCUMENTED_BODY);
    const after = Math.floor(Date.now() / 1000);
    const timestamp = Number(/^t=(\d+),/u.exec(header)?.[1]);

    expect(timestamp).toBeGreaterThanOrEqual(before);
    expect(timestamp).toBeLessThanOrEqual(after);
  });

  it('rejects an empty signing secret', () => {
    expect(() => new RequestSigner('')).toThrow(/signingSecret/u);
  });
});
