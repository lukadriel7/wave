# @lukadriel/wave-sdk

A unified, strictly typed TypeScript SDK for the [Wave Business APIs](https://docs.wave.com/business):
Payouts, Balance & Reconciliation, Checkout, Aggregated Merchants, and Webhooks.

- **Server-side only.** Uses your Wave Business API key; never bundle it into browser or mobile apps.
- **Zero runtime dependencies.** Native `fetch` transport and `node:crypto`.
- **Financial safety first.** Idempotency keys on documented mutations, retries only where the
  operation is provably safe, and a fresh signature for every attempt.
- **Documentation-faithful types.** Amounts stay strings, field names match the API, and every
  documented discrepancy is recorded in
  [docs/documentation-gaps.md](https://github.com/lukadriel7/wave/blob/main/docs/documentation-gaps.md).

## Requirements

| Runtime | Version |
| ------- | ------- |
| Node.js | >= 22   |
| Bun     | >= 1.4  |

The package is ESM-only.

Wave does **not** document a sandbox or test environment, so the SDK does not invent one. The base
URL defaults to `https://api.wave.com` and can be changed with `baseUrl` for controlled test servers.

## Installation

```bash
npm install @lukadriel/wave-sdk
```

## Quick start

```ts
import { WaveClient } from '@lukadriel/wave-sdk';

const wave = new WaveClient({
  apiKey: process.env.WAVE_API_KEY!,
  signingSecret: process.env.WAVE_SIGNING_SECRET, // optional
});

const payout = await wave.payouts.create({
  currency: 'XOF',
  receive_amount: '5000',
  name: 'John Doe',
  mobile: '+2250700000000',
});
```

## Configuration

```ts
import { WaveClient } from '@lukadriel/wave-sdk';

const wave = new WaveClient({
  apiKey: process.env.WAVE_API_KEY!,
  signingSecret: process.env.WAVE_SIGNING_SECRET, // enables Wave-Signature
  baseUrl: 'https://api.wave.com', // default
  timeoutMs: 30_000, // default
  retry: { maxRetries: 2, baseDelayMs: 1000, maxDelayMs: 30_000, jitter: true },
  transport: myTransport, // optional injectable WaveTransport
  logger: { warn: (message, meta) => console.warn(message, meta) },
});
```

| Option          | Default                | Description                                                       |
| --------------- | ---------------------- | ----------------------------------------------------------------- |
| `apiKey`        | —                      | Required. Sent as `Authorization: Bearer <apiKey>`.               |
| `signingSecret` | none                   | When set, every request includes `Wave-Signature`.                |
| `baseUrl`       | `https://api.wave.com` | Absolute `http(s)` URL; trailing slashes are normalized.          |
| `timeoutMs`     | `30000`                | Per-request timeout.                                              |
| `retry`         | two retries            | Retry policy, or `false` to disable.                              |
| `transport`     | global `fetch`         | Implement `WaveTransport` to plug in a custom HTTP stack.         |
| `logger`        | none                   | Receives request metadata only; never headers, bodies or secrets. |

Per-request overrides:

```ts
await wave.balance.retrieve(undefined, {
  timeoutMs: 5_000,
  signal: abortController.signal,
  retry: false,
  idempotencyKey: 'order-2024-0001',
});
```

## Authentication

Wave authenticates requests with API keys bound to a single business wallet:

```
Authorization: Bearer wave_sn_prod_...
```

- Create and revoke keys in the [Wave Business Portal](https://business.wave.com/dev-portal).
- One key per wallet; scope keys to the APIs they need.
- Keep keys in a secrets manager or environment variables. Never commit them.
- The SDK never persists credentials, never logs them, and redacts them from error messages and
  preserved response bodies.

## Request signing

Request signing is optional and configured on the API key. When enabled, Wave requires this header
on every request:

```
Wave-Signature: t={unix-seconds},v1={lowercase-hex-hmac-sha256}
```

The signed payload is `timestamp + raw request body`. GET requests sign the timestamp alone.

```ts
const wave = new WaveClient({
  apiKey: process.env.WAVE_API_KEY!,
  signingSecret: process.env.WAVE_SIGNING_SECRET!,
});
```

Guarantees implemented by the SDK:

- The body is serialized **once**; those exact bytes are signed and transmitted.
- GET requests sign an empty body.
- A fresh timestamp is generated for every attempt, including retries.
- If no `signingSecret` is configured, no signature header is sent.

Wave rejects signatures older than 5 minutes or more than 30 seconds in the future, so keep the
server clock synchronized.

## Idempotency

Wave requires an `Idempotency-Key` header for requests that modify data. Keys may be up to 255
characters; Wave recommends UUIDs.

The SDK generates a random v4 UUID per logical call when you do not supply one, and **reuses that
same key for every retry**:

```ts
const payout = await wave.payouts.create(request);

// Or supply your own key. It is validated before any I/O happens.
await wave.payouts.create(request, { idempotencyKey: 'invoice-2024-0042' });
```

| Operation                                  | Auto idempotency key                           |
| ------------------------------------------ | ---------------------------------------------- |
| `payouts.create`                           | Yes                                            |
| `payouts.reverse`                          | Yes                                            |
| `payoutBatches.create`                     | Yes                                            |
| `reconciliation.refund`                    | Yes                                            |
| `checkout.refund`                          | Yes                                            |
| `checkout.createSession`                   | No — Wave documents no key for this endpoint   |
| `checkout.expire`                          | No — returns 409 when already complete/expired |
| `aggregatedMerchants.create/update/delete` | No                                             |
| `payouts.verifyRecipient`                  | No — read-only verification                    |
| All GET operations                         | No key needed                                  |

Rules to follow in your own system:

- Retry the **same** logical operation with the **same** key.
- Never reuse a key for a different transaction.
- Mark uncertain operations as pending, not failed, until you resolve them with the same key.
- A different key with an identical body creates a duplicate transaction.

## Retries and rate limits

Default policy: two retries, exponential backoff starting at one second, full jitter, capped at 30
seconds. Retries happen only for:

- network failures and timeouts,
- HTTP 408, 429, and 5xx responses,

and only when the operation is documented as safe to retry. **Non-idempotent POSTs — checkout
session creation and aggregated merchant creation — are never retried automatically.** Wave also
documents HTTP 409 for expiring a completed session, so expiry is not auto-retried.

`Retry-After` is honoured when present (seconds or an HTTP date), although Wave's documentation does
not currently describe rate-limit headers or numeric quotas.

A per-request `retry` override on a non-idempotent operation is treated as an explicit assertion by
you that retrying is safe.

## Error handling

```ts
import {
  WaveApiError,
  WaveAuthenticationError,
  WaveAuthorizationError,
  WaveNotFoundError,
  WaveValidationError,
  WaveConflictError,
  WaveRateLimitError,
  WaveServerError,
  WaveNetworkError,
  WaveTimeoutError,
  WaveAbortError,
  WaveConfigurationError,
  WaveWebhookVerificationError,
} from '@lukadriel/wave-sdk';
```

```
WaveError
├── WaveApiError (statusCode, code, details, rawBody, responseHeaders)
│   ├── WaveAuthenticationError     401
│   ├── WaveAuthorizationError      403
│   ├── WaveNotFoundError           404
│   ├── WaveValidationError         400 / 422
│   ├── WaveConflictError           409
│   ├── WaveRateLimitError          429 (+ retryAfterSeconds)
│   └── WaveServerError             5xx
├── WaveNetworkError
│   └── WaveTimeoutError
├── WaveAbortError
├── WaveConfigurationError
└── WaveWebhookVerificationError
```

The parser accepts every documented error envelope:

- `{ "code", "message", "details" }` — the standard envelope,
- `{ "error", "message" }` — used by a payout example,
- `{ "error_code", "error_message" }` — used by aggregated merchants and payout failures.

Validation details are typed as `{ loc, msg, type?, ctx? }`.

A payout may also fail _after_ a successful HTTP response. Always inspect `payout.payout_error` for
`status === 'failed'`, including each payout inside a batch.

## API

### Payouts

```ts
const payout = await wave.payouts.create({
  currency: 'XOF',
  receive_amount: '5000', // whole numbers only for payouts
  name: 'John Doe',
  mobile: '+2250700000000',
  client_reference: 'order-2024-0001',
  payment_reason: 'Order refund',
  national_id: '1751197904376',
  aggregated_merchant_id: 'am-7lks22ap113t4',
});

const samePayout = await wave.payouts.retrieve(payout.id);
const matches = await wave.payouts.search({ client_reference: 'order-2024-0001' });

// Returns nothing; Wave allows reversal within three days and the call is idempotent.
await wave.payouts.reverse(payout.id);
```

Payout states: `processing`, `succeeded`, `failed`, `reversed`.

### Payout batches

```ts
const { id } = await wave.payoutBatches.create({
  payouts: [
    { currency: 'XOF', receive_amount: '1000', mobile: '+221555110219' },
    { currency: 'XOF', receive_amount: '1200', mobile: '+221555110233' },
  ],
});

const batch = await wave.payoutBatches.retrieve(id);
// batch.status: 'processing' | 'complete'
// Inspect each item's status/payout_error individually.
```

Wave's endpoint list writes this path as `/v1/payouts-batch/:id`; the endpoint section and curl
example use `/v1/payout-batch/:id`. The SDK follows the latter.

### Verify a recipient (restricted)

```ts
const verification = await wave.payouts.verifyRecipient({
  mobile: '+221761110010',
  name: 'Alice Adams',
  national_id: 'G4023458',
  amount: '1000',
  currency: 'XOF',
});

verification.within_limits; // boolean | null
verification.name_match; // 'MATCH' | 'NO_MATCH' | 'NAME_NOT_KNOWN' | null
verification.national_id_match; // 'MATCH' | 'NO_MATCH' | 'ID_NOT_KNOWN' | null | undefined
```

This endpoint is disabled by default and enabled case by case for businesses with a documented
compliance justification. Without access it returns HTTP 403, surfaced as
`WaveAuthorizationError`. You do not need it to pay unregistered recipients.

### Balance and reconciliation

```ts
const balance = await wave.balance.retrieve({ include_subaccounts: true });

const page = await wave.reconciliation.listTransactions({
  date: '2022-11-07',
  include_subaccounts: true,
  first: 1000,
});

for await (const transaction of wave.reconciliation.iterateTransactions({ date: '2022-11-07' })) {
  console.log(transaction.transaction_id, transaction.amount, transaction.currency);
}

await wave.reconciliation.refund('T_VZSWJF5MMQ');
```

Transactions are ordered oldest first and paginate when a day exceeds 1000 entries. Amounts, fees
and balances are strings.

### Checkout

```ts
const session = await wave.checkout.createSession({
  amount: '1000',
  currency: 'XOF',
  error_url: 'https://example.com/error',
  success_url: 'https://example.com/success',
  client_reference: 'order-123',
  restrict_payer_mobile: '+221761110010',
});

// Open this in the customer's browser; never inside an embedded webview.
console.log(session.wave_launch_url);

await wave.checkout.retrieve(session.id);
await wave.checkout.retrieveByTransactionId(session.transaction_id);
await wave.checkout.search({ client_reference: 'order-123' });
await wave.checkout.refund(session.id); // repeated refunds still return 200
await wave.checkout.expire(session.id); // 409 when already complete/expired
```

Checkout states: `open`, `complete`, `expired`. Payment states: `processing`, `cancelled`,
`succeeded`.

`restrict_payer_mobile` was previously named `enforce_payer_mobile`; Wave documents the old name as
still accepted but deprecated, so the SDK uses the new name only.

### Aggregated merchants

```ts
for await (const merchant of wave.aggregatedMerchants.iterate()) {
  console.log(merchant.id, merchant.name, merchant.is_locked);
}

const merchant = await wave.aggregatedMerchants.create({
  name: 'Moustaphas Groceries',
  business_type: 'other', // 'fintech' | 'other'
  business_description: 'A grocery store in the heart of the city.',
  business_registration_identifier: 'A-12234-M',
  business_sector: 'retail',
  website_url: 'https://groceries.example.com',
  manager_name: 'Moustapha',
});

await wave.aggregatedMerchants.update(merchant.id, { ... });
await wave.aggregatedMerchants.delete(merchant.id); // 204, no body
```

Fee structures are `one_percent`, `one_fifty_bps`, and `two_percent`. Locked merchants reject
updates with HTTP 403 (`record-locked`) but can still be deleted.

Wave's response table names a field `business_registration_id`, while its examples return
`business_registration_identifier`. The SDK types both as optional.

## Webhooks

Wave registers webhooks through the Business Portal; there is no public webhook CRUD API. The SDK
provides verification and typed events.

### Signing secret (recommended)

```ts
import { constructWaveWebhookEvent, toKnownWebhookEvent } from '@lukadriel/wave-sdk';

// `rawBody` must be the exact bytes Wave sent. Do not parse and re-serialize first.
const event = constructWaveWebhookEvent({
  rawBody,
  signatureHeader: request.headers['wave-signature'],
  secret: process.env.WAVE_WEBHOOK_SECRET!,
});

const known = toKnownWebhookEvent(event);
if (known?.type === 'checkout.session.completed') {
  console.log(known.data.id, known.data.transaction_id);
}
```

Verification details:

- HMAC-SHA256 over `timestamp + rawBody`, compared in constant time.
- Multiple `v1=` signatures are accepted, which supports Wave's secret-rotation flow.
- Timestamps older than 5 minutes are rejected by default (`toleranceSeconds` is configurable).
- Missing, malformed or mismatched headers raise `WaveWebhookVerificationError` with a `reason`.

### Shared secret

```ts
import { verifyWaveWebhookSharedSecret } from '@lukadriel/wave-sdk';

verifyWaveWebhookSharedSecret({
  authorizationHeader: request.headers.authorization,
  secret: process.env.WAVE_WEBHOOK_SECRET!,
});
```

### Event types

`checkout.session.completed`, `checkout.session.payment_failed`, `b2b.payment_received`,
`b2b.payment_failed`, `merchant.payment_received`, `remittance.delivered`, `remittance.reversed`,
`test.test_event`.

Every event has the shape `{ id, type, data }`. Use `id` for de-duplication: Wave may deliver the
same event more than once, and events may arrive out of order. Payload schemas for
`b2b.payment_failed`, `remittance.delivered`, `remittance.reversed` and `test.test_event` are not
published by Wave, so their `data` is typed as `unknown`.

### Delivery expectations

- Respond with HTTP 2xx within 5 seconds, then process asynchronously.
- Wave retries for up to 3 days when the response is not 2xx.
- Events may be missed, duplicated, or delivered out of order.
- Whitelist Wave's published source IP ranges; see
  [docs/security.md](https://github.com/lukadriel7/wave/blob/main/docs/security.md#webhook-source-ip-allowlist).

## Production security recommendations

1. **Server-side only.** Never expose the API key or signing secret to browsers or mobile apps.
2. **Enable request signing** so a leaked API key alone cannot be used.
3. **Enable API key IP allowlisting** in the Business Portal and use static egress IPs.
4. **Use scoped keys**, one per wallet and API family; rotate keys regularly.
5. **Verify webhooks** against raw bytes and keep the replay window small.
6. **Deduplicate:** persist idempotency keys and webhook event IDs.
7. **Treat unknown outcomes as pending** and resolve them with the same idempotency key or by
   fetching the payout.
8. **Avoid logging payloads and headers.** The SDK logger receives metadata only.
9. **Keep clocks synchronized**; signature timestamps must be recent.

## API coverage and documentation gaps

- [API coverage matrix](https://github.com/lukadriel7/wave/blob/main/docs/api-coverage.md)
- [Documentation discrepancies and gaps](https://github.com/lukadriel7/wave/blob/main/docs/documentation-gaps.md)
- [Security model](https://github.com/lukadriel7/wave/blob/main/docs/security.md)

## TypeScript design

- Strict compiler settings, including `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`.
- No `any` in the public surface.
- Request and response models are separate.
- Documented field names are preserved (`receive_amount`, `client_reference`, `when_created`, …).
- Monetary amounts remain strings; nullable fields are `| null`, absent fields are optional.
- Literal unions model documented states and enums.

## Examples

Runnable examples live in
[examples/](https://github.com/lukadriel7/wave/tree/main/examples):

```bash
WAVE_API_KEY=... npx tsx examples/payout.ts
WAVE_API_KEY=... npx tsx examples/payout-batch.ts
WAVE_API_KEY=... npx tsx examples/balance-reconciliation.ts
WAVE_API_KEY=... npx tsx examples/checkout.ts
WAVE_API_KEY=... npx tsx examples/aggregated-merchants.ts
WAVE_WEBHOOK_SECRET=... npx tsx examples/webhook-verify.ts
```

## Development

```bash
npm install
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm pack --dry-run
```

Linting uses [Oxlint](https://oxc.rs/docs/guide/usage/linter) and formatting uses
[Oxfmt](https://oxc.rs/docs/guide/usage/formatter); see
[docs/tooling.md](https://github.com/lukadriel7/wave/blob/main/docs/tooling.md) for the
ESLint/Prettier mapping and known coverage gaps.

Bun compatibility is validated after a build:

```bash
npm run build
npm run smoke:bun
```

`npm pack` and `npm publish` run the `prepack` script, which rebuilds `dist/` so the tarball never
ships stale or missing JavaScript and declaration files. The tarball contains `dist/`, `src/` (needed
by the declaration maps), `README.md`, `CHANGELOG.md`, `LICENSE`, and `NOTICE` only.

## Releasing

Releases are published manually by a maintainer who is authenticated to the `@lukadriel` npm scope.
CI validates the commit but does not publish.

1. Bump the version: `npm version <patch|minor|major> --no-git-tag-version`.
2. Move the `[Unreleased]` entries in [CHANGELOG.md](https://github.com/lukadriel7/wave/blob/main/CHANGELOG.md)
   into a new `## [x.y.z] - YYYY-MM-DD` section and update the comparison links.
3. Run the full gate:
   `npm ci && npm run typecheck && npm run lint && npm run format:check && npm test`.
4. Inspect the tarball with `npm pack --dry-run`: it must contain `dist/index.js`,
   `dist/index.d.ts`, `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`, and `NOTICE`, and must
   not contain `tests/`, `examples/`, `.env*`, or build configuration.
5. Publish with `npm publish`. `prepublishOnly` re-runs typecheck, lint, and tests, then `prepack`
   rebuilds `dist/`. The package is published publicly under the scope through
   `publishConfig.access`.
6. Push the commit and tag, then create a GitHub release whose notes mirror the new changelog
   section.

The repository must be clean before tagging; never commit API keys, signing secrets, or `.env` files.

## License

Apache License 2.0. See
[LICENSE](https://github.com/lukadriel7/wave/blob/main/LICENSE) and
[NOTICE](https://github.com/lukadriel7/wave/blob/main/NOTICE).
