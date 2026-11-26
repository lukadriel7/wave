/**
 * Minimal webhook receiver that verifies Wave signatures against the raw request body.
 *
 * Run with:
 *   WAVE_WEBHOOK_SECRET=... PORT=3000 npx tsx examples/webhook-verify.ts
 */
import { createServer } from 'node:http';
import { constructWaveWebhookEvent, toKnownWebhookEvent } from '../src/index.js';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing required environment variable ${name}.`);
  }
  return value;
}

const secret = requireEnv('WAVE_WEBHOOK_SECRET');
const port = Number(process.env['PORT'] ?? '3000');
const processedEventIds = new Set<string>();

const server = createServer((request, response) => {
  if (request.method !== 'POST') {
    response.writeHead(405).end();
    return;
  }

  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => {
    chunks.push(chunk);
  });

  request.on('end', () => {
    // The signature is only valid for the exact bytes Wave sent.
    const rawBody = Buffer.concat(chunks);

    try {
      const signatureHeader = request.headers['wave-signature'];
      const event = constructWaveWebhookEvent({
        rawBody,
        signatureHeader: Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader,
        secret,
      });

      // Wave may deliver the same event more than once and out of order.
      if (processedEventIds.has(event.id)) {
        response.writeHead(200).end();
        return;
      }
      processedEventIds.add(event.id);

      // Respond with 2xx within five seconds, then do heavy work asynchronously.
      response.writeHead(200).end();

      const known = toKnownWebhookEvent(event);
      if (known === undefined) {
        console.log(`Unhandled event ${event.type}`);
        return;
      }

      switch (known.type) {
        case 'checkout.session.completed':
          console.log(`Checkout ${known.data.id} completed`);
          break;
        case 'checkout.session.payment_failed':
          console.log(`Checkout ${known.data.id} failed: ${known.data.last_payment_error.code}`);
          break;
        case 'merchant.payment_received':
          console.log(`Received ${known.data.amount} ${known.data.currency}`);
          break;
        default:
          console.log(`Unhandled event ${known.type}`);
      }
    } catch (error) {
      console.error('Rejected webhook:', error instanceof Error ? error.message : error);
      response.writeHead(401).end();
    }
  });
});

server.listen(port, () => {
  console.log(`Listening for Wave webhooks on http://localhost:${port}`);
});
