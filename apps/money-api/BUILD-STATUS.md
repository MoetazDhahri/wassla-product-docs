# P1 Money — build status (P1-062)

Owner: P1 (Khalil). Source of truth for what is implemented in the codebase.
Status is about this repository, not about merging to `main`.

## Implemented and tested

| Tickets | What |
|---|---|
| `P1-001`–`P1-010` | Money type, state table, adapter, clock, OpenAPI, ledger, idempotency, outbox, orders, checkout |
| `P1-012`–`P1-017` | Escrow hold, timers, shipping, delivery, release, immutable events |
| `P1-019`–`P1-023` | Simulation flag, domain events, thin-slice test, shipping/delivery timers |
| `P1-024`–`P1-035` | Max hold/Ops queue, dispute freeze, refunds, payout, refusal, limits, risk, ledger read, property/state tests, error catalog |
| `P1-036`–`P1-038` | Sandbox controls, seed, wallet view |
| `P1-039`–`P1-045` | Withdrawal + OTP, top-up, caps, FX quotes, auto-payout, reconciliation, history |
| `P1-046`–`P1-049` | Chargebacks, receivable, concurrency, dormant wallet |
| `P1-050`–`P1-055` | Card issue, lifecycle, limits, authorize/settle/expire, secret session, settlement event |
| `P1-059`–`P1-060` | Money metrics, demo reset/staged orders |
| `S-13` | Passport backend snapshot/version/verification |
| `S-21` | Linked accounts backend (new gap ticket implemented) |
| `C-04` | QR payment backend |
| `C-13` | Tokenization fails closed (`501 TOKENIZATION_UNAVAILABLE`) |
| `C-15` | Feature flag reports real wallets unavailable |

## Review fixes (feat/p1-review-fixes)

| Fix | What |
|---|---|
| `P1-018` timestamp | Capture now requires a timestamp in the service, always enforces the 5-minute window, and audits a missing timestamp. |
| `P1-018` replay | Test proves a signed capture is accepted once; an identical replay moves no money and adds no escrow posting. |
| `P1-044` one cent | Test proves a one-cent statement difference freezes withdrawals and writes `reconciliation.alert`; orders/holds/refunds continue, and a matching run does not auto-unfreeze. |
| Secret config | Production refuses to start without `PARTNER_WEBHOOK_SECRET`; sandbox/test keep the default only off production. |
| Ops guard | All `/v1/ops/*` routes require `X-Ops-Token`; missing/wrong token returns 401 `OPS_TOKEN_INVALID`. TODO(P2): real auth. |
| Line endings | `.gitattributes` sets `* text=auto eol=lf`. |
| `P1-054` reveal | Card secret session requires a verified, single-use `CARD_REVEAL` step-up. Replaying the proof returns `STEP_UP_REQUIRED`; each reveal emits `card.secret.session.opened` and the response never contains secrets. |
| `P1-043` enable | Turning auto-payout on requires a verified, single-use `PAYOUT` step-up. Turning it off does not. |
| `P1-032` paging | `GET /v1/sellers/:id/ledger` accepts `limit` (1–200) and an opaque `cursor`; ordering by `ledger_seq, line_no` is stable while new postings append. `GET /v1/sellers/:id/balances` returns integer minor units and currency only. |
| `P1-045` statement | `GET /v1/sellers/:id/wallet/statements/:month` (`YYYY-MM`) returns the month's lines plus opening, net and closing per currency, and proves opening + net = closing. |
| `P1-014` proof keys | Missing shipping proof returns `SHIPPING_PROOF_<ITEM>_MISSING`, so the client can name the carrier, tracking, parcel photo or receipt photo. |
| `P1-015` ignored | A duplicate delivery signal, or one after a dispute, leaves the order unchanged and appends `order.delivery.ignored`. |
| `P1-046` evidence | `chargeback.opened` carries a `buyerConfirmation` block with the shipping/delivery/confirmation event log and its source. |
| `P1-047` P-11b | A release reserve is recorded per order; after `RESERVE_HOLD_DAYS` (default 30, `[CONFIRM]`) `POST /v1/sandbox/reserves/release` moves each matured hold to AVAILABLE unless that order has an open chargeback. |
| `P1-023` review | 21 days after shipping with no signal emits the buyer reminder; 5 more days with no reply sets `manualReview = NO_DELIVERY_SIGNAL` and queues the order for Ops without moving money. Any later signal or dispute cancels the review timer. |
| Migration gate | `db/migrations.test.ts` proves a fresh database applies every migration from zero, creates every expected table, and a second run is a no-op. |
| Agent reads | `AGENT-READ-ACCESS.md` maps P4's money read tools to existing P1 endpoints and lists the P2/P4-owned reads. |
| `P1-059` webhooks | `/v1/metrics` now reports rejected partner webhooks alongside stuck orders, timer/outbox lag and reconciliation difference. |
| `P1-058` review | `SECURITY-REVIEW.md` refreshed for the step-up, timestamp and Ops-token changes; the stale timestamp item is closed. |
| `P1-060` staged | A test proves the seeded `DELIVERED_PENDING` order auto-releases after 5 accelerated minutes (5 real minutes in `ACCELERATED` mode) and the ledger stays intact. |
| `P1-036` gate | Every `/v1/sandbox/*` control is refused when `simulation` is false; the HTML hosted-payment page under `/sandbox/pay` is unaffected. |
| `P1-051` replace | `POST /v1/cards/:id/replace` freezes the lost card and issues a new ACTIVE card in one transaction. The uniqueness rule is now one **ACTIVE** card per currency, so the frozen old card can coexist. |
| `P1-052` config | Card limits and blocked categories come from `CARD_LIMIT_*` and `CARD_BLOCKED_CATEGORIES`. `POST /v1/cards/:id/limits` can lower/raise a card limit up to the level cap and refuses anything above it. |
| `P1-055` reversal | `POST /v1/cards/authorizations/:id/refund` posts P-10d and emits `card.spend.reversed` with amount, currency, merchant category and settlement reference. A partner `refundRef` is idempotent; partial refunds are allowed up to the settled amount. |

## Partial

| Ticket | Gap |
|---|---|
| `S-13` | Khalil's P1 backend is complete (snapshot, versions, public verification). The signed PDF and QR are `P4-039`; export UI is `P4-040`; BHS/FRS scores are P4. |

### Decision on `P1-041`

The ticket text says a release that would exceed the cap is held. The team
decision is to follow `BR-LIM-03` / CP-4 instead: a release is never blocked by
the cap. Only top-ups and Ops credits are blocked. Each cap breach writes
`wallet.cap.breach`, and the wallet view returns `capMinorEur`,
`projectedMinorEur` and `remainingMinorEur`. This deviation is intentional.

### Decision on `P1-044`

The sandbox partner statement format is `[PROPOSED]` JSON:

```json
{ "currency": "EUR", "cutoff": "2026-12-05", "balanceMinor": 8000 }
```

A mismatch freezes withdrawals, writes `reconciliation.alert`, and a later
matching run does not unfreeze it. Only `POST /v1/ops/reconciliation/{currency}/unfreeze`
with an `opsId` lifts the freeze, and that action writes
`reconciliation.unfrozen`.

### Decision on `P1-053`

In-app 3-D Secure uses configurable values, all marked `[CONFIRM]` with the
partner:

| Env | Default | Meaning |
|---|---|---|
| `CARD_3DS_WINDOW_SECONDS` | `300` | Buyer approval window |
| `CARD_FX_RATE_MICRO` | `3400000` | Foreign-currency rate, six decimals |
| `CARD_FX_FEE_BPS` | `200` | Foreign-currency fee, basis points |

No approval inside the window creates a `DECLINED` authorization with reason
`3ds_timeout`. A buyer decline writes reason `3ds_declined`.

## Not code, or blocked by another owner

| Item | Owner / blocker |
|---|---|
| `P1-058` | Security review record in `SECURITY-REVIEW.md`; P2 items remain |
| `P1-061` | Backend dry run in `ACCEPTANCE-RUN.md`; phone/UI run remains |
| `P1-063` | Snapshot/restore CLI implemented; rehearsal on demo host remains |
| `P1-064` | Fallback plan in `DEMO-FALLBACK.md`; actual recordings remain |
| `C-15` | Real e-wallet agreement/API |
| `C-13` | Tokenization fails closed; the real partner widget needs partner sandbox support |

## Branches

The work is a stack of feature branches (no merge to `main`):

1. `feat/p1-001-domain-money`
2. `feat/p1-002-order-state`
3. `feat/p1-006-ledger-core`
4. `feat/p1-escrow-api`
5. `feat/p1-disputes-partial-refund`
6. `feat/p1-005-openapi-ledger-read`
7. `feat/p1-hardening-concurrency`
8. `feat/p1-chargebacks`
9. `feat/p1-wallet-should`
10. `feat/p1-otp-sandbox-controls`
11. `feat/p1-reconciliation-outcomes`
12. `feat/p1-limits-risk`
13. `feat/p1-cards`
14. `feat/p1-dormant-demo`
15. `feat/s13-passport-backend`
16. `feat/p1-059-metrics`
17. `feat/p1-remaining-delivery`
18. `feat/p1-035-error-catalog`
19. `feat/p1-029-error-translations`
20. `feat/p1-040-topup-suspense`
21. `feat/p1-047-reserve`
22. `feat/p1-037-seed-all-states`
23. `feat/p1-011-hosted-payment`
24. `feat/p1-018-webhook-timestamp`
25. `feat/p1-041-cap-room`
26. `feat/p1-044-statement-reconciliation`
27. `feat/p1-053-card-3ds`
28. `feat/p1-review-fixes`
29. `feat/p1-card-stepups`
30. `feat/p1-032-balances-pagination`
31. `feat/p1-045-monthly-statement`
32. `feat/p1-order-evidence-signals`
33. `feat/p1-047-reserve-release`
34. `feat/p1-023-delivery-review`
35. `feat/p1-migration-gate`
36. `feat/p1-metrics-webhooks`
37. `feat/p1-staged-release`
38. `feat/p1-sandbox-simulation-gate`
39. `feat/p1-card-replace`
40. `feat/p1-card-limits-config`
41. `feat/p1-055-card-refund`
