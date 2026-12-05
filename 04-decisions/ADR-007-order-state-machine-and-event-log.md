# ADR-007: Order lifecycle as an explicit state machine and an immutable event log

Purpose: record how order states, timers and history are modelled so the escrow promise can be enforced and proven.
Owner: P1
Related: [Escrow and order lifecycle](../01-business-logic/02-escrow-and-order-lifecycle.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [API and events](../02-architecture/05-api-and-events.md) · [Disputes, refunds and chargebacks](../01-business-logic/06-disputes-refunds-and-chargebacks.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

An order moves through twelve states (`CREATED` to `RELEASED`, with `DISPUTED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `EXPIRED`, `CANCELLED`) driven by buyers, sellers, carriers, Ops, the partner and timers (`BR-ORD-01` to `BR-ORD-07`). The central promise is `BR-ORD-08`: funds are never released without delivery proof or buyer confirmation. If states can be changed from several places with ad-hoc updates, the promise cannot be guaranteed, and a dispute or chargeback cannot be reconstructed.

## Decision

1. The lifecycle is an **explicit state machine**. The **transition table** (from state, trigger, guard, to state, side effects) lives in `packages/domain` and is the only place that decides what is allowed. Every other module asks it.
2. Orders are **persisted with optimistic locking**, so two concurrent actions cannot both succeed on the same version.
3. Every state change writes an **immutable event** (who or what, trigger, from, to, time, reference to evidence) in the same database transaction (`ADR-008`). Events are never edited or deleted.
4. **Guards** are part of the table. For example, a transition into `RELEASED` is rejected unless delivery proof or buyer confirmation exists (`BR-ORD-08`), and any transition toward release is rejected while the order is `DISPUTED` (`BR-DSP-01`).
5. **Timers** use delayed jobs, plus a periodic **reconciler** that finds orders whose timer should have fired and did not. Timer handlers re-check the current state before acting, so a late or duplicated timer is harmless.
6. An **injectable clock** replaces system time, so the sandbox can run the accelerated clock (1 minute = 1 day, `BR-DEM-02`) and tests can set any date.
7. The event log is the evidence source for disputes, chargebacks (`BR-CHB-01`), Passport and bookkeeping (`order.released`).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **State machine plus event log, state stored on the order** (chosen) | Enforceable guards; easy queries; full history; testable as a table | Two records to keep consistent (done in one transaction) |
| Status flags changed by each feature | Quick to start | Illegal states possible; the escrow guarantee cannot be proved |
| Full event sourcing (state only from events) | Perfect history | Higher complexity; harder reporting; steeper learning curve for a short build |
| Workflow engine product | Built-in timers and visualization | New dependency; harder to inject a custom clock; harder to unit test `[unverified]` |

## Consequences

**Good**
- Property-based tests can try random sequences of triggers and prove that no illegal path reaches `RELEASED`.
- The demo can show timers live (accelerated clock).
- Ops and the partner can see why an order is where it is.

**Bad**
- Every new behavior (for example a new dispute outcome) needs a table change, a test, and a documentation change.
- Timer logic must handle late, duplicate and missing jobs.

**Risks**
- Timer drift or lost jobs leave orders stuck. Mitigation: the periodic reconciler and an alert on stuck orders (`RSK-30`).
- An exception path (for example manual Ops action) bypasses the table. Mitigation: Ops actions are triggers in the same table, with their own guards and audit entries.

## Related rules, features and ADRs

- Rules: BR-ORD-01 to BR-ORD-09, BR-DSP-01, BR-DEM-02.
- Features: M-10, M-13, M-24, M-25, M-12.
- ADRs: [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-008](ADR-008-idempotency-and-outbox.md), [ADR-009](ADR-009-partner-adapter-and-sandbox.md).

## Review trigger

- A new product (for example freelancer milestones, `BR-GDS-04`) needs a different lifecycle.
- Event volume or query needs justify moving to full event sourcing.
- The partner changes its own status model in a way that does not map onto ours.
- A production incident shows an illegal transition occurred.

## Open questions

- Which events are visible to buyers, to sellers, and to Ops only?
- How long is the event log kept `[CONFIRM]`?
