# API coverage matrix

Source: official Wave documentation at `docs.wave.com` (business, payout, balance-api, checkout,
aggregated-merchants, webhook), inspected on 2026-11-26. Base URL: `https://api.wave.com`.

Legend for **Auto-key**: whether the SDK generates and sends an `Idempotency-Key` for that
operation. **Auto-retry**: whether transient failures (network, 408, 429, 5xx) are retried without
caller opt-in.

## Payout API

| SDK call                       | Method and path                            | Auto-key | Auto-retry      | Return type                 |
| ------------------------------ | ------------------------------------------ | -------- | --------------- | --------------------------- |
| `wave.payouts.create`          | `POST /v1/payout`                          | Yes      | Yes             | `Payout`                    |
| `wave.payouts.retrieve`        | `GET /v1/payout/:id`                       | No       | Yes             | `Payout`                    |
| `wave.payouts.search`          | `GET /v1/payouts/search?client_reference=` | No       | Yes             | `SearchPayoutsResponse`     |
| `wave.payouts.reverse`         | `POST /v1/payout/:id/reverse`              | Yes      | Yes             | `void`                      |
| `wave.payouts.verifyRecipient` | `POST /v1/verify_recipient/`               | No       | Yes (read-only) | `RecipientVerification`     |
| `wave.payoutBatches.create`    | `POST /v1/payout-batch`                    | Yes      | Yes             | `CreatePayoutBatchResponse` |
| `wave.payoutBatches.retrieve`  | `GET /v1/payout-batch/:id`                 | No       | Yes             | `PayoutBatch`               |

Restrictions and semantics:

- `verifyRecipient` is disabled by default and returns HTTP 403 unless Wave enables it for your
  business. It requires a documented compliance justification.
- Payout amounts must be whole numbers and are transported as strings.
- A payout can fail after a successful HTTP response; check `payout_error` on the `Payout`, including
  each item of a batch.
- Payout states: `processing`, `succeeded`, `failed`, `reversed`.
- Batch states: `processing`, `complete`.
- Search currently supports only `client_reference`.

## Balance & Reconciliation API

| SDK call                                  | Method and path                    | Auto-key | Auto-retry | Return type                   |
| ----------------------------------------- | ---------------------------------- | -------- | ---------- | ----------------------------- |
| `wave.balance.retrieve`                   | `GET /v1/balance`                  | No       | Yes        | `Balance`                     |
| `wave.reconciliation.listTransactions`    | `GET /v1/transactions`             | No       | Yes        | `TransactionPage`             |
| `wave.reconciliation.iterateTransactions` | follows `page_info.end_cursor`     | No       | Yes        | `AsyncGenerator<Transaction>` |
| `wave.reconciliation.refund`              | `POST /v1/transactions/:id/refund` | Yes      | Yes        | `void`                        |

- Query parameters: `date`, `after`, `include_subaccounts`, and the documented generic `first`.
- Transactions are ordered oldest first and paginate beyond 1000 entries.
- The refund endpoint returns no body and is documented as idempotent.

## Checkout API

| SDK call                                | Method and path                                      | Auto-key | Auto-retry | Return type                      |
| --------------------------------------- | ---------------------------------------------------- | -------- | ---------- | -------------------------------- |
| `wave.checkout.createSession`           | `POST /v1/checkout/sessions`                         | No       | No         | `CheckoutSession`                |
| `wave.checkout.retrieve`                | `GET /v1/checkout/sessions/:id`                      | No       | Yes        | `CheckoutSession`                |
| `wave.checkout.retrieveByTransactionId` | `GET /v1/checkout/sessions?transaction_id=`          | No       | Yes        | `CheckoutSession`                |
| `wave.checkout.search`                  | `GET /v1/checkout/sessions/search?client_reference=` | No       | Yes        | `SearchCheckoutSessionsResponse` |
| `wave.checkout.refund`                  | `POST /v1/checkout/sessions/:id/refund`              | Yes      | Yes        | `void`                           |
| `wave.checkout.expire`                  | `POST /v1/checkout/sessions/:id/expire`              | No       | No         | `void`                           |

- Checkout states: `open`, `complete`, `expired`. Payment states: `processing`, `cancelled`,
  `succeeded`.
- `wave_launch_url` must be opened in the customer's browser, not a webview.
- Refunding twice returns HTTP 200 without a second transaction.
- Expiring a completed or expired session returns HTTP 409, so it is not retried automatically.

## Aggregated Merchants API

| SDK call                            | Method and path                       | Auto-key | Auto-retry | Return type                          |
| ----------------------------------- | ------------------------------------- | -------- | ---------- | ------------------------------------ |
| `wave.aggregatedMerchants.list`     | `GET /v1/aggregated_merchants`        | No       | Yes        | `AggregatedMerchantsPage`            |
| `wave.aggregatedMerchants.iterate`  | follows `page_info.end_cursor`        | No       | Yes        | `AsyncGenerator<AggregatedMerchant>` |
| `wave.aggregatedMerchants.create`   | `POST /v1/aggregated_merchants`       | No       | No         | `AggregatedMerchant`                 |
| `wave.aggregatedMerchants.retrieve` | `GET /v1/aggregated_merchants/:id`    | No       | Yes        | `AggregatedMerchant`                 |
| `wave.aggregatedMerchants.update`   | `PUT /v1/aggregated_merchants/:id`    | No       | Yes        | `AggregatedMerchant`                 |
| `wave.aggregatedMerchants.delete`   | `DELETE /v1/aggregated_merchants/:id` | No       | Yes        | `void` (204)                         |

- Names must be unique; duplicates return `duplicate-aggregated-merchant-name`.
- Locked merchants reject updates with HTTP 403 (`record-locked`) but can still be deleted.
- Business types: `fintech`, `other`. Fee structures: `one_percent`, `one_fifty_bps`,
  `two_percent`.

## Webhooks

| Capability                                   | SDK entry point                                                     |
| -------------------------------------------- | ------------------------------------------------------------------- |
| Verify `Wave-Signature` (signing secret)     | `wave.webhooks.verifySignature`, `verifyWaveWebhookSignature`       |
| Verify and parse an event                    | `wave.webhooks.constructEvent`, `constructWaveWebhookEvent`         |
| Verify shared-secret `Authorization: Bearer` | `wave.webhooks.verifySharedSecret`, `verifyWaveWebhookSharedSecret` |
| Typed known events                           | `toKnownWebhookEvent`, `KnownWebhookEvent`                          |
| Parse the header                             | `parseWebhookSignatureHeader`                                       |

Not implemented because Wave publishes no API for it: webhook registration, listing, updating, or
deleting. Those are portal-only operations.

Documented delivery behavior the SDK helps you implement:

- Respond with 2xx within 5 seconds.
- Wave retries for up to 3 days.
- Events can be missed, duplicated, or out of order; use `event.id` for idempotency.
- Source IP allowlisting is required; see [security.md](security.md#webhook-source-ip-allowlist).

## Summary

| Family                   | Documented HTTP operations     | Implemented                     |
| ------------------------ | ------------------------------ | ------------------------------- |
| Payout                   | 7                              | 7                               |
| Balance & Reconciliation | 3                              | 3                               |
| Checkout                 | 6                              | 6                               |
| Aggregated Merchants     | 5                              | 5                               |
| Webhooks                 | verification and event parsing | implemented; no CRUD API exists |
