# @wassla/money-api

The runnable **P1 Money** service for the 24-hour build. It covers Khalil's
demo-critical tickets end to end: order state machine, escrow, double-entry
ledger, idempotency, outbox, timers and payouts.

## Run it

From the repository root:

```bash
npm install
npm run build
npm test          # 180 tests across the domain and the service
npm start         # http://localhost:4000
```

Environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4000` | HTTP port |
| `DATABASE_PATH` | `wassla-money.db` | SQLite file (use `:memory:` for throwaway) |
| `ENVIRONMENT` | `local` | Returned by `GET /v1/config` and the banner headers |
| `CLOCK_MODE` | `ACCELERATED` | `ACCELERATED`: 1 real minute = 1 simulated day |
| `CARD_LIMIT_L2_TXN_MINOR` / `CARD_LIMIT_L2_MONTH_MINOR` | `30000` / `100000` | P1-052 L2 card limits |
| `CARD_LIMIT_L3_TXN_MINOR` / `CARD_LIMIT_L3_MONTH_MINOR` | `100000` / `500000` | P1-052 L3 card limits |
| `CARD_BLOCKED_CATEGORIES` | `GAMBLING,CRYPTO,ADULT` | Comma-separated blocked merchant categories |

Delete `wassla-money.db` to reset the demo (the ledger is append-only by design).

## Demo path (the €80 order)

1. `GET /v1/orders` returns the seeded Hamdi order (`€70 + €10 shipping`, `CREATED`).
2. `POST /v1/orders/{id}/pay` with `Idempotency-Key: pay-1` returns a sandbox
   `chargeRef`, `redirectUrl` and `signature`.
3. `POST /v1/orders/{id}/capture` with `{chargeRef, signature, amountMinor: 8000,
   currency: "EUR"}` moves the order to `PAID_HELD` and posts **P-01**.
4. `POST /v1/orders/{id}/ship` with carrier, tracking and two photo ids → `SHIPPED`.
5. `POST /v1/orders/{id}/deliver` `{ "source": "CARRIER" }` → `DELIVERED_PENDING`.
6. `POST /v1/orders/{id}/confirm` → `CONFIRMED` and immediately `RELEASED`;
   posts **P-02** (€76.80 AVAILABLE, €3.20 fee).
7. `GET /v1/sellers/seller-hamdi/wallet` shows `available: 7680`.
8. `POST /v1/sellers/seller-hamdi/payouts` `{ "amountMinor": 5000 }` → **P-06a**;
   `POST /v1/payouts/{id}/settle` → **P-06b**.

`POST /v1/sandbox/advance` `{ "minutes": 7 }` advances seven simulated days and
fires every due timer (link expiry, auto-cancel, auto-confirm, max hold).

## API

Every state-changing request except the partner capture webhook requires an
`Idempotency-Key` header (max 64 chars). A replay returns the first response
with `meta.replayed = true`; a different body on the same key returns 409.

| Method | Path | Ticket |
|---|---|---|
| GET | `/health` | — |
| GET | `/v1/config` | P1-019 simulation flag |
| GET | `/v1/orders` · `/v1/orders/:id` · `/v1/orders/:id/events` | P1-017 |
| POST | `/v1/orders` | P1-009 |
| POST | `/v1/orders/:id/pay` | P1-010 |
| GET/POST | `/sandbox/pay/:chargeRef` · `/complete` | P1-011 |
| POST | `/v1/orders/:id/capture` | P1-012 |
| POST | `/v1/orders/:id/ship` | P1-014 |
| POST | `/v1/orders/:id/deliver` | P1-015 |
| POST | `/v1/orders/:id/confirm` · `/release` | P1-016 |
| POST | `/v1/orders/:id/refund` | P1-026 |
| POST | `/v1/orders/:id/cancel` | P1-022 |
| POST | `/v1/orders/:id/dispute` | P1-025 freeze |
| POST | `/v1/orders/:id/dispute/decide` | P1-027 (release / full / partial) |
| GET | `/v1/orders/:id/dispute` · `/v1/disputes` | P1-025 |
| POST | `/v1/orders/:id/chargeback` | P1-046 |
| POST | `/v1/chargebacks/:id/resolve` | P1-046 / P1-047 |
| GET | `/v1/chargebacks` | P1-046 |
| GET | `/v1/sellers/:id/wallet` | P1-038 (read side) |
| GET | `/v1/sellers/:id/wallet/history` | P1-045 |
| GET | `/v1/sellers/:id/wallet/statements/:month` | P1-045 |
| GET | `/v1/sellers/:id/ledger` | P1-032 (`limit`, `cursor`) |
| GET | `/v1/sellers/:id/balances` | P1-032 |
| GET | `/v1/sellers/:id/settings` · POST | P1-041 / P1-043 |
| POST | `/v1/sellers/:id/topups` | P1-040 |
| POST | `/v1/sellers/:id/fx/quotes` · `/fx/quotes/:quoteId/execute` | P1-042 |
| POST | `/v1/sellers/:id/auto-payout/run` | P1-043 |
| POST | `/v1/sellers/:id/step-up` · `/v1/step-up/:id/verify` | P1-039 |
| POST | `/v1/sandbox/sellers/:id/level` | P1-041 demo control |
| POST | `/v1/sandbox/clock` · `/v1/sandbox/state` | P1-036 |
| POST | `/v1/sandbox/partner-outcomes` | P1-036 |
| POST | `/v1/ledger/reconciliation` · GET | P1-044 |
| POST | `/v1/sandbox/reconciliation/mismatch` | P1-044 |
| POST | `/v1/ops/orders/:id/clear-risk` | P1-031 |
| GET | `/v1/sellers/:id/cards` · POST | C-01 |
| POST | `/v1/cards/:id/freeze` · `/unfreeze` · `/terminate` · `/replace` | P1-051 |
| POST | `/v1/cards/:id/limits` | P1-052 |
| POST | `/v1/cards/:id/authorize` · `/cards/authorizations/:id/settle` · `/expire` · `/refund` | P1-053 / P1-055 |
| POST | `/v1/cards/:id/secret-session` | P1-054 |
| POST | `/v1/sellers/:id/passports` · GET | S-13 |
| GET | `/v1/passports/:id` · `/document` · `/verify/:code` | S-13 |
| POST | `/v1/passports/:id/withdraw` | S-13 |
| POST | `/v1/sandbox/sellers/:id/passports` | S-13 demo control |
| GET | `/v1/sellers/:id/linked-accounts` · POST | S-21 |
| POST | `/v1/linked-accounts/:id/verify` · `/reject` | S-21 |
| GET | `/v1/sellers/:id/qr-payments` · POST | C-04 |
| POST | `/v1/qr-payments/:id/pay` · `/cancel` | C-04 |
| POST | `/v1/cards/:id/tokenize` | C-13 (fails closed) |
| GET | `/v1/sellers/:id/payouts` | P1-028 / P1-039 |
| GET | `/v1/ledger/integrity` · `/v1/ledger/coverage` | LI-01…LI-04 |
| GET | `/v1/metrics` | P1-059 |
| GET | `/v1/ops/orders` | P1-024 |
| POST | `/v1/sellers/:id/payouts` · `/v1/payouts/:id/settle` · `/fail` | P1-028 |
| POST | `/v1/sandbox/advance` · `/v1/sandbox/timers/run` · `/v1/sandbox/fee-sweep` · `/v1/sandbox/dormant-scan` | P1-004, P1-013, P1-036, P1-044, P1-049 |
| POST | `/v1/sandbox/reserves/release` | P1-047 |

Responses use integer minor units and a currency code; no formatted money
string crosses the API. Errors are `{ "error": { "code", "message" } }` with a
stable machine code from `packages/domain`.

## What is enforced where

| Invariant | Where |
|---|---|
| Integer money only; mixed currencies rejected | `Money` value object |
| Debits equal credits per posting | `validatePosting` + SQLite `CHECK` + last-line trigger |
| Postings and lines are append-only | SQLite `BEFORE UPDATE/DELETE` triggers |
| A customer account can never go negative | SQLite `AFTER INSERT` trigger |
| One posting per idempotency key | Unique index + repository replay |
| One event per transition, ordered, hash-chained | `appendTransitionEvents` + triggers |
| Release needs a `CONFIRMED` event and a delivery signal | `applyTransition('T-23')` guards |
| State changes and ledger postings commit together | Nested-safe transactions (savepoints) |
| Events are published from the outbox | Same transaction as the state change |

## Deliberate hackathon deviations

1. **SQLite instead of PostgreSQL 17.** No Docker or Postgres on the demo
   laptop. The schema and triggers mirror `02-architecture/04-data-model.md`;
   the repository layer is the only SQL-aware code, so swapping to `pg`/Kysely
   later is contained.
2. **`T-29` also starts from `PAID_HELD` and `CONFIRMED`.** The catalog lists
   `SHIPPED`/`DELIVERED_PENDING`, but P1-026 requires a held order to end
   `REFUNDED` and P1-048 races a release against a refund. The extension is
   recorded here as a proposed rule change.
3. **Disputes are a minimal money integration.** T-22 and T-26/T-27/T-28 are
   implemented with a `disputes` table so the freeze and the three outcomes can
   be demonstrated. The full P2 workflow (seller response, appeal, evidence,
   deadlines) is not built. The dispute decision endpoints stand in for it.
4. **The sandbox adapter is synchronous.** Real partner calls need the
   two-transaction `payment_operations` pattern; the sandbox has no network
   failure to model.
5. **Wallet is a read view.** S-08 top-up, FX conversion and auto-payout are
   Should-wave work, not in this increment.
6. **Own cash can go negative.** `LA-111` allows a negative balance because a
   lost chargeback makes Wassla advance the shortfall (P-09b); the next release
   clears the receivable and sweeps the cash back (P-09d). Every seller account
   still refuses a negative balance.
7. **Wallet Should-wave simplifications.** FX uses the planning rate of 3.400
   and both legs are separate postings (one per currency). A top-up from a
   non-own-name account is refused rather than sent to suspense. The payout
   endpoint enforces the minimum, AVAILABLE balance and `PENDING_OUT`, and now
   requires a verified OTP step-up.
8. **OTP is sandbox-only.** `POST /v1/sellers/:id/step-up` returns the six-digit
   code in the response so the demo can finish the flow. Production must send it
   over SMS/WhatsApp and never return it from the API. The challenge is
   single-use, purpose-bound and expires after five minutes. Payouts, refunds,
   card secret reveals (`CARD_REVEAL`) and turning auto-payout on (`PAYOUT`)
   all require a verified challenge.
9. **Reconciliation is sandbox-shaped.** The partner balance defaults to the
   internal `LA-101` balance; `POST /v1/sandbox/reconciliation/mismatch` injects
   a difference. A real statement file replaces this without changing the run
   or freeze logic. Forced partner outcomes live in memory and reset on restart.
10. **Limits and risk are sandbox adapters.** `SandboxLimitService` and
    `SandboxRiskAssessor` implement the `LimitChecker` / `RiskAssessor`
    interfaces that P2's real `checkLimits` / `assessRisk` will replace. Limits
    use the catalog numbers; risk reviews orders at €1,000 and blocks L0.
11. **Cards are secret-free.** Only the partner reference and `last4` are
    stored. The reveal endpoint returns a sandbox widget URL and never a PAN or
    CVV. C-13 tokenization needs partner sandbox support and is not built; C-04
    QR payments are not built either.
12. **Passport is a snapshot + HTML backend.** Eligibility, the frozen snapshot,
    SHA-256 hash, signature, versioning and public verification are implemented.
    PDF/QR rendering and the BHS/FRS scores are separate: scores belong to P4,
    and Chromium PDF rendering is not wired. The sandbox `force` route can
    generate a sample before 8 weeks / 30 transactions.
13. **Metrics are JSON counts.** `/v1/metrics` exposes stuck orders, overdue
    payments, timer lag, outbox lag, reconciliation status, rejected partner
    webhooks, open chargebacks and requested payouts. P2's dashboard/alerts
    consume it; no seller or buyer data is included.
14. **Linked accounts store only the last four RIB characters.** S-21 is the
    backlog gap ticket; the full RIB stays in P2's payout-account module.
15. **QR payments are delivery-free wallet credits.** C-04 uses the per-order
    limit at L2+; P3 still owns the QR display/scan screens.
16. **Tokenization is a documented 501.** C-13 needs the partner tokenization
    API; the route fails closed with `TOKENIZATION_UNAVAILABLE`. C-15 real
    wallets are reported as unavailable by `/v1/config`.
17. **P1-041 cap decision.** Per `BR-LIM-03` / CP-4, a release is never blocked
    by the wallet cap; only top-ups and Ops credits are. Cap breaches write
    `wallet.cap.breach` and the wallet view returns the remaining room. This
    intentionally deviates from the P1-041 ticket text.
18. **P1-053 3-D Secure config `[CONFIRM]`.** `CARD_3DS_WINDOW_SECONDS` (300),
    `CARD_FX_RATE_MICRO` (3400000) and `CARD_FX_FEE_BPS` (200) are configurable
    and must be confirmed with the partner. No approval in the window writes a
    `DECLINED` authorization with reason `3ds_timeout`.

## Contract

`openapi/money-v1.json` is the OpenAPI 3.1 contract (`P1-005`) used by the
frontend and the mock server. Its test checks that every implemented path is
documented, that `Order.state` matches the domain state table exactly, and that
every state-changing order command declares `Idempotency-Key`. See
`openapi/README.md`.

## Demo reset

`P1-060` is a CLI, not an endpoint: the ledger is insert-only, so a reset
deletes the local SQLite file and rebuilds the demo state.

```bash
npm run demo:reset -w @wassla/money-api
npm start
```

The reset seeds Hamdi at L2, €200 available, one active card and one order in
every one of the 12 order states. The `DELIVERED_PENDING` order is the staged
release; advance five accelerated minutes
(`POST /v1/sandbox/advance {"minutes":5}`) to auto-release it.

## Ticket coverage

`P1-001`–`P1-010`, `P1-012`–`P1-019`, `P1-021`–`P1-033`, `P1-036`–`P1-049`,
`P1-050`–`P1-055`, `P1-059`, `P1-060`, `S-13`, `S-21`, `C-04`. The C-13 route
fails closed and C-15 is a false feature flag. Delivery evidence:
`SECURITY-REVIEW.md`, `ACCEPTANCE-RUN.md`, `BUILD-STATUS.md`,
`DEMO-FALLBACK.md`, `AGENT-READ-ACCESS.md`; snapshot/restore is
`demo:snapshot` / `demo:restore`.

## Suggested next branches

- `feat/p1-disputes-partial-refund`: T-22/T-26/T-27/T-28 endpoints, partial
  refund via P-05, release-review hold.
- `feat/p1-fee-sweep-reconciliation`: P-03 sweep endpoint and the LI-04
  coverage check.
- `feat/p1-property-and-concurrency`: 1,000 random ledger sequences and 50
  parallel withdrawals.
- `feat/p1-005-openapi`: publish the HTTP contract and generate the client.
