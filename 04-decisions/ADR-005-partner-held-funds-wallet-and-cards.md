# ADR-005: Partner-held funds, with the wallet as a ledger view and cards issued by the partner

Purpose: record the structure for holding money, the wallet and the cards, and the honest limits of that structure.
Owner: P1
Related: [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) · [Cards](../01-business-logic/05-cards.md) · [Partner bank integration](../02-architecture/06-partner-bank-integration.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [MoSCoW scope](../00-product/02-moscow-scope.md)

**Status:** Accepted for hackathon. The legal structure is `[CONFIRM]` and nothing here may be announced to real users before a lawyer and the partner bank confirm it.
**Date:** 2026-12-05

## Context

The original plan rejected a wallet that holds funds ("Smart Wallet") and promised that Wassla never touches the money: the licensed bank holds it. Since then the team decided to add a **wallet** (S-08) and **virtual cards** (C-01), because sellers need somewhere for released money to sit, a way to convert and withdraw, and a way to spend. That reverses the plan's "no wallet, no cards" position and weakens the claim "we never touch the money". We must say so openly.

We are not a bank and have no licence. We do not know what a licence would require or whether the activity can run under a partner's licence. All of that is for a lawyer and the partner `[CONFIRM]`.

## Decision

1. Client money is **held by the licensed partner in segregated accounts**. Wassla does not hold client money on its own balance sheet (`BR-WAL-01`).
2. The **wallet is a ledger view**: Wassla's double-entry ledger records each seller's `HELD`, `AVAILABLE` and `PENDING_OUT` sub-balances per currency, and instructs the partner to move real money. It is reconciled daily against the partner's statement (`BR-WAL-10`).
3. **Cards** are virtual, issued by the partner under the Wassla brand, debit only, and spend from `AVAILABLE` (`BR-CRD-01`, `BR-CRD-02`). Card numbers never reach Wassla servers (`BR-CRD-05`).
4. In the hackathon, **wallet and cards are simulated** on the sandbox bank (`ADR-009`, `ADR-019`, `ADR-020`).
5. The wording changes. We no longer say "we never touch the money". We say that the money is held by a licensed partner in protected accounts and that Wassla cannot spend it. Even that sentence must be verified before public use `[CONFIRM]`.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Partner-held funds, wallet as ledger view, partner-issued cards** (chosen) | No own licence needed if the partner structure is accepted `[CONFIRM]`; full seller experience; escrow and wallet share one ledger | Depends on the partner agreeing to segregation, sub-balances and card issuing under our brand; weakens the original claim; Wassla still instructs money movement |
| Obtain our own licence | Full control; the strongest story | Outside what a four-person team can do in this time box; length and cost unknown `[CONFIRM]` |
| Escrow only: no wallet, no cards (original plan) | Simplest legal position; strongest "we never touch money" claim | Seller must be paid straight to a bank account; no place for balances, conversion, card or books-from-card; lower product value |

## Consequences

**Good**
- One ledger design serves escrow, wallet and cards (`ADR-006`).
- Escrow-only mode remains a fallback: payout to a bank account (M-16) is already a Must, so removing the wallet from view does not break the core flow.

**Bad**
- The brand now looks like a bank to some users. Copy and design must avoid implying that Wassla is a bank (vision file, section 9).
- The partner relationship becomes a hard dependency for Should and Could features.

**Risks**
- The lawyer decides the structure needs a licence or a different contract. Mitigation: keep the wallet and card behind feature flags; the escrow-only fallback stays working.
- The partner cannot support sub-balances or card issuing. Mitigation: ask in the first meeting; keep the adapter small (`ADR-009`).
- Users read "wallet" as "bank account" and expect deposit protection. Mitigation: plain copy on what protection exists `[CONFIRM]`.

## Related rules, features and ADRs

- Rules: BR-WAL-01 to BR-WAL-12, BR-CRD-01 to BR-CRD-10, BR-ORD-06, BR-FX-05, BR-CHB-02.
- Features: S-08, S-16, C-01, M-09, M-16, M-27.
- ADRs: [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-009](ADR-009-partner-adapter-and-sandbox.md), [ADR-018](ADR-018-chargeback-liability.md), [ADR-019](ADR-019-scope-and-cut-line.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- A lawyer or the partner says the structure needs a licence, a different contract, or a change to "segregated accounts".
- The partner will not issue cards under our brand, or cannot report sub-balances.
- Regulation changes for e-money, cards or foreign-currency accounts `[CONFIRM]`.
- The first partner term sheet changes who instructs transfers.

## Open questions

- Which regulatory category applies to Wassla in this structure (agent, technical service provider, or other) `[CONFIRM]`?
- How are segregated accounts organized: one pooled account per currency, or one per seller?
- Who is the contractual card issuer, and whose name appears on the card?
- What happens to seller funds if the partner or Wassla fails `[CONFIRM]`?
