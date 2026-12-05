# ADR-009: Partner adapter pattern with a sandbox bank and an accelerated clock

Purpose: record how Wassla talks to the partner bank and how we build and demo without one.
Owner: P1
Related: [Partner bank integration](../02-architecture/06-partner-bank-integration.md) · [Escrow and order lifecycle](../01-business-logic/02-escrow-and-order-lifecycle.md) · [Demo script](../07-demo-and-pitch/01-demo-script.md) · [Acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

No partner bank agreement exists yet, and none may exist before the demo (the partner choice is open). Production is not enabled until the agreement and the legal review exist. We still need to build, test and demonstrate the full flow: payment, hold, release, refund, payout, wallet and card. The demo must also show 21-day and 5-day timers in minutes.

## Decision

1. All contact with a bank goes through a **partner adapter interface**. Core operations: create charge, get status, release or payout, refund. Wallet and card extensions: balances and statements, initiate withdrawal, create virtual card, change card state. Card secrets are shown only through the partner's secure widget.
2. Inbound partner webhooks are **verified** (signature and age) and deduplicated (`ADR-008`).
3. The first implementation is a **sandbox bank**. It simulates charges, holds, releases, refunds, payouts, statements and a virtual card. It runs on the **accelerated clock**: 1 minute equals 1 day (`BR-DEM-02`), by way of the injectable clock (`ADR-007`).
4. The sandbox supports **scripted failures**: declined card, slow payout, duplicate webhook, out-of-order webhook, partner timeout, reconciliation mismatch, rejected refund.
5. The same **contract tests** run against the sandbox and, later, against the real partner's test environment, so swapping the adapter does not change core code.
6. A **sandbox fidelity log** lists every assumption the sandbox makes (for example payout timing, statement format). Each assumption is confirmed or corrected with the partner during onboarding `[CONFIRM]`.
7. Partner statuses are mapped to our order and ledger states in one place. Nothing outside the adapter knows partner-specific names.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Adapter with our own sandbox implementation** (chosen) | Work does not wait for the partner; demo is controllable; failure cases testable; partner swap is local | We must build and maintain the simulator; it may be more forgiving than a real bank |
| Integrate directly with one bank | Fewer layers | Locks us to one partner; blocks work until access; hard to demo timers |
| Use a payment company's public test mode only | Realistic API | Not a delivery-protected hold; no accelerated clock; fits only part of the flow `[unverified]` |
| Mocks inside unit tests only | Fast | Cannot be demonstrated; no end-to-end rehearsal |

## Consequences

**Good**
- P1, P3 and P4 build in parallel from day 2 (the adapter stub is a day-2 deliverable in the team split).
- The demo is repeatable and honest about being simulated (`ADR-020`).
- Real bank onboarding becomes an adapter task plus configuration.

**Bad**
- The sandbox is a product in itself and consumes P1 time.
- Over-trust in the sandbox: the real bank will differ.

**Risks**
- The partner API shape does not fit our interface (for example no sub-balances, or a different hold model). Mitigation: early questions to the partner, small interface, and an escape hatch in the mapping layer (`RSK-20`).
- The sandbox hides failure modes. Mitigation: scripted failures and the fidelity log.

## Related rules, features and ADRs

- Rules: BR-DEM-01 to BR-DEM-03, BR-ORD-06, BR-WAL-10, BR-SEC-09, BR-CRD-05.
- Features: M-23, M-08, M-09, M-13, M-16, M-17, S-08, C-01.
- ADRs: [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-007](ADR-007-order-state-machine-and-event-log.md), [ADR-008](ADR-008-idempotency-and-outbox.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- A partner is chosen, and its model (holds, sub-balances, cards, webhooks) differs from the interface.
- The partner offers a test environment we can use instead of, or beside, our sandbox.
- Contract tests show behavior differences between the sandbox and the partner.
- We add a second partner (for example a separate card issuer).

## Open questions

- Which partner, and when do we see their API documentation and test credentials?
- Does the partner provide a hold or escrow concept, or do we model it with accounts?
- What is the partner's webhook retry and signing behavior?
