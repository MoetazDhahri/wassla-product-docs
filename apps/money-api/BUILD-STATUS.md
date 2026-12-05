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

## Partial

| Ticket | Gap |
|---|---|
| `P1-011` | Hosted card page / 3-D Secure UI |
| `P1-018` | 5-minute webhook timestamp window |
| `P1-029` | ar/fr/en translation files |
| `P1-037` | Seed covers one order; demo reset covers three states |
| `P1-040` | Non-own-name top-up is refused, not sent to suspense |
| `P1-041` | Release is not held at the cap |
| `P1-044` | Real partner statement file |
| `P1-047` | Reserve percentage |
| `P1-053` | In-app 3-D Secure approval |
| `S-13` | PDF/QR rendering and P4 scores |

## Not code, or blocked by another owner

| Item | Owner / blocker |
|---|---|
| `P1-058` | Security review record in `SECURITY-REVIEW.md`; P2 items remain |
| `P1-061` | Backend dry run in `ACCEPTANCE-RUN.md`; phone/UI run remains |
| `P1-063` | Snapshot/restore CLI implemented; rehearsal on demo host remains |
| `P1-064` | Fallback plan in `DEMO-FALLBACK.md`; actual recordings remain |
| `C-15` | Real e-wallet agreement/API |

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
