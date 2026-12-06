# Documentation upkeep (P2-056)

**Owner:** P2 Trust & Platform. **Reviewed:** 2026-12-06 against `main`.

## What was updated

| Document | Change |
|---|---|
| `08-engineering-spec/07-repository-conventions.md` | Evidence table through the trust tickets; package map; deliberate limits |
| `08-engineering-spec/14-security-baseline-checklist.md` | New Must checklist and findings |
| `08-engineering-spec/15-security-review.md` | Threat-by-threat review and residual risks |
| `08-engineering-spec/16-privacy-review.md` | Data inventory, retention proposal and open legal questions |
| `08-engineering-spec/17-environment-freeze-and-rotation.md` | Deploy rights, rotation order and health checks |
| `08-engineering-spec/18-at-run-log.md` | AT3/5/10/11/13/22/25/27/29 evidence and run rules |
| `08-engineering-spec/19-failure-drill-playbook.md` | Four drills, owners and runbook |
| `02-architecture/08-security-and-privacy.md` | Referenced as the source of the controls; no contradiction found |
| `01-business-logic/06-disputes-refunds-and-chargebacks.md` | Decision table implemented in P2-036; no catalog change needed |
| `01-business-logic/07-kyc-risk-and-fraud.md` | RIB/level rules implemented; no catalog change needed |

## Proposed catalog additions / deviations

| # | Proposal | Reason | Owner |
|---|---|---|---|
| D1 | Keep both `money.disputes` (release freeze) and the legacy `disputes.*` schema until the P1 migration lands | P2-023 needed the order transaction; the legacy schema predates it | P1 + P2 |
| D2 | Store `response_due_at`, `decision_reason_code`, evidence ids and `overdue_alerted_at` on `money.disputes` | Supports P2-035/036 without a second table | P2 |
| D3 | Use `risk.cases` for seller review and buyer blocks | Ops already reads that queue; avoids a fourth state table | P2 |
| D4 | `risk:write` granted to reviewer and compliance | P2-034 needs a non-admin decision path | P2 |
| D5 | The demo seed contains synthetic `@example.com` contacts only | Demo safety (`BR-DEM-03`) | P2 |

## Open questions carried forward

1. Legal retention numbers (privacy review).
2. Production CD/provider secrets (`P2-018`).
3. Chargeback queue (`P2-039`) depends on P1-046/P1-047.
4. AI helper panels (`P2-042`) depend on P4-043/P4-044.
