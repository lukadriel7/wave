/**
 * Checkout examples.
 *
 * Run with:
 *   WAVE_API_KEY=... WAVE_SIGNING_SECRET=... npx tsx examples/checkout.ts
 */
import { WaveClient } from '../src/index.js';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing required environment variable ${name}.`);
  }
  return value;
}

const wave = new WaveClient({
  apiKey: requireEnv('WAVE_API_KEY'),
  ...(process.env['WAVE_SIGNING_SECRET'] === undefined
    ? {}
    : { signingSecret: process.env['WAVE_SIGNING_SECRET'] }),
});

const session = await wave.checkout.createSession({
  amount: '1000',
  currency: 'XOF',
  error_url: 'https://example.com/error',
  success_url: 'https://example.com/success',
  client_reference: 'order-123',
  restrict_payer_mobile: '+221761110010',
});

// Redirect the customer's browser to this URL. Never open it in an embedded webview.
console.log(`Redirect the customer to: ${session.wave_launch_url}`);

// Poll or receive a webhook for the final state.
const refreshed = await wave.checkout.retrieve(session.id);
console.log(`Checkout ${refreshed.id}: ${refreshed.checkout_status}/${refreshed.payment_status}`);

// Look a session up by the Wave transaction id shown to the customer.
if (refreshed.transaction_id.length > 0) {
  const byTransaction = await wave.checkout.retrieveByTransactionId(refreshed.transaction_id);
  console.log(`Session ${byTransaction.id} found by transaction id`);
}

// Search by your own reference.
const matches = await wave.checkout.search({ client_reference: 'order-123' });
console.log(`Found ${matches.result.length} checkout session(s)`);

// Refunding twice is safe; Wave returns success without creating another transaction.
await wave.checkout.refund(session.id);
console.log(`Refunded checkout ${session.id}`);

// Expiring an open session returns HTTP 409 if it is already complete or expired.
if (refreshed.checkout_status === 'open') {
  await wave.checkout.expire(session.id);
  console.log(`Expired checkout ${session.id}`);
}
