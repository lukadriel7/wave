# Documentation discrepancies and gaps

Wave's documentation is the source of truth for this SDK. Where it is incomplete or internally
inconsistent, the SDK records the discrepancy instead of inventing behavior. Each item below states
what the documentation says and what the SDK does.

## 1. Payout batch retrieval path

- **Endpoint list:** `GET /v1/payouts-batch/:id`
- **Endpoint section:** `GET /v1/payout-batch/:id`
- **Curl example:** `GET /v1/payout-batch/pb-185skxq8g1006`
- **Create path:** the endpoint list and curl use `POST /v1/payout-batch`, while the section heading
  writes `POST /v1/payout-batch/` with a trailing slash.

**SDK:** uses `/v1/payout-batch` and `/v1/payout-batch/:id` (the executable examples). If Wave
clarifies the paths, only `PayoutBatchesResource` changes.

## 2. Payout create error envelope

One payout example returns `{ "error": "request-validation-error", "message": "Invalid phone
number." }`, while the shared error documentation and other examples use `{ "code", "message",
"details" }`.

**SDK:** the error parser accepts `code`, `error`, and `error_code`, and `message` or
`error_message`, so all documented shapes map to `WaveApiError.code` and `.message`.

## 3. Verify recipient path and rate-limit note

- The endpoint section documents `POST /v1/verify_recipient/`.
- The rate-limiting note mentions the legacy path `/v1/user_name_matches/`.

**SDK:** calls `/v1/verify_recipient/` (the documented endpoint with the trailing slash) and does not
call the legacy path. Access is restricted: HTTP 403 is expected unless Wave enables it.

## 4. Aggregated merchant registration field name

- Response attribute table: `business_registration_id`
- Request object and response examples: `business_registration_identifier`

**SDK:** request type uses `business_registration_identifier`; response type exposes both fields as
optional so either shape compiles and is preserved. No value is transformed.

## 5. Aggregated merchant error envelope

The return-object table documents `{ error_code, error_message }`, while the API examples use
`{ code, message, details }` and `{ code, message }`.

**SDK:** the shared parser accepts both envelopes. `WaveApiError.code` holds either form and
`details` is populated when present.

## 6. Checkout event statuses outside the session enums

The Checkout Session object documents:

- `checkout_status`: `open`, `complete`, `expired`
- `payment_status`: `processing`, `cancelled`, `succeeded`

The `checkout.session.payment_failed` webhook example returns `payment_status: "failed"` and
`checkout_status: "failed"`.

**SDK:** session types follow the object documentation. The webhook event data type preserves the
literal `'failed'` values from the event example, with a comment noting the inconsistency.

## 7. Rate limiting details

Wave documents HTTP 429 responses but publishes no rate limits, quota headers, or `Retry-After`
behavior.

**SDK:** retries 429 responses with exponential backoff and honours `Retry-After` when it is present
(seconds or HTTP date). It does not assume headers exist and does not document invented quotas.
`WaveRateLimitError.retryAfterSeconds` is populated only when provided.

## 8. No documented sandbox or test environment

Neither the Business nor Payout pages document a sandbox URL, test keys, or a test mode.

**SDK:** ships no sandbox URL. `baseUrl` is configurable for controlled test servers, and automated
tests use a local HTTP server rather than the Wave network.

## 9. Undocumented idempotency support on some mutations

Wave states that every request modifying data must provide an idempotency key, but only the payout
create and batch create examples include the header. Checkout creation, checkout refund/expire,
transaction refund and aggregated merchant mutations do not document support.

**SDK:**

- Auto-generates and sends a key for documented financial mutations: payout create, payout batch
  create, payout reverse, transaction refund, checkout refund.
- Does not send a key for checkout creation, checkout expiry, recipient verification, or aggregated
  merchant mutations.
- Never auto-retries operations without a documented idempotency mechanism (checkout create,
  checkout expire, aggregated merchant create).

## 10. Optional versus nullable fields

Examples mix omitted fields and explicit `null` values (for example checkout `client_reference` and
`last_payment_error`, and aggregated merchant `business_sector`,
`business_registration_identifier`).

**SDK:** model fields as optional when they can be absent, and `| null` when examples return `null`.
No field is silently dropped.

## 11. Payout search scope

Documentation states search currently supports only `client_reference`.

**SDK:** `SearchPayoutsQuery` has exactly that one required field. No speculative filters.

## 12. Undocumented webhook payload schemas

Examples exist for `checkout.session.completed`, `checkout.session.payment_failed`,
`b2b.payment_received`, and `merchant.payment_received`. No data schema is published for
`b2b.payment_failed`, `remittance.delivered`, `remittance.reversed`, or `test.test_event`.

**SDK:** typed data for documented examples, `unknown` for undocumented payloads. Event `type` and
`id` remain typed and usable for routing and de-duplication.

## 13. Transaction page extras

The transactions example includes `page_info.start_cursor`, which is not in the documented Page Info
object (only `has_next_page` and `end_cursor`).

**SDK:** `PageInfo` models the documented fields. Unknown extra JSON fields remain available at
runtime because responses are not stripped, but they are not typed.

## 14. Payout amount decimals

The Payout API types section requires whole-number amounts with no decimal places. The shared
Balance and Checkout types allow up to two decimal places depending on the currency, and XOF allows
none.

**SDK:** amounts remain strings everywhere; no rounding or coercion is performed. Validation of
currency-specific decimals is left to Wave, which returns `request-validation-error` details.

## 15. Frontend-only constraints

Checkout requires opening `wave_launch_url` in the user's browser and warns against webviews.
Webhook endpoints must use HTTPS, respond within 5 seconds, and allowlist Wave's source IPs.

**SDK:** documented in the README and security guide; the SDK itself cannot enforce browser or
network policy.

## 16. Example request-signature header

The Payout API shows an example `Wave-Signature` header alongside a placeholder signing secret and a
sample body. That header is not reproducible from the placeholder secret and body shown.

**SDK:** tests use the fully reproducible secret + body + header triple published in the Webhooks
documentation, which uses the same HMAC-SHA256 construction. The signing algorithm follows the
documented steps exactly (timestamp concatenated with the raw body, lowercase hex digest).
