/**
 * Payout examples.
 *
 * Run with:
 *   WAVE_API_KEY=... WAVE_SIGNING_SECRET=... npx tsx examples/payout.ts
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
  timeoutMs: 15_000,
});

// Create a payout. The SDK generates and reuses an Idempotency-Key for this call.
const payout = await wave.payouts.create({
  currency: 'XOF',
  receive_amount: '5000',
  name: 'John Doe',
  mobile: '+2250700000000',
  client_reference: 'order-2024-0001',
  payment_reason: 'Order refund',
});

console.log(`Created payout ${payout.id} with status ${payout.status}`);

if (payout.status === 'failed') {
  // A payout can be returned successfully and still fail during execution.
  console.error(`Payout failed: ${payout.payout_error?.error_code ?? 'unknown'}`);
}

// Retrieve the current state.
const refreshed = await wave.payouts.retrieve(payout.id);
console.log(`Payout ${refreshed.id} is ${refreshed.status}`);

// Search by client reference; currently the only documented search parameter.
const matches = await wave.payouts.search({ client_reference: 'order-2024-0001' });
console.log(`Found ${matches.result.length} payout(s) for the reference`);

// Reverse within the documented three-day window. The endpoint is idempotent.
await wave.payouts.reverse(payout.id);
console.log(`Reversed payout ${payout.id}`);
