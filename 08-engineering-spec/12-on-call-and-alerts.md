# On-call and alerting

**Owner:** P2 Trust & Platform (`P2-028`). **Status:** the alert contract is
implemented in `@wassla/observability`; provider routing is wired when the
sandbox/staging sinks are provisioned (`P2-018`, `P2-028`).

## Alert rules

| Rule | Severity | Threshold | Runbook |
|---|---|---|---|
| Reconciliation mismatch | S1 | any unexplained difference | `/reconciliation-mismatch` |
| Stuck order | S2 | `CONFIRMED` for 15 minutes | `/stuck-order` |
| Queue (outbox) lag | S2 | 30 seconds | `/queue-lag` |
| Failed partner webhook | S2 | 5 minutes after the failure | `/failed-webhook` |

Every alert carries the correlation ID, the subject ID and a runbook URL
(`BR-INF-06`). The evaluator fires a condition once and clears it once when the
condition resolves; it does not repeat while the condition holds.

## On-call rota

| Week | Primary | Backup |
|---|---|---|
| 1 | Chochane | Khalil |
| 2 | Khalil | Hadyl |
| 3 | Hadyl | Moetaz |
| 4 | Moetaz | Chochane |

Escalation: the primary acknowledges within 5 minutes for S1 and 15 minutes for
S2, then escalates to the backup and the workstream lead.

## Response

1. Open the runbook from the alert.
2. Confirm the metric and the correlation ID in logs/traces.
3. For a reconciliation mismatch, freeze the affected currency and page the
   Money lead; never edit ledger rows.
4. For a stuck order, inspect the timer/outbox and replay idempotently.
5. Record the resolution and the false-positive status in the incident log.
