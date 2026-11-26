/**
 * Balance and reconciliation examples.
 *
 * Run with:
 *   WAVE_API_KEY=... npx tsx examples/balance-reconciliation.ts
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

const balance = await wave.balance.retrieve({ include_subaccounts: true });
console.log(`Balance: ${balance.amount} ${balance.currency}`);

// One day of transactions, following every page automatically.
const today = new Date().toISOString().slice(0, 10);

for await (const transaction of wave.reconciliation.iterateTransactions({ date: today })) {
  const reversal = transaction.is_reversal === true ? ' (reversal)' : '';
  console.log(
    `${transaction.timestamp} ${transaction.transaction_id} ${transaction.amount} ${transaction.currency}${reversal}`,
  );
}

// Refund a received payment. The SDK sends an idempotency key and returns nothing on success.
const transactionId = process.env['WAVE_TRANSACTION_ID'];
if (transactionId !== undefined && transactionId.length > 0) {
  await wave.reconciliation.refund(transactionId);
  console.log(`Refunded transaction ${transactionId}`);
}
