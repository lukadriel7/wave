# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-11-27

### Added

- Initial unified SDK for the Wave Business APIs.
- Payout API: create, retrieve, search, reverse, verify recipient.
- Payout batches: create, retrieve.
- Balance and Reconciliation APIs: retrieve balance, list transactions, refund a transaction.
- Checkout API: create, retrieve, retrieve by transaction ID, search, refund, expire.
- Aggregated Merchants API: list, create, retrieve, update, delete.
- Webhook signature verification (signing secret and shared secret) and typed event envelope.
- Optional HMAC-SHA256 request signing, idempotency key handling, configurable retries.

### Changed

- Relicensed the project under the Apache License 2.0.
- Migrated linting from ESLint to Oxlint and formatting from Prettier to Oxfmt. See
  [docs/tooling.md](docs/tooling.md) for the rule and option mapping, including unsupported checks.

[Unreleased]: https://github.com/lukadriel7/wave/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/lukadriel7/wave/releases/tag/v0.1.0
