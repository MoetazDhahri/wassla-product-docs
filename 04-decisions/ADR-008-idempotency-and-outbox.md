# ADR-008: Idempotency keys on every state-changing request, and a transactional outbox

Purpose: record how Wassla makes repeated requests and lost messages harmless.
Owner: P1
Related: [API and events](../02-architecture/05-api-and-events.md) · [Backend architecture](../02-architecture/02-backend-architecture.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Edge cases and failure modes](../01-business-logic/13-edge-cases-and-failure-modes.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Phones lose signal, users double-tap, buyers refresh the payment page, partners resend webhooks, and queues retry jobs. Each of these can repeat a request. A repeated payment, release or refund is a financial error. Separately, the system must tell other parts (notifications, Passport, bookkeeping, webhooks) that something happened, and must never announce a change that was rolled back or forget a change that was committed.

## Decision

**Idempotency**
1. Every state-changing POST requires an idempotency key from the client (`BR-SEC-08`). A request without one is rejected.
2. The server stores the key with a fingerprint of the request and the response. A repeat with the same key and the same request returns the stored response and does nothing again. A repeat with the same key and a different request is rejected as a conflict.
3. Keys are scoped to the user (or buyer session) and kept for a retention period set in the API document `[PROPOSED]`, longer than any retry window.
4. Inbound partner webhooks are deduplicated by the partner's event identifier. Internal consumers deduplicate by event identifier too.

**Transactional outbox**
5. A domain change and its outgoing event are written in the **same database transaction**. A relay process then publishes outbox rows to queues and signed webhooks (`BR-SEC-09`).
6. Delivery is **at least once**. Consumers must therefore be idempotent. Events carry an identifier and an order or aggregate version so consumers can ignore stale or repeated events.
7. Relay lag, failed deliveries and a growing outbox raise alerts (`ADR-004`, observability).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Idempotency keys plus outbox** (chosen) | Safe retries; no lost or phantom events; works with a single database | Extra tables; clients must generate keys; consumers must be idempotent |
| No idempotency, rely on UI disabling the button | Nothing to build | Double-tap, network retry and replay still cause duplicates |
| Rely only on database unique constraints | Simple and strong for some cases | Does not return the original response; hard to apply to every action |
| Publish events directly after commit | Less machinery | A crash between commit and publish loses events |
| Distributed transactions across database and queue | Strong atomicity in theory | Complex and slow; not suited to this team and time box |
| Change data capture from the database log | No explicit outbox code | New infrastructure and operational burden |

## Consequences

**Good**
- A replayed "release" or "pay" request cannot move money twice.
- Notifications, Passport and bookkeeping reliably follow each order change.
- The offline queue (`ADR-013`) can safely resend entries after reconnecting.

**Bad**
- Every endpoint and client call needs a key; the generated client must handle this centrally.
- Ordering across different orders is not guaranteed; per-order ordering must be designed.

**Risks**
- A key reused by mistake for a different action. Mitigation: fingerprint check and conflict response.
- Consumers that are not idempotent. Mitigation: a consumer test checklist and duplicate-delivery tests (`RSK-27`).
- Outbox table growth. Mitigation: a cleanup job after delivery and retention rules.

## Related rules, features and ADRs

- Rules: BR-SEC-08, BR-SEC-09, BR-ORD-08.
- Features: M-27, M-23, M-20, S-05 (webhooks), S-15 (offline queue).
- ADRs: [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-007](ADR-007-order-state-machine-and-event-log.md), [ADR-009](ADR-009-partner-adapter-and-sandbox.md), [ADR-013](ADR-013-offline-first-scope.md).

## Review trigger

- Duplicate effects appear in tests or in the sandbox despite the design.
- The outbox relay becomes a bottleneck or a source of lag alerts.
- A partner offers its own idempotency contract that conflicts with ours.
- We introduce a message broker that provides stronger guarantees.

## Open questions

- What is the retention period for keys and for outbox rows?
- Which responses are replayed exactly, and which are recomputed?
