# Security model

This SDK handles credentials that can move money. It is designed for trusted server-side
environments only.

## Credential handling

| Credential     | Where it is used                         | What the SDK does                                           |
| -------------- | ---------------------------------------- | ----------------------------------------------------------- |
| API key        | `Authorization: Bearer` on every request | Kept in memory only; never logged, serialized, or persisted |
| Signing secret | `Wave-Signature` computation             | Kept in memory only; used only for HMAC                     |
| Webhook secret | Webhook verification                     | Accepted per call or per client; never logged               |

- Error messages, validation details, response headers and preserved response bodies are scrubbed of
  the configured API key and signing secret before they are exposed as `WaveApiError`.
- The optional logger receives only `method`, `path`, `attempt`, `status`, and `durationMs`. Headers,
  bodies, query strings, and credentials are never passed.
- Logger failures are swallowed so diagnostics cannot break a request.

## Request signing

Wave's documented algorithm:

1. `timestamp` = Unix time in integer seconds.
2. `payload` = `timestamp` concatenated with the raw request body.
3. `signature` = HMAC-SHA256(payload, signing secret), lowercase hexadecimal.
4. `Wave-Signature: t={timestamp},v1={signature}`.

Implementation guarantees:

- The JSON body is serialized exactly once. The same string is signed and handed to the transport,
  so no re-serialization can change key order, whitespace, or escaping.
- GET requests sign an empty body (payload is the timestamp alone).
- Every attempt, including retries, computes a new timestamp and signature.
- Without a configured signing secret, no signature header is sent.

Wave rejects timestamps more than 5 minutes in the past or more than 30 seconds in the future. Keep
server clocks synchronized (NTP).

## Idempotency as a safety control

- Keys are 1–255 characters; the SDK generates v4 UUIDs and validates caller-supplied keys before
  any I/O.
- One key is generated per logical SDK call and reused for every retry of that call.
- Keys are never persisted by the SDK; persist them yourself if you need to reconcile across process
  restarts.
- Automatic retries are limited to operations with a documented idempotency mechanism or natural
  idempotency (GET, PUT, DELETE, documented idempotent POSTs).
- Checkout session creation, checkout expiry, and aggregated merchant creation are never retried
  automatically.

## Webhook verification

Use the signing-secret strategy for production.

- The signature is HMAC-SHA256 over `timestamp + raw request body`.
- Always verify against the original bytes. Parsing and re-serializing JSON changes whitespace and
  sometimes key order, which invalidates the signature.
- Multiple `v1=` signatures are accepted simultaneously, supporting Wave's rotation flow.
- Timestamps older than 300 seconds are rejected by default.
- Signature comparison uses `crypto.timingSafeEqual`.
- Shared-secret verification compares the `Bearer` token in constant time.

Handling guidance:

- Return HTTP 2xx within 5 seconds, then process asynchronously.
- Treat events as at-least-once: persist `event.id` and de-duplicate.
- Assume events can be missing or out of order; reconcile with the REST API when needed.
- Reject unverified requests with HTTP 401 and do not parse the payload before verification.

## Webhook source IP allowlist

Wave requires allowlisting its published source ranges:

```
87.192.0.0/19      (new range announced for October 2026)
104.155.43.220/32
34.140.23.175/32
34.22.138.147/32
34.76.157.22/32
34.78.253.137/32
34.79.119.200/32
35.189.207.30/32
35.195.255.192/32
35.205.122.113/32
35.205.190.121/32
35.233.61.130/32
35.240.61.196/32
35.240.75.65/32
35.241.190.127/32
35.241.219.1/32
```

Allowlist every range; Wave warns that partial allowlists can randomly reject deliveries. Re-check
the official Webhooks page before relying on this snapshot.

## API key protection

- Create separate keys per wallet and per API family.
- Enable request signing and IP allowlisting in the Business Portal.
- Use static egress IPs (reserved/elastic addresses) so allowlisting stays valid.
- Rotate keys by creating a replacement, deploying it, then revoking the old key.
- Never commit keys, paste them into tickets, or log them.

## Operational recommendations

1. Persist your own idempotency key alongside each payout or refund so you can retry after a crash.
2. Treat timeouts, connection failures, 408, and 5xx as an **unknown** outcome: retry with the same
   key or fetch the resource by ID.
3. Never mark a payout failed because of a transport error.
4. Use `client_reference` for reconciliation; it is searchable for payouts and checkout sessions.
5. Verify payouts in batches individually; batch status does not imply payment success.
6. Keep dependencies minimal; this SDK has no runtime dependencies.
