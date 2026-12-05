# ADR-004: Modular monolith, not microservices

Purpose: record why the backend is one deployable application with strict internal modules, and when we would split it.
Owner: P2
Related: [Backend architecture](../02-architecture/02-backend-architecture.md) · [System overview](../02-architecture/01-system-overview.md) · [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) · [Team and work split](../00-product/03-team-and-work-split.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

The backend covers orders, ledger, payments, wallet, cards, bank adapter, auth, KYC, risk, disputes, audit, gateway, links, shipping, fees, FX, reporting, notifications, books, inventory, passport, scores and agents (module list from the team split). Four people build it in about four weeks. Money correctness needs real database transactions across orders, ledger and outbox. A distributed design would add network failure modes exactly where we need certainty.

## Decision

Build `apps/api` as a **NestJS modular monolith** on PostgreSQL 16, Redis and BullMQ.

Rules that keep it modular:
1. One module per area, owned by one workstream. Each module exposes a small public interface and publishes events through the outbox (`ADR-008`).
2. No module reads or writes another module's tables. Cross-module needs go through the public interface or an event.
3. Pure business functions (money, state machine, fee, FX) live in `packages/domain` and carry no framework dependency.
4. Background work (timers, reconciler, notifications, agent jobs) runs as separate worker processes from the same code base, so it can scale without a split.
5. Boundary rules are checked automatically in CI.

**Criteria for splitting a module out later** (any two together justify a study; none alone is enough):

| Criterion | How we would measure it |
|---|---|
| Independent scaling | One module's load (for example speech or agents) forces the whole app to scale |
| Release independence | A module needs to ship more often than the rest, or its failures block unrelated releases |
| Compliance boundary | The partner or a regulator requires isolation of one area (cards, for instance) `[CONFIRM]` |
| Failure isolation | A fault in one module has taken down money flows more than once |
| Team ownership | More than one team wants to own the same module independently |
| Technology fit | A module needs a different runtime (for example heavy audio processing) |

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Modular monolith** (chosen) | Atomic transactions across orders, ledger and outbox; one deploy; simple local setup; easy to debug; fits a team of four | Discipline needed to keep boundaries; one shared database; a bad deploy affects everything |
| Microservices from day one | Independent scaling and release; clear ownership | Distributed transactions around money; heavy DevOps; slow for four people; many more failure modes |
| Unstructured single application | Fastest at the start | Becomes hard to split or reason about; ownership blurs |
| Serverless functions | Little infrastructure to run | Hard to guarantee transactional behavior and timers; local testing harder |

## Consequences

**Good**
- The posting of a release, the state change and the outbox event commit together or not at all.
- Pair review works because everyone can run the whole system locally.

**Bad**
- All modules share one release train.
- A heavy job can starve the API if workers are not separated.

**Risks**
- Boundary erosion under time pressure. Mitigation: automated boundary check, and reviewers reject shortcuts.
- Shared database becomes a bottleneck. Mitigation: read models for dashboards, indexes reviewed in M2, and a plan to move reads to a replica.

## Related rules, features and ADRs

- Features: M-10, M-23, M-24, M-27, M-28.
- Rules: BR-SEC-08 (idempotency), BR-WAL-10 (daily reconciliation).
- ADRs: [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-007](ADR-007-order-state-machine-and-event-log.md), [ADR-008](ADR-008-idempotency-and-outbox.md), [ADR-017](ADR-017-monorepo-and-contracts-first.md).

## Review trigger

- Two or more split criteria above are met and measured, not guessed.
- The partner or a regulator asks for an isolated card or ledger service.
- The team grows beyond four people with separate on-call duties.
- Worker load causes API latency alerts more than once in a month.

## Open questions

- Which tool enforces module boundaries in CI?
- Do we run workers as one process type or several (timers, notifications, agents) from the start?
