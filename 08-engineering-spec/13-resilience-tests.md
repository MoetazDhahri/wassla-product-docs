# Timer and queue resilience drill

**Owner:** P2 Trust & Platform (`P2-050`). **Status:** local integration evidence
complete; the staging run is recorded after `P2-018` provisions the environment.

## What is tested

| Failure | Test | Expected |
|---|---|---|
| Two workers race for the same timer | `resilience.test.ts` concurrent `runDue` | One claim, one effect, one `FIRED` row |
| Worker killed mid-job | fake order action throws after the claim | Transaction rolls back, timer stays `PENDING`, next run fires it |
| Database transaction failure | same rollback test | No order event and no `FIRED` row survive |
| Queue stuck / lost delayed job | the timer row is the truth; `runDue` scans `PENDING` due rows | A missed BullMQ job is recovered by the reconciler |

## Results

| Date | Environment | Result | Notes |
|---|---|---|---|
| 2026-12-06 | Local embedded PostgreSQL 19 | 3/3 pass | No issue found; claim is a single conditional update in the same transaction |

## Staging run (pending)

Run after `P2-018`:

```bash
pnpm --filter @wassla/api test:integration -- resilience
```

Record the operator, date, recovery time and any defect with an owner in the
table above. The staging drill must also kill the worker process during a timer
and confirm the reconciler fires the timer once.
