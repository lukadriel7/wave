/**
 * Aggregated merchant examples.
 *
 * Run with:
 *   WAVE_API_KEY=... npx tsx examples/aggregated-merchants.ts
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

// List every merchant, following pagination cursors.
for await (const merchant of wave.aggregatedMerchants.iterate()) {
  console.log(
    `${merchant.id} ${merchant.name} (${merchant.business_type}) locked=${merchant.is_locked}`,
  );
}

const merchantId = process.env['WAVE_AGGREGATED_MERCHANT_ID'];
if (merchantId !== undefined && merchantId.length > 0) {
  const merchant = await wave.aggregatedMerchants.retrieve(merchantId);
  console.log(`Retrieved ${merchant.name}`);

  // Updates fail with HTTP 403 and error code `record-locked` once Wave has reviewed the merchant.
  if (!merchant.is_locked) {
    const updated = await wave.aggregatedMerchants.update(merchant.id, {
      name: merchant.name,
      business_type: merchant.business_type,
      business_description: merchant.business_description,
      ...(merchant.website_url === undefined ? {} : { website_url: merchant.website_url }),
      ...(merchant.manager_name === undefined ? {} : { manager_name: merchant.manager_name }),
    });
    console.log(`Updated ${updated.name}`);
  }
}

// Creating a merchant is not idempotent and is never retried automatically.
const createRequest = process.env['WAVE_CREATE_AGGREGATED_MERCHANT'];
if (createRequest === 'true') {
  const created = await wave.aggregatedMerchants.create({
    name: 'Example Merchant',
    business_type: 'other',
    business_description: 'Created by the SDK example.',
  });
  console.log(`Created ${created.id}`);

  // Delete returns HTTP 204 with no body.
  await wave.aggregatedMerchants.delete(created.id);
  console.log(`Deleted ${created.id}`);
}
