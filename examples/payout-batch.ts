/**
 * Payout batch example: submit, then poll until the batch is complete.
 *
 * Run with:
 *   WAVE_API_KEY=... npx tsx examples/payout-batch.ts
 */
import { WaveClient } from '../src/index.js';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing required environment variable ${name}.`);
  }
  return value;
}

const wave = new WaveClient({ apiKey: requireEnv('WAVE_API_KEY') });

const { id } = await wave.payoutBatches.create({
  payouts: [
    { currency: 'XOF', receive_amount: '1000', name: 'Fatou Ndiaye', mobile: '+221555110219' },
    { currency: 'XOF', receive_amount: '1200', name: 'Moustapha Mbaye', mobile: '+221555110233' },
    { currency: 'XOF', receive_amount: '16000', name: 'Mame Diop', mobile: '+221555144081' },
  ],
});

console.log(`Submitted payout batch ${id}`);

// Batches are processed asynchronously. Poll every couple of seconds.
for (;;) {
  const batch = await wave.payoutBatches.retrieve(id);

  if (batch.status === 'complete') {
    for (const payout of batch.payouts) {
      if (payout.status === 'failed') {
        console.error(
          `Payout ${payout.id} failed: ${payout.payout_error?.error_code ?? 'unknown'}`,
        );
      } else {
        console.log(`Payout ${payout.id}: ${payout.status}`);
      }
    }
    break;
  }

  await new Promise((resolve) => setTimeout(resolve, 2000));
}
