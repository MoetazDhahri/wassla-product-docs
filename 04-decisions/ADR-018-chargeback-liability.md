# ADR-018: Chargeback liability sits with the seller; the reserve is set by the partner

Purpose: record who bears the loss when a buyer's card bank reverses a payment, and how we model it without inventing the partner's terms.
Owner: P1
Related: [Disputes, refunds and chargebacks](../01-business-logic/06-disputes-refunds-and-chargebacks.md) · [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) · [KYC, risk and fraud](../01-business-logic/07-kyc-risk-and-fraud.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md)

**Status:** Accepted for hackathon. The terms depend on the partner and card-network rules `[CONFIRM]`.
**Date:** 2026-12-05

## Context

A chargeback is a dispute raised through the buyer's own card bank. It can happen after Wassla has released the money to the seller, and its duration is set by card-network rules and the partner, not by us (catalog, section E). Our internal dispute process (`BR-DSP-*`) and a chargeback are different things: a buyer can use both. Someone has to bear a lost chargeback. If Wassla bears it, a small company carries card-fraud risk for every seller. If the seller bears it, small sellers carry a risk they may not understand.

## Decision

1. **The seller bears the chargeback**, as set in the terms of service. Wassla provides the buyer's confirmation log and order events as evidence (`BR-CHB-01`). This is a plan decision and remains `[CONFIRM]` with the partner and a lawyer.
2. **The reserve is set by the partner.** Until the partner states it, no reserve is modelled, but the ledger supports one (a reserve account per seller) (`BR-CHB-02`).
3. **Negative outcome.** If a chargeback exceeds the seller's available balance, a receivable is created and withdrawals are blocked until it is cleared (`BR-CHB-03`).
4. **Evidence is collected by default:** order events, tracking, shipping photos, the buyer's confirmation or auto-confirmation, and the dispute record. Chargeback handling is a Should (S-16).
5. **Transparency to sellers:** the seller sees the risk in plain language before activating payments, and in the order screen when a chargeback is opened. Wording is reviewed by a lawyer `[CONFIRM]`.
6. Seller risk rules (limits for new sellers, review thresholds in `BR-DSP-05`) are the first line of control. The chargeback rate per seller is monitored.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Seller bears, with partner-set reserve** (chosen) | Protects Wassla's solvency; aligns with how the plan prices (a 4% fee cannot absorb losses); incentive for sellers to ship well | Hard on small sellers; hard to explain; needs a recovery path for balances already withdrawn |
| Wassla bears all chargebacks | Best seller experience | Fee of 4% likely cannot cover it; unlimited exposure for a small company |
| Shared liability by a fixed split | Softer for sellers | Complex terms; still exposes Wassla; hard to automate |
| Mandatory reserve for every seller | Strongest protection | Slows seller cash flow; the percentage and legality unknown `[CONFIRM]` |
| Insurance for chargebacks | Transfers risk | No insurance partner; out of scope for v1 (insurance is Won't) |

## Consequences

**Good**
- Clear rule for ops, sellers and the partner.
- The ledger already supports reserves and receivables, so the partner's terms can be applied by configuration.

**Bad**
- A seller who has withdrawn funds can end with a receivable they cannot pay. Wassla then has a collection problem.
- Some sellers will refuse the terms.

**Risks**
- Chargebacks arrive long after release (`RSK-22`). Mitigation: reserve if the partner requires; monitor rate; evidence kept for the length the partner states.
- Bad debt from sellers who never repay. Mitigation: low limits at the start (`BR-KYC` levels), block withdrawals, consider a waiting period before large sums become available `[PROPOSED]`.
- Terms or the law make liability shifting invalid for consumers `[CONFIRM]`.

## Related rules, features and ADRs

- Rules: BR-CHB-01, BR-CHB-02, BR-CHB-03, BR-DSP-05, BR-FEE-05, BR-WAL-04.
- Features: S-16, S-04, M-25, M-17, S-03.
- ADRs: [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-007](ADR-007-order-state-machine-and-event-log.md).

## Review trigger

- The partner states its chargeback terms, reserve percentage, evidence rules and time limits.
- The chargeback rate during the pilot exceeds the level we agree with the partner.
- A lawyer says the liability clause cannot be applied as written `[CONFIRM]`.
- Bad debt from receivables becomes material.

## Open questions

- What chargeback windows and reserve rules does the partner apply?
- Should a part of each release be held for a period (rolling reserve) even if the partner does not require it `[PROPOSED]`?
- Does a chargeback on an order also reverse the Wassla fee?
