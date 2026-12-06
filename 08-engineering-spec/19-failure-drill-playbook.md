# Failure drill and incident playbook (P2-055)

**Owner:** P2 Trust & Platform. **Deps:** P2-054. **Status:** playbook written;
the live drill is executed with the team after `P2-018` provisions staging.

## Drills

| Drill | Inject | Expected recovery | Owner | Target |
|---|---|---|---|---|
| Partner sandbox down | Block the partner host / return 503 | Orders stay `AWAITING_PAYMENT`; retries stop after the policy; no duplicate capture; alert `failed_webhook`/`partner_unavailable` | P1 | 15 min to confirm no money moved |
| Phone loses network | Airplane mode during checkout | The page says "Needs internet"; no order is created; retry with the same idempotency key | P3 | 1 min |
| Queue stuck | Stop the worker / delay the queue | Timer reconciler fires due timers; outbox lag alert fires once; no lost event | P2 | 5 min to alert, 15 min to drain |
| Bad deploy | Deploy a failing image to staging | Health check fails, image rolls back; database untouched; banner still shows | P2 | 10 min |

## Response roles

| Role | Person | Responsibility |
|---|---|---|
| Incident lead | Chochane | Declares severity, owns the timeline |
| Money lead | Khalil | Freezes currency, verifies ledger and reconciliation |
| Data/partner | Hadyl | Checks partner and data-side effects |
| Comms/UI | Moetaz | User-facing copy and status |

## Runbook

1. Acknowledge the alert, open the runbook link and note the correlation ID.
2. Freeze the affected currency or queue; never edit ledger rows.
3. Replay idempotently; verify one effect per event.
4. Record recovery time, root cause, and whether the alert fired on time.
5. Update this playbook with what was learned and add a regression test.

## Drill log

| Date | Drill | Recovery time | Defects | Follow-up |
|---|---|---|---|---|
| 2026-12-06 | Local timer kill/rollback (`P2-050`) | < 1 s | None | Retry/attempts fix applied |
| — | Staging partner/queue/deploy | Pending | — | After `P2-018` |
