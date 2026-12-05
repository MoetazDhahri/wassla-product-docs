# ADR-006: Double-entry append-only ledger and integer minor-unit money

Purpose: record how Wassla stores money values and money movements so that they are always correct and auditable.
Owner: P1
Related: [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) · [Fees, FX and limits](../01-business-logic/03-fees-fx-and-limits.md) · [Data model](../02-architecture/04-data-model.md) · [Testing and quality](../02-architecture/10-testing-and-quality.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Wassla holds a view of money for many sellers, in two currencies (EUR and TND), through escrow, release, fees, refunds, payouts, conversions and card spending. A single wrong cent, a double release, or a lost entry destroys trust and may be a regulatory problem. Floating-point numbers cannot represent most decimal amounts exactly. A mutable balance column can be changed without leaving a trace.

## Decision

1. **Integer minor units.** All money is stored and computed as whole numbers of the smallest unit: cents for EUR and millimes for TND. Each amount carries its currency. There is no floating-point arithmetic on money anywhere. The money type lives in `packages/domain` and is the only way to handle amounts.
2. **Rounding happens once**, half up, in the fee calculation on the order total (`BR-FEE-04`). Conversions round once per conversion, with the rule written in the FX document.
3. **Double-entry ledger.** Every movement is a posting with two or more lines. In each currency, debits equal credits. A posting that does not balance is rejected by the application and by a database constraint.
4. **Append-only.** Postings are never updated or deleted. A mistake is corrected by a new reversing posting that references the original.
5. **Balances are derived** from postings. Cached balances, if used for speed, are projections that can be rebuilt and are checked against the postings.
6. **Ledger accounts** are named buckets such as seller `HELD`, `AVAILABLE`, `PENDING_OUT` per currency, an escrow pool, Wassla revenue, and a partner clearing account. The ledger holds account identifiers and amounts, not personal data (`ADR-015`).
7. **Daily reconciliation** against the partner statement. Any difference is an incident and freezes withdrawals (`BR-WAL-10`).
8. Property-based tests assert that every posting balances, no balance goes negative (`BR-WAL-04`), and the sum of all accounts is zero.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Double-entry, append-only, integers, in PostgreSQL** (chosen) | Self-checking; full history; fits auditors and the partner; transactional with orders and outbox | More design effort up front; reporting needs projections |
| Mutable balance per wallet | Simplest to build | No audit trail; race conditions; errors are silent |
| Full event sourcing for all state | Strong history | Heavy for a four-person team; harder queries and onboarding |
| External ledger product | Purpose-built features | New operational dependency; weaker transactional link to our orders; learning cost `[unverified]` |
| Decimal numbers instead of integers | Familiar | Rounding and currency mix-ups; inconsistent exponents between currencies (EUR has 2, TND has 3) |

## Consequences

**Good**
- Money cannot appear or disappear without a trace, and tests can prove it.
- The wallet, escrow, fee and card flows are all postings over the same accounts (`ADR-005`).
- Evidence for partners and chargebacks is complete.

**Bad**
- Every new money flow needs an account design and a posting template before code.
- Developers must learn the pattern; corrections are more verbose than an update.

**Risks**
- A wrong chart of accounts is hard to fix after real data exists. Mitigation: review the chart with a finance-minded person and the partner before the pilot; keep a mapping document.
- Mixing currencies in one posting. Mitigation: balance is checked per currency; conversions use an explicit FX clearing account.
- Performance of derived balances at scale. Mitigation: rebuildable projections and tested rebuilds.

## Related rules, features and ADRs

- Rules: BR-FEE-04, BR-FEE-08 (worked example, a test fixture), BR-WAL-02, BR-WAL-03, BR-WAL-04, BR-WAL-10, BR-CHB-03.
- Features: M-27, M-09, M-13, M-14, M-16, M-17, S-08, S-16.
- ADRs: [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-007](ADR-007-order-state-machine-and-event-log.md), [ADR-008](ADR-008-idempotency-and-outbox.md), [ADR-018](ADR-018-chargeback-liability.md).

## Review trigger

- The partner requires an account structure the ledger cannot express.
- Reconciliation shows structural mismatches that rounding rules cannot explain.
- Volume makes derived balances too slow even with projections.
- A third currency is added (the number of decimal places differs by currency).

## Open questions

- What is the exact chart of accounts (to be fixed in the wallet and ledger rules file)?
- How are FX spreads and partner fees posted: as revenue, as cost, or as clearing differences?
- What retention applies to postings once a user asks for deletion `[CONFIRM]`?
