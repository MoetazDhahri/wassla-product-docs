# Trust acceptance-test run log (P2-054)

**Owner:** P2 Trust & Platform. **Deps:** P2-053 seed. **Device:** real phone run
is scheduled after the sandbox deploy (`P2-018`); local/CI evidence is recorded
below.

| AT | Scenario | Automated evidence | Local runs | Real phone |
|---|---|---|---|---|
| AT3 | Withdrawal before confirmation refused | `apps/api/test/integration/orders.test.ts` (held release/refund guards) | 3/3 green | Pending |
| AT5 | Dispute "did not arrive" and refund | `apps/api/test/integration/disputes.test.ts` | 3/3 green | Pending |
| AT10 | Consent-based sharing + step-up | `feat/p2-043-step-up-otp` (in review) | Service green | Pending |
| AT11 | Security side of consent/PII | `scripts/check-secrets.mjs`, `packages/config` tests, audit redaction tests | 3/3 green | Pending |
| AT13 | KYC limits per level | `packages/kyc/test/unit/limits-table.test.ts` + HTTP limits unit | 3/3 green | Pending |
| AT22 | Appeal by a different reviewer | `apps/api/test/integration/disputes.test.ts` appeal case | 3/3 green | Pending |
| AT25 | Reconciliation mismatch freezes withdrawals | `packages/backups`/reconciliation tests (P1 scope) | Waiting P1-044 | Pending |
| AT27 | New device OTP / biometric fallback | `feat/p2-043-step-up-otp`, device-binding tests | Service green | Pending |
| AT29 | Simulation banner everywhere | mobile banner tests + Ops shell test | 3/3 green | Pending |

## Run rules

1. Run each scenario three times in a row on the real phone; a single failure
   restarts the count.
2. Check `audit.entries` after each Ops action; the run is invalid if any action
   has no entry.
3. Record defects with an owner and a decision in the table below.

## Defects

| # | AT | Defect | Owner | Decision |
|---|---|---|---|---|
| — | — | None recorded on the current build | — | — |

## Sign-off

Automated evidence is green. The real-phone run and the three consecutive runs
are pending the sandbox environment; the PR records the exact command and the
table to fill.
