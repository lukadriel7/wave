import { describe, expect, it } from 'vitest';
import { WaveConfigurationError } from '../../src/core/errors/wave-error.js';
import { WaveWebhookVerificationError } from '../../src/core/errors/wave-webhook-verification-error.js';
import {
  WaveWebhooks,
  computeWebhookSignature,
  constructWaveWebhookEvent,
  parseWebhookSignatureHeader,
  verifyWaveWebhookSharedSecret,
  verifyWaveWebhookSignature,
} from '../../src/resources/webhooks/webhook-verifier.js';
import {
  isKnownWebhookEventType,
  toKnownWebhookEvent,
} from '../../src/resources/webhooks/webhook-types.js';

const DOCUMENTED_SECRET = 'wave_sn_WHS_xz4m6g8rjs9bshxy05xj4khcvjv7j3hcp4fbpvv6met0zdrjvezg';
const DOCUMENTED_TIMESTAMP = 1667920421;
const DOCUMENTED_SIGNATURE_HEADER =
  't=1667920421,v1=53c971695230e9c51b1030d673eee76e70bbcdf8a7c5b8c1d44e0b8b1329647b';
const DOCUMENTED_BODY =
  '{"id": "AE_ijzo7oGgrlM7", "type": "checkout.session.completed", "data": {"id": "cos-1b01sghpg100j", "amount": "100", "checkout_status": "complete", "client_reference": null, "currency": "XOF", "error_url": "https://example.com/error", "last_payment_error": null, "business_name": "Annas Apiaries", "payment_status": "succeeded", "success_url": "https://example.com/success", "wave_launch_url": "https://pay.wave.com/c/cos-1b01sghpg100j?a=100&c=XOF&m=Annas%20Apiaries", "when_completed": "2022-11-08T15:05:45Z", "when_created": "2022-11-08T15:05:32Z", "when_expires": "2022-11-09T15:05:32Z", "transaction_id": "TCN4Y4ZC3FM"}}';

function documentedInput(): {
  rawBody: string;
  signatureHeader: string;
  secret: string;
  nowSeconds: number;
} {
  return {
    rawBody: DOCUMENTED_BODY,
    signatureHeader: DOCUMENTED_SIGNATURE_HEADER,
    secret: DOCUMENTED_SECRET,
    nowSeconds: DOCUMENTED_TIMESTAMP,
  };
}

describe('WaveWebhooks.verifySignature', () => {
  it('verifies the example published in the Wave documentation', () => {
    expect(() => new WaveWebhooks().verifySignature(documentedInput())).not.toThrow();
  });

  it('verifies a Uint8Array body containing the same bytes', () => {
    const input = documentedInput();

    expect(() =>
      new WaveWebhooks().verifySignature({
        ...input,
        rawBody: new TextEncoder().encode(input.rawBody),
      }),
    ).not.toThrow();
  });

  it('accepts any matching v1 signature during secret rotation', () => {
    const input = documentedInput();
    const extra = 'v1=0000000000000000000000000000000000000000000000000000000000000000';

    expect(() =>
      new WaveWebhooks().verifySignature({
        ...input,
        signatureHeader: `${input.signatureHeader},${extra}`,
      }),
    ).not.toThrow();
  });

  it('rejects a tampered body', () => {
    const input = documentedInput();

    expect(() =>
      new WaveWebhooks().verifySignature({
        ...input,
        rawBody: input.rawBody.replace('100', '101'),
      }),
    ).toThrowError(
      expect.objectContaining<Partial<WaveWebhookVerificationError>>({
        reason: 'no-matching-signature',
      }),
    );
  });

  it('rejects a body that was parsed and re-serialized without spaces', () => {
    const input = documentedInput();
    const reserialized = JSON.stringify(JSON.parse(input.rawBody) as unknown);

    expect(() => new WaveWebhooks().verifySignature({ ...input, rawBody: reserialized })).toThrow(
      WaveWebhookVerificationError,
    );
  });

  it('rejects a missing header', () => {
    expect(() =>
      new WaveWebhooks().verifySignature({ ...documentedInput(), signatureHeader: undefined }),
    ).toThrowError(expect.objectContaining({ reason: 'missing-header' }));
  });

  it('rejects a malformed header', () => {
    expect(() =>
      new WaveWebhooks().verifySignature({ ...documentedInput(), signatureHeader: 't=abc,v1=zz' }),
    ).toThrowError(expect.objectContaining({ reason: 'invalid-format' }));
  });

  it('rejects a stale timestamp', () => {
    const input = documentedInput();

    expect(() =>
      new WaveWebhooks().verifySignature({
        ...input,
        nowSeconds: input.nowSeconds + 301,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'timestamp-too-old' }));
  });

  it('accepts a timestamp at the edge of the tolerance window', () => {
    const input = documentedInput();

    expect(() =>
      new WaveWebhooks().verifySignature({
        ...input,
        nowSeconds: input.nowSeconds + 300,
      }),
    ).not.toThrow();
  });

  it('requires a non-empty secret', () => {
    expect(() => new WaveWebhooks().verifySignature({ ...documentedInput(), secret: '' })).toThrow(
      WaveConfigurationError,
    );
  });
});

describe('WaveWebhooks.constructEvent', () => {
  it('returns the parsed event envelope', () => {
    const event = new WaveWebhooks().constructEvent(documentedInput());

    expect(event.id).toBe('AE_ijzo7oGgrlM7');
    expect(event.type).toBe('checkout.session.completed');
    expect(event.data).toMatchObject({ id: 'cos-1b01sghpg100j', amount: '100' });
  });

  it('rejects an unparsable body after verification', () => {
    const body = 'not json';
    const timestamp = DOCUMENTED_TIMESTAMP;
    const signature = computeWebhookSignature(DOCUMENTED_SECRET, timestamp, body);

    expect(() =>
      new WaveWebhooks().constructEvent({
        rawBody: body,
        signatureHeader: `t=${timestamp},v1=${signature}`,
        secret: DOCUMENTED_SECRET,
        nowSeconds: timestamp,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'invalid-payload' }));
  });

  it('rejects a JSON body without the event envelope fields', () => {
    const body = '{"id": "AE_1"}';
    const timestamp = DOCUMENTED_TIMESTAMP;
    const signature = computeWebhookSignature(DOCUMENTED_SECRET, timestamp, body);

    expect(() =>
      new WaveWebhooks().constructEvent({
        rawBody: body,
        signatureHeader: `t=${timestamp},v1=${signature}`,
        secret: DOCUMENTED_SECRET,
        nowSeconds: timestamp,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'invalid-payload' }));
  });
});

describe('WaveWebhooks.verifySharedSecret', () => {
  it('accepts the documented Bearer secret', () => {
    expect(() =>
      new WaveWebhooks().verifySharedSecret({
        authorizationHeader: `Bearer ${DOCUMENTED_SECRET}`,
        secret: DOCUMENTED_SECRET,
      }),
    ).not.toThrow();
  });

  it('rejects a different secret', () => {
    expect(() =>
      new WaveWebhooks().verifySharedSecret({
        authorizationHeader: 'Bearer wrong',
        secret: DOCUMENTED_SECRET,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'no-matching-signature' }));
  });

  it('rejects a missing header', () => {
    expect(() =>
      new WaveWebhooks().verifySharedSecret({
        authorizationHeader: null,
        secret: DOCUMENTED_SECRET,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'missing-header' }));
  });

  it('rejects a non-Bearer scheme', () => {
    expect(() =>
      new WaveWebhooks().verifySharedSecret({
        authorizationHeader: `Basic ${DOCUMENTED_SECRET}`,
        secret: DOCUMENTED_SECRET,
      }),
    ).toThrowError(expect.objectContaining({ reason: 'invalid-format' }));
  });
});

describe('webhook helpers', () => {
  it('parses multiple signatures', () => {
    const parsed = parseWebhookSignatureHeader(DOCUMENTED_SIGNATURE_HEADER);

    expect(parsed.timestamp).toBe(DOCUMENTED_TIMESTAMP);
    expect(parsed.signatures).toHaveLength(1);
  });

  it('recognizes documented event types', () => {
    expect(isKnownWebhookEventType('checkout.session.completed')).toBe(true);
    expect(isKnownWebhookEventType('merchant.payment_received')).toBe(true);
    expect(isKnownWebhookEventType('unknown.event')).toBe(false);
  });

  it('verifies and parses through the standalone helpers', () => {
    expect(() => verifyWaveWebhookSignature(documentedInput())).not.toThrow();
    expect(constructWaveWebhookEvent(documentedInput()).id).toBe('AE_ijzo7oGgrlM7');
    expect(() =>
      verifyWaveWebhookSharedSecret({
        authorizationHeader: `Bearer ${DOCUMENTED_SECRET}`,
        secret: DOCUMENTED_SECRET,
      }),
    ).not.toThrow();
    expect(() =>
      verifyWaveWebhookSignature({
        ...documentedInput(),
        signatureHeader: 't=1667920421,v1=bad',
      }),
    ).toThrow(WaveWebhookVerificationError);
  });

  it('narrows events to the documented union', () => {
    const known = toKnownWebhookEvent({
      id: 'EV_1',
      type: 'test.test_event',
      data: {},
    });
    const unknown = toKnownWebhookEvent({ id: 'EV_2', type: 'unknown.event', data: {} });

    expect(known?.type).toBe('test.test_event');
    expect(unknown).toBeUndefined();
  });
});
