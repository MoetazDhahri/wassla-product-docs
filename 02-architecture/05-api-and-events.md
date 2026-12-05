# API and Events

Purpose: define how clients, partners and the seller's own systems talk to Wassla: API conventions, the endpoint catalog, outbound webhooks, internal events, the outbox, and inbound webhooks.
Owner: P2
Related: [System overview](01-system-overview.md) · [Backend architecture](02-backend-architecture.md) · [Data model](04-data-model.md) · [Partner bank integration](06-partner-bank-integration.md) · [Security and privacy](08-security-and-privacy.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Notifications catalog](../01-business-logic/11-notifications-catalog.md) · [ADR-008](../04-decisions/ADR-008-idempotency-and-outbox.md) · [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md)

The OpenAPI 3.1 file is the single contract (M-30, `ADR-017`). No endpoint is built before it is in the file. This document explains the conventions and lists what the file must contain. Paths below are relative to the API host.

---

## 1. API conventions

### 1.1 General

| Topic | Convention |
|---|---|
| Style | REST over HTTPS, JSON bodies, UTF-8. TLS 1.2 or higher (`BR-SEC-03`) |
| Versioning | Version in the path: `/v1`. Adding fields, endpoints or enum values is not a breaking change; clients must ignore unknown fields and tolerate new enum values. Removing or changing meaning needs `/v2`, with `/v1` kept for at least 6 months after announcement `[PROPOSED]`. Deprecated endpoints send deprecation and sunset headers |
| Contract workflow | OpenAPI file reviewed first; mock server serves it from day 2; `packages/api-client` is generated from it; CI fails on an unreviewed breaking change |
| Names | Plural nouns, lowercase, hyphen-free where possible; actions that are not CRUD are sub-resources with a verb (`/orders/{id}/shipment`, `/cards/{id}/freeze`) |
| Identifiers | Time-ordered UUIDs in paths; the checkout page uses the order `public_ref` and the link `slug` |
| Money | Integer minor units plus a currency code, always together. Never decimals or strings. Example fields: `amount_minor`, `currency` |
| Time | UTC, ISO 8601 with offset. Dates without time use the seller's local calendar date |
| Language | `Accept-Language` selects message language (`ar-TN`, `fr`, `en`). Errors carry message keys; clients translate |
| Tracing | Clients may send a trace parent header; the server always returns a trace identifier in every response and every error |
| Environment | Every response carries an environment header. `GET /v1/meta/environment` returns the environment name, the simulation flag and the clock mode, so clients show the banner (M-26) |
| Compression, caching | Compression on; private data never cached by shared caches; public link data cached for 60 seconds |

### 1.2 Authentication and roles

| Role | How it authenticates | Notes |
|---|---|---|
| `public` | None | Rate limited by network address; bot protection on order creation |
| `buyer_token` | Signed token scoped to one order, delivered in the checkout redirect and in buyer emails | Valid until the order closes plus 30 days `[PROPOSED]`; cannot read other orders |
| `seller` | Bearer access token (15 minutes) from OTP sign-in; refresh token rotates and is bound to a device (30 days) `[PROPOSED]` | Sees only own data (`BR-SEC-05`). Level checks come from KYC |
| `seller_step_up` | `seller` plus a fresh step-up proof (biometric-signed challenge, or OTP) valid for 5 minutes `[PROPOSED]` | Payouts, card secrets, consents, API keys, refunds |
| `api_key:<scope>` | API key in a header (S-05) | Scopes `links:read`, `links:write`, `orders:read`, `orders:write`, `webhooks:manage`. **API keys can never** request payouts, change payout accounts, issue refunds or touch cards |
| `staff:ops_agent` | Staff sign-in with multi-factor | Queues, decisions; every request audited |
| `staff:ops_reviewer` | As above | Appeals and four-eyes approvals; must differ from the first decider |
| `staff:compliance` | As above | KYC decisions, audit export, risk rules (read) |
| `staff:admin` | As above | Configuration, flags, sandbox controls, risk rules (write) |
| `partner_hmac`, `carrier_hmac`, `provider_hmac` | Signature and timestamp, replay window 5 minutes (`BR-SEC-09`) | Inbound webhooks only |
| `service` | Internal, not exposed | Workers and agent helpers |

Matrix details by resource are in [08-security-and-privacy.md](08-security-and-privacy.md).

### 1.3 Errors

Every error uses one JSON shape.

| Field | Meaning |
|---|---|
| `type` | Stable URI identifying the error class |
| `code` | Stable machine code (table below) |
| `status` | HTTP status |
| `message_key` | Key clients translate; a safe English `detail` is also included for developers |
| `errors` | For validation: list of field, code and message key |
| `trace_id` | For support |
| `retry_after_seconds` | When retrying makes sense |

| Code | HTTP | When |
|---|---|---|
| `validation_failed` | 400 | Malformed or invalid input |
| `idempotency_key_required` | 400 | State-changing request without a key (`BR-SEC-08`) |
| `unauthenticated` | 401 | Missing or expired credentials |
| `step_up_required` | 401 | Fresh biometric or OTP proof needed |
| `forbidden` | 403 | Role or ownership check failed |
| `kyc_level_required` | 403 | Action needs a higher level (for example top-up needs L2, `BR-WAL-07`) |
| `limit_exceeded` | 403 | Per-order or monthly limit (`BR-KYC-04`) |
| `risk_blocked` | 403 | Risk verdict is block |
| `wallet_frozen` | 403 | Withdrawals frozen (`BR-WAL-10`, `BR-CHB-03`) |
| `not_found` | 404 | Unknown or not owned (never reveals existence of other users' data) |
| `version_conflict` | 409 | Optimistic lock lost; reload and retry |
| `idempotency_in_progress` | 409 | Same key still running |
| `invalid_state_transition` | 409 | The order state machine rejects the action |
| `insufficient_balance` | 409 | Not enough `AVAILABLE` (`BR-WAL-04`) |
| `quote_expired` | 409 | Conversion quote older than 30 seconds (`BR-FX-04`) |
| `idempotency_key_reuse` | 422 | Same key, different request |
| `unsupported_goods` | 422 | Category prohibited (`BR-GDS-02`) |
| `unsupported_country` | 422 | Destination not France, Italy or Germany (`BR-ORD-12`) |
| `otp_invalid`, `otp_locked` | 422, 429 | Wrong code; attempts exhausted (`BR-SEC-01`) |
| `rate_limited` | 429 | Too many requests |
| `partner_unavailable` | 503 | Partner call failed or unknown outcome; safe to retry with the same key |
| `ai_unavailable` | 503 | Models down; use manual entry (`BR-AI-12`) |
| `simulation_only` | 403 | Operation not allowed in this environment |
| `internal_error` | 500 | Defect; trace identifier returned |

### 1.4 Pagination, filtering, sorting

| Topic | Convention |
|---|---|
| Method | Cursor based. Query: `limit` (default 25, maximum 100) and `cursor` |
| Response | List in `items`, plus `next_cursor` (absent at the end) |
| Order | Stable: newest first, ties broken by identifier. Other sorts only where listed in the contract |
| Filters | Named query parameters per endpoint (for example `state`, `from`, `to`, `currency`); unknown filters are rejected |
| Totals | No total counts on large lists; dashboards use dedicated endpoints |

### 1.5 Idempotency

| Rule | Detail |
|---|---|
| Header | `Idempotency-Key`, 8 to 64 characters, a UUID recommended. **Required on every POST, PUT, PATCH and DELETE** (`BR-SEC-08`) |
| Scope | Per caller (user, buyer order, API key or staff) and key. Same key by another caller is a different key |
| Retention | 48 hours `[PROPOSED]` (`BR-API-02`) |
| Replay | Same key and same request: the stored response is returned with a replay marker header; no effect repeats |
| Mismatch | Same key and a different request: `idempotency_key_reuse` |
| In progress | Same key while the first is running: `idempotency_in_progress` with a retry hint |
| Failures | Server errors (5xx) are not stored, so a retry can run. Validation and rule errors (4xx) are stored |
| Sensitive responses | Responses with secrets (card secret session, tokens) are marked do-not-store; a replay returns a fresh result of the same kind |
| Exceptions | Inbound webhooks (deduplicated by the sender's event identifier). Safe methods (GET) |
| Natural keys | Money operations also have natural uniqueness (one release per order) as a second line of defence |

### 1.6 Rate limits

Counters live in Redis. Responses carry limit, remaining and reset headers; `429` carries a retry hint.

| Caller | Limit `[PROPOSED]` (`BR-API-01`) |
|---|---|
| Public checkout, per network address | 60 requests per minute; order creation 10 per hour per address and per email |
| OTP request and verify | Limits in [08-security-and-privacy.md](08-security-and-privacy.md) (`BR-SEC-01`) |
| Seller, per user | 300 requests per minute; writes 60 per minute |
| API key, per key | 120 requests per minute |
| Staff, per user | 600 requests per minute |
| Assistant messages, per user | 20 per minute and the daily budget of [07-ai-architecture.md](07-ai-architecture.md) |
| File upload intents, per user | 30 per hour |
| Inbound webhooks | Not limited per request; validated before any work |

## 2. Endpoint catalog

Column meanings: **Auth** uses the roles of section 1.2. **Idem.** is `Safe` for reads and `Key` where an idempotency key is required. **Feature** is the MoSCoW ID. `{id}` is a UUID. All paths start with `/v1`.

### 2.1 `gateway` and meta

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/meta/environment` | public | Environment name, simulation flag, clock mode | Safe | M-26 |
| GET | `/meta/app-config` | public | Minimum app version, feature flags, supported languages, brand configuration version | Safe | M-29 |
| GET | `/meta/health` | public | Liveness and readiness | Safe | M-28 |
| GET | `/openapi.json` | public | The contract | Safe | M-30 |
| POST | `/developer/api-keys` | seller_step_up | Create API key with scopes | Key | S-05 |
| GET | `/developer/api-keys` | seller | List keys (no secrets) | Safe | S-05 |
| DELETE | `/developer/api-keys/{id}` | seller_step_up | Revoke key | Key | S-05 |
| POST | `/developer/webhook-endpoints` | seller | Register endpoint and event filter | Key | S-05 |
| GET | `/developer/webhook-endpoints` | seller | List endpoints | Safe | S-05 |
| PATCH | `/developer/webhook-endpoints/{id}` | seller | Change URL, filter, enable or disable | Key | S-05 |
| POST | `/developer/webhook-endpoints/{id}/rotate-secret` | seller_step_up | Rotate signing secret with overlap | Key | S-05 |
| POST | `/developer/webhook-endpoints/{id}/test` | seller | Send a test event | Key | S-05 |
| GET | `/developer/webhook-deliveries` | seller | Delivery attempts and status | Safe | S-05 |
| POST | `/developer/webhook-deliveries/{id}/redeliver` | seller | Retry a failed delivery | Key | S-05 |

### 2.2 `auth`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/auth/otp/request` | public | Send OTP to a phone number | Key (same key returns the same challenge, no second SMS) | M-01 |
| POST | `/auth/otp/verify` | public | Verify OTP, return tokens | Key | M-01 |
| POST | `/auth/token/refresh` | refresh token | Rotate refresh token | Key | M-01 |
| POST | `/auth/logout` | seller | Revoke current session | Key | M-01 |
| POST | `/auth/step-up/challenge` | seller | Create a challenge for biometric signature or OTP | Key | S-14 |
| POST | `/auth/step-up/verify` | seller | Verify the proof; returns a 5-minute step-up grant | Key | S-14 |
| GET | `/me` | seller | Profile, level, limits summary, settings | Safe | M-02 |
| PATCH | `/me` | seller | Update profile and settings (language, receive currency, notification preferences) | Key | M-02 |
| GET | `/me/devices` | seller | List bound devices | Safe | S-14 |
| POST | `/me/devices` | seller | Bind this device (public key) | Key | S-14 |
| DELETE | `/me/devices/{id}` | seller_step_up | Revoke a device | Key | S-14 |
| PUT | `/me/devices/{id}/push-token` | seller | Register or update push token | Key | M-20 |
| POST | `/me/privacy-requests` | seller | Request data export or erasure `[CONFIRM]` | Key | M-21 |
| GET | `/ops/me` | staff | Staff profile and role | Safe | M-22 |

### 2.3 `kyc`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/kyc/status` | seller | Level, missing items, review state | Safe | M-03 |
| GET | `/limits` | seller | Per-order and monthly limits and usage | Safe | M-04 |
| POST | `/kyc/documents/upload-intents` | seller | Get a signed upload target for a document kind | Key | M-03 |
| POST | `/kyc/documents` | seller | Register an uploaded document | Key | M-03 |
| POST | `/kyc/payout-accounts` | seller_step_up | Add a RIB | Key | M-03 |
| GET | `/kyc/payout-accounts` | seller | List accounts (masked) | Safe | M-16 |
| DELETE | `/kyc/payout-accounts/{id}` | seller_step_up | Remove an account | Key | M-16 |
| POST | `/kyc/submit` | seller | Submit for review | Key | M-03 |
| GET | `/ops/kyc/cases` | staff:compliance | Review queue | Safe | M-22 |
| GET | `/ops/kyc/cases/{id}` | staff:compliance | Case with documents list and AI pre-check | Safe | M-22, S-12 |
| GET | `/ops/kyc/documents/{id}/signed-url` | staff:compliance | 10-minute signed link; audited (`BR-SEC-04`) | Safe | M-22 |
| POST | `/ops/kyc/cases/{id}/decision` | staff:compliance | Approve, reject or request more | Key | M-22 |

### 2.4 `risk`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/ops/risk/cases` | staff:ops_agent | Risk case queue | Safe | S-03 |
| POST | `/ops/risk/cases/{id}/decision` | staff:ops_agent | Clear, hold or block | Key | S-03 |
| GET | `/ops/risk/rules` | staff:compliance | Rules and thresholds | Safe | S-03 |
| PUT | `/ops/risk/rules/{id}` | staff:admin | Change a rule (shadow or enforce) | Key | S-03 |
| GET | `/ops/sellers/{id}` | staff:ops_agent | Seller overview for ops (audited) | Safe | M-22 |
| POST | `/ops/sellers/{id}/review-status` | staff:ops_reviewer | Enter or leave seller review (`BR-DSP-05`) | Key | S-03 |

### 2.5 `links` and `fees`, `fx`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/links` | seller | Create a link (limits checked, `BR-KYC-04`) | Key | M-05 |
| GET | `/links` | seller | List own links | Safe | M-05 |
| GET | `/links/{id}` | seller | Link detail | Safe | M-05 |
| PATCH | `/links/{id}` | seller | Edit while no paid order exists | Key | M-05 |
| POST | `/links/{id}/disable` | seller | Disable a link | Key | M-05 |
| GET | `/links/{id}/share` | seller | Short URL, QR content, WhatsApp text, preview data | Safe | M-06 |
| GET | `/public/links/{slug}` | public | Checkout data: item, price, shipping, countries, seller level and completed orders (`BR-REP-01`) | Safe | M-07 |
| POST | `/fees/quote` | seller | Fee and seller net for an amount (`BR-FEE-01` to `BR-FEE-04`) | Key (no side effect; key still required for uniformity) | M-14 |
| GET | `/fx/rates` | seller | Indicative rate, source and time | Safe | M-15 |
| GET | `/public/fx/indicative` | public | Indicative EUR to TND rate for the checkout footnote, if shown | Safe | M-15 |

### 2.6 `orders` (checkout, seller and ops views)

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/public/links/{slug}/orders` | public | Create order from checkout form (buyer email, address, quantity, language, terms acceptance); returns buyer token | Key | M-07 |
| POST | `/public/orders/{id}/payment-session` | buyer_token | Start payment; returns the partner hosted page address; order to `AWAITING_PAYMENT` | Key | M-08 |
| GET | `/public/orders/{id}` | buyer_token | Buyer's order view and timeline | Safe | M-18 |
| POST | `/public/orders/{id}/confirm-delivery` | buyer_token | "It arrived" | Key | M-12 |
| POST | `/public/orders/{id}/cancel` | buyer_token | Buyer cancel when allowed (`BR-ORD-03`) | Key | M-12 |
| GET | `/orders` | seller or api_key:orders:read | List own orders | Safe | M-18, S-05 |
| GET | `/orders/{id}` | seller or api_key:orders:read | Order detail with delivery address (needed to ship) | Safe | M-18 |
| GET | `/orders/{id}/events` | seller | Immutable event timeline | Safe | M-24 |
| POST | `/orders/{id}/delivery-declaration` | seller | Seller declares proof of delivery; buyer gets the 5-day window (`BR-ORD-09`) | Key | M-12 |
| POST | `/orders/{id}/cancel` | seller | Seller cancels before shipping; full refund (`BR-ORD-21`) | Key | M-13 |
| POST | `/orders/{id}/refunds` | seller_step_up | Refund, full or partial, where the rules allow | Key | M-17 |
| GET | `/ops/orders` | staff:ops_agent | Order queue with filters (stuck, review, held long) | Safe | M-22 |
| GET | `/ops/orders/{id}` | staff:ops_agent | Order with ledger postings and events | Safe | M-22 |
| POST | `/ops/orders/{id}/manual-review-decision` | staff:ops_reviewer | After `BR-ORD-05` or `BR-ORD-07`: attach evidence and release, refund or extend | Key | M-22, M-13 |
| POST | `/ops/orders/{id}/refunds` | staff:ops_reviewer | Refund from a dispute decision or an ops decision; four-eyes for amounts above a threshold `[PROPOSED]` | Key | M-17 |

### 2.7 `shipping`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/carriers` | seller | Supported carriers | Safe | M-11 |
| POST | `/orders/{id}/shipment/upload-intents` | seller | Signed upload targets for parcel and receipt photos | Key | M-11 |
| POST | `/orders/{id}/shipment` | seller | Submit carrier, tracking number, two photo references; order to `SHIPPED` (`BR-ORD-11`) | Key | M-11 |
| GET | `/orders/{id}/shipment` | seller or buyer_token | Shipment and tracking status | Safe | M-11 |

### 2.8 `payments`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/payouts` | seller_step_up | Request payout of `AVAILABLE` to a verified payout account (minimum in `BR-WAL-06`) | Key | M-16, S-08 |
| GET | `/payouts` | seller | List payouts | Safe | M-16 |
| GET | `/payouts/{id}` | seller | Payout status | Safe | M-16 |
| GET | `/chargebacks` | seller | Seller's chargebacks | Safe | S-16 |
| GET | `/chargebacks/{id}` | seller | Detail and receivable status | Safe | S-16 |
| GET | `/ops/chargebacks` | staff:ops_agent | Chargeback queue | Safe | S-16 |
| POST | `/ops/chargebacks/{id}/evidence-package` | staff:ops_agent | Build and send the buyer confirmation log to the partner (`BR-CHB-01`) | Key | S-16 |
| POST | `/ops/chargebacks/{id}/resolution` | staff:ops_reviewer | Record won or lost; post receivable (`BR-CHB-03`) | Key | S-16 |

### 2.9 `ledger` and reconciliation (ops)

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/ops/ledger/accounts/{id}` | staff:ops_agent | Balance and lines (audited) | Safe | M-27 |
| GET | `/ops/ledger/postings` | staff:ops_agent | Postings by order or operation | Safe | M-27 |
| GET | `/ops/reconciliation/runs` | staff:ops_agent | Run list | Safe | M-23 |
| GET | `/ops/reconciliation/runs/{id}` | staff:ops_agent | Items of a run | Safe | M-23 |
| POST | `/ops/reconciliation/runs` | staff:admin | Trigger a run now | Key | M-23 |
| POST | `/ops/reconciliation/items/{id}/resolution` | staff:ops_reviewer | Explain or adjust; adjustment needs a second staff member | Key | M-23 |

### 2.10 `wallet`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/wallet` | seller | Balances per currency: `HELD`, `AVAILABLE`, `PENDING_OUT` | Safe | S-08 |
| GET | `/wallet/transactions` | seller | History from ledger lines | Safe | S-08 |
| POST | `/wallet/topups` | seller_step_up | Get bank transfer instructions; L2 or higher (`BR-WAL-07`) | Key | S-08 |
| GET | `/wallet/topups/{id}` | seller | Top-up status | Safe | S-08 |
| POST | `/wallet/fx-quotes` | seller | Quote EUR to TND or back; valid 30 seconds (`BR-FX-04`) | Key | S-08 |
| POST | `/wallet/conversions` | seller_step_up | Execute a conversion with a quote identifier | Key | S-08 |
| PUT | `/wallet/auto-payout` | seller_step_up | Enable, threshold (`BR-WAL-09`) | Key | S-08 |
| POST | `/ops/wallets/{id}/freeze` | staff:ops_reviewer | Freeze with reason | Key | S-08 |
| POST | `/ops/wallets/{id}/unfreeze` | staff:ops_reviewer | Unfreeze | Key | S-08 |

### 2.11 `cards`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/cards` | seller_step_up | Request a virtual card (L2 or higher, `BR-CRD-01`) | Key | C-01 |
| GET | `/cards` | seller | Cards (masked) | Safe | C-01 |
| GET | `/cards/{id}` | seller | Card and limits | Safe | C-01 |
| POST | `/cards/{id}/freeze` | seller | Freeze (instant, `BR-CRD-04`) | Key | C-01 |
| POST | `/cards/{id}/unfreeze` | seller | Unfreeze | Key | C-01 |
| POST | `/cards/{id}/terminate` | seller_step_up | Terminate | Key | C-01 |
| POST | `/cards/{id}/replace` | seller_step_up | Lost or stolen: freeze and issue new (`BR-CRD-09`) | Key | C-01 |
| PUT | `/cards/{id}/limits` | seller | Lower limits (`BR-CRD-03`) | Key | C-01 |
| POST | `/cards/{id}/secret-session` | seller_step_up | Open the partner's secure widget session; no card data passes through Wassla (`BR-CRD-05`) | Key (do-not-store) | C-01 |
| GET | `/cards/{id}/transactions` | seller | Card activity | Safe | C-01 |
| POST | `/cards/3ds/{challenge_id}/decision` | seller_step_up | Approve or deny an online purchase in the app (`BR-CRD-06`) | Key | C-01 |
| POST | `/cards/{id}/wallet-provisioning` | seller_step_up | Start Apple Pay or Google Pay provisioning | Key | C-13 |

### 2.12 `reporting`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/dashboard` | seller | Held, released, in transit, order counts | Safe | M-19 |
| GET | `/transactions` | seller | History with filters | Safe | M-18 |
| GET | `/transactions/{id}` | seller | Detail | Safe | M-18 |
| GET | `/orders/{id}/receipt` | seller or buyer_token | Receipt (PDF) | Safe | M-18 |
| POST | `/orders/{id}/invoice` | seller | Generate invoice containing the payment link (PDF) | Key | S-01 |
| GET | `/invoices/{id}` | seller | Invoice document | Safe | S-01 |
| POST | `/exports` | seller | Request a data export | Key | C-03 |
| GET | `/exports/{id}` | seller | Export status and signed link | Safe | C-03 |
| POST | `/statements/monthly` | seller | Generate a monthly statement | Key | C-03 |

### 2.13 `notifications`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/notifications` | seller | In-app list | Safe | M-20 |
| POST | `/notifications/{id}/read` | seller | Mark read | Key | M-20 |
| GET | `/me/notification-preferences` | seller | Channels and quiet hours | Safe | M-20 |
| PUT | `/me/notification-preferences` | seller | Update | Key | M-20 |

### 2.14 `disputes`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/public/orders/{id}/disputes` | buyer_token | "I have a problem": open a dispute; release frozen (`BR-DSP-01`) | Key | M-25 |
| GET | `/public/orders/{id}/dispute` | buyer_token | Dispute status | Safe | M-25 |
| POST | `/public/disputes/{id}/evidence` | buyer_token | Buyer adds evidence | Key | S-04 |
| POST | `/public/disputes/{id}/appeal` | buyer_token | Buyer appeal within 48 hours (`BR-DSP-04`) | Key | S-04 |
| GET | `/disputes` | seller | Own disputes | Safe | M-25 |
| GET | `/disputes/{id}` | seller | Detail, evidence visible to seller | Safe | S-04 |
| POST | `/disputes/{id}/response` | seller | Seller response within 72 hours (`BR-DSP-02`) | Key | S-04 |
| POST | `/disputes/{id}/evidence` | seller | Add evidence | Key | S-04 |
| POST | `/disputes/{id}/appeal` | seller | Seller appeal | Key | S-04 |
| GET | `/ops/disputes` | staff:ops_agent | Queue with deadlines | Safe | M-22 |
| GET | `/ops/disputes/{id}` | staff:ops_agent | Full case, evidence, AI summary if present | Safe | M-22, S-11 |
| POST | `/ops/disputes/{id}/assign` | staff:ops_agent | Assign | Key | M-22 |
| POST | `/ops/disputes/{id}/decision` | staff:ops_agent | Decide using the decision table | Key | S-04 |
| POST | `/ops/disputes/{id}/appeal-decision` | staff:ops_reviewer | Decide an appeal; must differ from first decider | Key | S-04 |

### 2.15 `books` and `inventory`

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/books/entries` | seller | Create an income or expense entry | Key | S-02 |
| GET | `/books/entries` | seller | List with filters | Safe | S-02 |
| GET | `/books/entries/{id}` | seller | Detail with versions | Safe | S-02 |
| PATCH | `/books/entries/{id}` | seller | Edit (creates a new version); not for grade 3 | Key | S-02 |
| POST | `/books/entries/{id}/void` | seller | Void; not for grade 3 | Key | S-02 |
| POST | `/books/entries/{id}/evidence` | seller | Attach document or photo (grade 2) | Key | S-02 |
| POST | `/books/sync` | seller | Batch upload of offline queued entries; each item has its own client entry identifier | Key (per batch and per item) | S-15 |
| GET | `/books/summary` | seller | Income, expenses, margin by period | Safe | S-02 |
| GET | `/books/categories` | seller | The fixed category list | Safe | S-02 |
| POST | `/counterparties` | seller | Create customer or supplier | Key | S-07 |
| GET | `/counterparties` | seller | List with balances | Safe | S-07 |
| PATCH | `/counterparties/{id}` | seller | Edit | Key | S-07 |
| GET | `/counterparties/{id}/ledger` | seller | Customer ledger | Safe | S-07 |
| POST | `/inventory/items` | seller | Create item | Key | S-07 |
| GET | `/inventory/items` | seller | List with stock and low-stock flag | Safe | S-07 |
| PATCH | `/inventory/items/{id}` | seller | Edit | Key | S-07 |
| POST | `/inventory/items/{id}/movements` | seller | Stock movement | Key | S-07 |

### 2.16 `passport`, `scores`, consent

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/passport` | seller | Generate a Passport (needs `BR-PAS-01` data) | Key | S-13 |
| GET | `/passport/latest` | seller | Latest Passport metadata | Safe | S-13 |
| GET | `/passport/{id}/pdf` | seller | Signed link to the PDF | Safe | S-13 |
| GET | `/public/passports/verify/{code}` | public | Confirms the document is unchanged; shows no personal data beyond the issue date | Safe | S-13 |
| POST | `/consents` | seller_step_up | Grant consent for a partner and an exact field list, with OTP (`BR-CON-01`) | Key | C-06 |
| GET | `/consents` | seller | List consents | Safe | C-06 |
| POST | `/consents/{id}/withdraw` | seller | Withdraw at any time | Key | C-06 |
| POST | `/partner-shares` | seller_step_up | Create a share link under an active consent | Key | C-06 |
| GET | `/shared/{token}` | public (token) | Lender's read-only view; every view logged (`BR-CON-02`) | Safe | C-06 |
| GET | `/scores/health` | seller | Business Health Score or "not enough data" | Safe | C-07 |
| GET | `/scores/readiness` | seller | Financing Readiness Score and plan | Safe | C-08 |
| GET | `/scores/{type}/history` | seller | Score history | Safe | C-07, C-08 |
| GET | `/academy/lessons` | seller | Lessons chosen by weakest indicator | Safe | C-09 |
| GET | `/growth/summary` | seller | Comparison and goals (peer group of at least 10, `BR-SCR-08`) | Safe | C-10 |
| GET | `/financing/simulator` | seller | Monthly-payment simulation, labelled "not an offer" | Safe | C-14 |

### 2.17 `agents` and speech

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| POST | `/voice/upload-intents` | seller | Signed upload target for a short recording | Key | S-06 |
| POST | `/voice/transcriptions` | seller | Start transcription of an uploaded recording | Key | S-06 |
| GET | `/voice/transcriptions/{id}` | seller | Transcript and parse result | Safe | S-06 |
| POST | `/assistant/conversations` | seller | Start a conversation | Key | S-09 |
| POST | `/assistant/conversations/{id}/messages` | seller | Send text or a transcript reference; returns answer, question or proposal | Key | S-09 |
| GET | `/assistant/conversations/{id}/messages` | seller | History | Safe | S-09 |
| GET | `/assistant/proposals/{id}` | seller | Proposal with structured parameters, rendered by the app | Safe | S-09 |
| POST | `/assistant/proposals/{id}/confirm` | seller (step-up where a rule requires) | Confirm on screen; the only way a proposal executes (`BR-AI-03`) | Key | S-09 |
| POST | `/assistant/proposals/{id}/reject` | seller | Reject | Key | S-09 |
| GET | `/collections/batches` | seller | Reminder batches pending approval | Safe | S-10 |
| PUT | `/collections/template` | seller | Set reminder template | Key | S-10 |
| POST | `/collections/batches/{id}/approve` | seller | Approve a batch (`BR-AI-09`) | Key | S-10 |
| GET | `/ops/agent-runs/{id}` | staff:ops_agent | Run detail for support and audit | Safe | S-11, S-12 |
| GET | `/ops/audit-log` | staff:compliance | Query the audit log | Safe | M-21 |
| POST | `/ops/audit-log/exports` | staff:compliance | Export | Key | M-21 |

### 2.18 Sandbox controls (`local`, `sandbox`, `staging` only)

| Method | Path | Auth | Purpose | Idem. | Feature |
|---|---|---|---|---|---|
| GET | `/sandbox/clock` | staff:admin | Mode, factor, domain time | Safe | M-23 |
| POST | `/sandbox/clock/advance` | staff:admin | Advance domain time by an amount | Key | M-23 |
| PUT | `/sandbox/clock/mode` | staff:admin | Real, accelerated (1 minute = 1 day, `BR-DEM-02`), or manual | Key | M-23 |
| POST | `/sandbox/scenarios` | staff:admin | Set the next outcome for a bank operation | Key | M-23 |
| POST | `/sandbox/chargebacks` | staff:admin | Simulate a chargeback on an order | Key | S-16 |
| POST | `/sandbox/reset-demo-data` | staff:admin | Reset synthetic demo data | Key | M-26 |

In `production` these paths do not exist (`simulation_only`).

## 3. Outbound webhooks (S-05)

Sellers register endpoints and an event filter. Webhooks carry **no buyer personal data**; the seller's system fetches order detail with its API key.

### 3.1 Delivery

| Item | Rule |
|---|---|
| Method | POST with JSON envelope |
| Headers | Event identifier, timestamp, signature |
| Signature | HMAC-SHA256 over the timestamp and the body with the endpoint's secret (`BR-SEC-09`); receivers reject messages older than 5 minutes |
| Success | Any 2xx within 10 seconds |
| Retry schedule `[PROPOSED]` (`BR-API-03`) | Immediately, then after 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours, 12 hours, 24 hours (8 attempts) |
| Disabling | Endpoint disabled after 50 consecutive failures or 3 days without success; the seller is notified |
| Ordering | Not guaranteed. Each event carries the order's version; receivers keep the highest |
| Duplicates | Possible; receivers dedupe by event identifier |
| Secret rotation | New secret active immediately; old secret also accepted for 24 hours |

Envelope fields: `id`, `type`, `created_at`, `api_version`, `environment`, `data`.

### 3.2 Event types and payloads

| Type | Trigger | `data` fields |
|---|---|---|
| `order.paid` | Order enters `PAID_HELD` | order_id, public_ref, link_id, total_minor, currency, destination_country, paid_at, version |
| `order.shipped` | Shipping proof accepted | order_id, public_ref, carrier_code, tracking_number, shipped_at, version |
| `order.delivered` | Delivery signalled (`DELIVERED_PENDING`) | order_id, public_ref, source (`CARRIER`, `BUYER`, `SELLER`), confirm_deadline, version |
| `order.confirmed` | Buyer or timer confirms | order_id, public_ref, confirmed_at, source (`BUYER`, `TIMER`), version |
| `order.released` | Funds released to the seller | order_id, public_ref, total_minor, fee_minor, net_minor, currency, settlement_currency, released_at, version |
| `order.refunded` | Full or partial refund settled | order_id, public_ref, refunded_minor, currency, partial (true or false), reason_code, version |
| `order.cancelled` | Order cancelled | order_id, public_ref, cancelled_by, reason_code, version |
| `order.disputed` | Dispute opened | order_id, public_ref, dispute_id, reason, response_due_at, version |
| `dispute.decided` | Decision recorded | dispute_id, order_id, outcome, refund_amount_minor, appeal_window_ends_at |
| `payout.settled` | Payout reached the bank | payout_id, amount_minor, currency, settled_at |
| `payout.failed` | Payout failed and funds returned | payout_id, amount_minor, currency, reason_code |

Payload fields are integers, codes and identifiers. Names, emails and addresses never appear.

## 4. Internal domain events

Events are published through the outbox. The envelope is: `event_id`, `type`, `schema_version`, `aggregate_type`, `aggregate_id`, `aggregate_version`, `occurred_at` (domain time), `trace_id`, `payload`. Payloads hold identifiers and amounts only. Consumers store processed event identifiers and ignore repeats.

| Producer | Event | Trigger | Key payload fields | Main consumers |
|---|---|---|---|---|
| auth | `user.registered` | First successful OTP | user_id | risk, notifications |
| auth | `device.bound`, `device.revoked` | Device change | user_id, device_id | risk, notifications |
| kyc | `kyc.submitted` | Seller submits | seller_id, case_id | agents (pre-check), notifications |
| kyc | `kyc.decided` | Ops decision | seller_id, decision, level | notifications, scores, risk |
| kyc | `kyc.level.changed` | Level change | seller_id, old_level, new_level | wallet, cards, notifications |
| risk | `risk.case.opened` | Rule hit | case_id, subject, verdict | notifications (ops) |
| risk | `risk.seller.review.started` | `BR-DSP-05` | seller_id | notifications, links |
| risk | `risk.buyer.blocked` | `BR-DSP-06` | buyer_hash | orders (checkout) |
| links | `link.created`, `link.updated`, `link.disabled` | Seller action | link_id, seller_id, status | reporting |
| links | `link.expired` | 7 days (`BR-ORD-01`) | link_id | orders, notifications |
| orders | `order.created` | Checkout submitted | order_id, link_id, total_minor, currency | links, risk, reporting |
| orders | `order.payment.started` | Payment session | order_id, operation_id | reporting |
| orders | `order.payment.abandoned` | 30 minutes (`BR-ORD-02`) | order_id | reporting |
| orders | `order.paid` | `PAID_HELD` | order_id, seller_id, total_minor, currency | shipping, notifications, inventory, risk, reporting, gateway |
| orders | `order.shipped` | `SHIPPED` | order_id, carrier_code | notifications, reporting, gateway |
| orders | `order.delivery.signalled` | `DELIVERED_PENDING` | order_id, source, confirm_deadline | notifications, disputes, reporting, gateway |
| orders | `order.confirmed` | `CONFIRMED` | order_id, source | notifications, gateway |
| orders | `order.released` | `RELEASED` | order_id, seller_id, total_minor, fee_minor, net_minor, currency, settlement_currency | books, kyc, notifications, reporting, disputes, gateway |
| orders | `order.cancelled`, `order.expired` | Cancel or expiry | order_id, reason_code | links, inventory, shipping, notifications, gateway |
| orders | `order.refunded` | Refund settled | order_id, refunded_minor, partial | books, links, inventory, notifications, disputes, gateway |
| orders | `order.disputed` | Dispute freeze applied | order_id, dispute_id | notifications, reporting, gateway |
| orders | `order.manual.review.required` | `BR-ORD-05`, `BR-ORD-07` | order_id, reason | notifications (ops), risk |
| orders | `order.reminder.due` | Reminder timers | order_id, kind | notifications |
| payments | `payment.captured`, `payment.failed` | Verified partner event | operation_id, order_id, amount_minor | orders |
| payments | `release.settled`, `release.failed` | Partner outcome | operation_id, order_id | orders |
| payments | `refund.settled`, `refund.failed` | Partner outcome | operation_id, order_id, amount_minor | orders |
| payments | `payout.settled`, `payout.failed` | Partner outcome | payout_id, seller_id, amount_minor | wallet, notifications, reporting, gateway |
| payments | `chargeback.opened`, `chargeback.closed` | Partner event | chargeback_id, order_id, amount_minor | risk, books, wallet, notifications |
| ledger | `ledger.posted` | Any posting | posting_id, kind | reporting (optional) |
| ledger | `reconciliation.completed`, `reconciliation.mismatch` | Daily run | run_id, item_count | wallet (freeze), notifications (on-call) |
| wallet | `wallet.topup.settled` | Transfer received | wallet_id, amount_minor | notifications, reporting |
| wallet | `wallet.conversion.completed` | Conversion done | wallet_id, quote_id, amounts | reporting |
| wallet | `wallet.frozen`, `wallet.unfrozen` | Freeze change | wallet_id, reason | cards, notifications |
| cards | `card.issued`, `card.state.changed` | Card change | card_id, state | notifications, reporting |
| cards | `card.authorization.decided` | Decision | card_id, authorization_id, decision | reporting |
| cards | `card.spend.settled` | Settlement | card_id, amount_minor, currency, category | books, reporting |
| shipping | `shipment.proof.submitted` | Proof stored | order_id, shipment_id | reporting |
| shipping | `shipment.tracking.updated` | Carrier update | shipment_id, status | disputes, reporting |
| shipping | `shipment.delivered` | Carrier says delivered | order_id, delivered_at | orders |
| disputes | `dispute.opened` | Buyer opens | dispute_id, order_id, reason | orders, risk, agents, notifications, reporting |
| disputes | `dispute.seller.responded` | Seller responds | dispute_id | agents, notifications |
| disputes | `dispute.decided` | Decision | dispute_id, outcome, refund_amount_minor | orders, kyc, risk, scores, notifications |
| disputes | `dispute.appealed`, `dispute.closed` | Appeal or close | dispute_id | notifications, reporting |
| notifications | `notification.sent`, `notification.failed` | Delivery result | notification_id, channel | reporting (support view) |
| books | `books.entry.created`, `books.entry.voided` | Entry change | entry_id, seller_id, type, grade, source | inventory, scores |
| inventory | `inventory.stock.low` | Below reorder level | item_id, seller_id | notifications |
| passport | `passport.generated` | New Passport | passport_id, seller_id | scores, notifications |
| passport | `consent.granted`, `consent.withdrawn`, `partner.share.created` | Consent changes | consent_id, partner_id | notifications |
| scores | `score.computed` | New score run | seller_id, type, level | notifications |
| agents | `agent.proposal.created`, `agent.proposal.confirmed`, `agent.proposal.rejected` | Gate events | proposal_id, tool, user_id | notifications (in-app card), audit |
| agents | `agent.recommendation.created` | Helper finished | recommendation_id, subject_type, subject_id | disputes, kyc |
| gateway | `webhook.endpoint.disabled` | Repeated failures | endpoint_id, seller_id | notifications |

## 5. Outbox flow

```mermaid
sequenceDiagram
  autonumber
  participant C as Command handler
  participant DB as PostgreSQL
  participant R as Outbox relay (worker)
  participant Q as Queues (BullMQ)
  participant M as Consumer module
  participant D as Webhook dispatcher
  participant S as Seller endpoint

  C->>DB: One transaction: state change, order event, posting, outbox rows
  DB-->>C: Commit
  C->>R: Nudge (optional, speeds up delivery)
  R->>DB: Claim a batch of pending rows (locked, skip locked)
  R->>Q: Publish each event to its queue
  R->>DB: Mark published
  Q->>M: Deliver event
  M->>DB: One transaction: check processed list, apply change, add own outbox rows
  Q->>D: Deliver event to webhook queue
  D->>S: Signed POST
  S-->>D: 2xx or failure
  D->>DB: Record delivery attempt and next retry
```

| Failure | Result | Recovery |
|---|---|---|
| Crash after commit, before publish | Rows remain pending | Next relay poll publishes them |
| Crash after publish, before marking published | Event published twice | Consumers drop the second by event identifier |
| Consumer fails | Queue retries with backoff | After the maximum attempts, dead-letter and alert |
| Redis lost | Queued jobs lost | Relay republishes rows not yet marked consumed; timers rebuilt from `order_timers`; the database is the source of truth |
| Poison event | Repeated failure | Dead-letter; the money queues never auto-delete |
| Relay lag grows | Delayed notifications and projections | Alert at the thresholds in [09-infrastructure-and-observability.md](09-infrastructure-and-observability.md) |

Ordering: events of one aggregate are published in version order by claiming rows ordered by sequence; consumers also compare the aggregate version and ignore stale events.

## 6. Inbound webhooks

All inbound endpoints verify first, store the raw event in the inbox, answer `2xx` quickly, and process in a worker.

| Source | Path | Verification | Notes |
|---|---|---|---|
| Partner bank | `/partner/webhooks` | Signature and timestamp within 5 minutes; partner event identifier deduplicated; network allow-list if the partner offers one `[CONFIRM]` | Normalised by the adapter; partner names never leave it |
| Partner bank, card authorization | `/partner/card-authorizations` | Same, plus a response deadline set by the partner `[CONFIRM]` | Synchronous decision; see [06](06-partner-bank-integration.md) |
| Carrier tracking | `/carrier/webhooks` | Signature | Updates `shipping`; text is data, not instructions (`BR-AI-05`) |
| SMS, WhatsApp, email providers | `/provider/webhooks/{provider}` | Signature | Delivery receipts for `notifications` |

Normalised partner event types (the adapter maps each partner's own names to these; see [06-partner-bank-integration.md](06-partner-bank-integration.md)):

| Type | Meaning | Effect |
|---|---|---|
| `charge.succeeded`, `charge.failed`, `charge.expired` | Buyer payment outcome | `payment.captured` or `payment.failed` |
| `release.succeeded`, `release.failed` | Release outcome | `release.settled` or `release.failed` |
| `refund.succeeded`, `refund.failed` | Refund outcome | `refund.settled` or `refund.failed` |
| `payout.succeeded`, `payout.failed`, `payout.returned` | Payout outcome, including return by the receiving bank | `payout.settled` or `payout.failed` |
| `topup.received` | Incoming bank transfer matched to a wallet | `wallet.topup.settled` |
| `chargeback.opened`, `chargeback.updated`, `chargeback.closed` | Card dispute | `chargeback.opened` or `chargeback.closed` |
| `card.authorization.requested` | Real-time request to approve a card spend | Decision returned in the response |
| `card.transaction.settled`, `card.state.changed` | Card outcome | `card.spend.settled`, `card.state.changed` |
| `statement.available` | New statement ready | Triggers the reconciliation run |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-API-01 | Rate limits | Public 60 per minute per address; seller 300 per minute; API key 120 per minute; staff 600 per minute; order creation 10 per hour per address and per email | `BR-SEC-01` mentions a limit but sets none for the API |
| BR-API-02 | Idempotency key retention | 48 hours; keys 8 to 64 characters | `ADR-008` defers the period |
| BR-API-03 | Outbound webhook retry schedule | 8 attempts: immediately, 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours, 12 hours, 24 hours; disable after 50 consecutive failures or 3 days | Reliability for S-05 |
| BR-API-04 | Webhooks carry no buyer personal data | Identifiers, codes and amounts only | `BR-CON-03` minimisation |
| BR-API-05 | API keys cannot move money | No payouts, refunds, payout-account changes or card actions with an API key | Limits blast radius of a leaked key |
| BR-API-06 | API version overlap | `/v1` kept at least 6 months after a `/v2` announcement | Client stability |
| BR-SEC-20 | Access token 15 minutes; refresh token 30 days, rotating and device-bound; buyer token valid until the order closes plus 30 days; step-up grant 5 minutes | As stated | Catalog has OTP rules (`BR-SEC-01`) but no session rules |

## Open questions

1. Should the buyer token live in the URL (simple, works from email) or be exchanged for a short-lived cookie? The URL form can leak through forwarding; the cookie form complicates the "no account" flow.
2. Does the partner require a network allow-list for webhooks, and can it sign card authorization requests `[CONFIRM]`?
3. Should `POST /fees/quote` and similar calculation endpoints really require an idempotency key? The rule (`BR-SEC-08`) says state-changing requests; a quote changes nothing. This file asks for the header only for uniformity.
4. Should sellers see the buyer's email, or only the delivery address and a first name? Less data helps `BR-CON-03` but may hinder support.
5. Is a four-eyes threshold for ops refunds wanted, and at what amount?
