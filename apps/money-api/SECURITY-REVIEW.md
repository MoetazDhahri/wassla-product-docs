# Money-path security review (P1-058)

Owner: P1 (Khalil) · Reviewer: P2 (Chochane) · Status: `[PROPOSED]` review record.

This is the checklist the code and tests enforce today. Items marked **P2** are
outside the current money service and remain open with the platform owner.

## 1. Every money endpoint

| Check | Rule | Evidence |
|---|---|---|
| Ownership | A seller can read only their own wallet, ledger, cards and linked accounts | Seller id comes from the route; ops routes are separate |
| Idempotency | Every state-changing client command needs `Idempotency-Key` | `contract.test.ts` checks the OpenAPI commands |
| Partner webhooks | Capture and card authorize are deduped by partner reference, not a client key | `capture` charge-ref check; card authorization rows |
| OTP step-up | Payouts require a verified, single-use OTP; auto-payout is pre-authorised | `step-up.test.ts`, HTTP payout test |
| Sandbox controls | Forced outcomes, clock, seed and mismatch are gated by `simulation` | `POST /v1/sandbox/*` handlers |
| Money type | Integer minor units only; mixed currencies rejected | `money.test.ts` |
| Ledger | Balanced posting, immutable lines, no negative seller balance | DB triggers + `ledger-repository.test.ts` |
| Release gate | Release requires `CONFIRMED` and a delivery signal | `order-state` guards |
| Card data | No PAN, expiry or CVV stored; reveal is a partner widget URL | `card-service.test.ts` |
| Webhook signature | Sandbox HMAC verification before capture | `partner-adapter.ts` |
| Secrets | No secret committed; runtime secrets come from env | Repository scan |
| Sandbox restore | Snapshots are local DB files; never restore over a live DB | `demo/snapshot.ts` |

## 2. Known open items (P2 or partner)

| Item | Owner | Note |
|---|---|---|
| Rate limits on money endpoints | P2 | Gateway module |
| Audit log for every Ops action and sandbox control use | P2 | `audit` module |
| Webhook timestamp window (5 minutes) | P1 + P2 | Signature + charge dedupe exist; timestamp check is not wired |
| Full secrets manager / key rotation | P2 | Env vars today |
| Real partner certificate pinning | P1 | Sandbox adapter only |
| Multi-device session revocation | P2 | Auth module |

## 3. Findings

No critical or high finding remains in the implemented money service. The open
items above are platform/partner work, not defects in the ledger or escrow path.

Review evidence: `npm test` (all suites), `contract.test.ts`, ledger trigger
tests, card secret test, OTP replay test, forced-outcome test.
