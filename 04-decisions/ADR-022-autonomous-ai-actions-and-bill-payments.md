# ADR-022: Autonomous AI actions and bill payments

**Purpose:** record the decision that Wassla agents may act autonomously on the seller's own data and pay bills, and define the mandate, limits and approvals that make that possible.
**Owner:** P4 (Business & Intelligence), with P1 (Money) and P2 (Trust & Platform)
**Related:** [Autonomous bill payments](../01-business-logic/15-autonomous-bill-payments.md) · [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) · [AI architecture](../02-architecture/07-ai-architecture.md) · [Wallet and ledger](../01-business-logic/04-wallet-and-ledger-rules.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [AI conversation style](../03-design/09-ai-conversation-style.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Risk register](../05-risk-compliance/02-risk-register.md) · [ADR-010](ADR-010-ai-agent-guardrails.md) · [ADR-015](ADR-015-data-residency-and-privacy.md) · [ADR-018](ADR-018-chargeback-liability.md)

**Status:** Proposed. Simulation only until the partner bank and a lawyer approve real-money execution `[CONFIRM]`.
**Internal product approval:** recorded on 2026-12-05 by the product owner. It does not replace the partner bank, lawyer or regulator approval for real money.
**Date:** 2026-12-05

## Context

Sellers want the assistant to do more than draft: read their own orders, wallet, Books, mandates and bills, and pay recurring business bills without tapping through every payment. The current v1 rule is stricter: agents have no tool that moves money (`BR-AI-03`, ADR-010). That rule protected the demo, but it blocks the product direction the team has chosen.

The hard problem is not the model. It is authority: who allowed the payment, for which biller, for how much, how often, and what happens when the model is wrong or the biller changes. Unrestricted autonomy would let a prompt injection, a wrong payee or a model error move real money. Wassla instead needs **full autonomy inside an explicit, revocable mandate**.

The partner bank must also confirm that Wassla and its agent may initiate bill payments and own-bank transfers from the seller's `AVAILABLE` balance, and that the audit trail is acceptable evidence `[CONFIRM]`.

## Decision

1. **Autonomy levels.** Wassla defines A0 to A4. The product target is **A4: full autonomy inside a mandate** for bill payments. A4 does not mean unrestricted.
2. **Read autonomy.** Agents may read everything the seller can see through fixed read tools: own orders, wallet, Books, customers, mandates, bills, payment history and scores. No direct database access, no other user data, no card data, no full identity documents.
3. **Payment autonomy.** Agents may execute bill payments and own-bank transfers without a per-payment confirmation only when an active mandate covers the biller, category, amount, frequency, source and time window, and every policy check passes.
4. **The mandate is the authority.** The seller creates it with step-up authentication. It names the source (`AVAILABLE` only), the billers, the categories, per-payment, daily and monthly caps, maximum payments per day, expiry, currencies and the step-up threshold. The seller can revoke it instantly.
5. **Any biller, but explicitly added.** “Any biller” means the seller can add any biller to the mandate after verification. The agent cannot add a biller, change a biller account, raise a cap or extend a mandate.
6. **Exceptions step up, never guess.** A new biller, a first payment to a biller, an amount above the cap, a changed bill amount, a duplicate invoice, an unusual hour or a risk hit requires step-up or blocks the payment. The agent never approves its own exception.
7. **Source and scope.** Bill payments spend only from the seller's `AVAILABLE` balance. The agent never touches `HELD`, customer escrow, another seller, card data, 3-D Secure, refunds, releases or chargebacks.
8. **Kill switch and audit.** A global and per-seller kill switch stops agent payments at once. Every read, proposal, execution, block and exception is audited with the mandate version, biller, amount, policy result, model version and prompt version.
9. **Notifications.** Every autonomous payment sends a receipt; a step-up request sends a clear message; a block sends a neutral explanation and the safe next step.
10. **Simulation first.** The hackathon demo uses a simulated biller catalog and partner. Real-money execution stays disabled until the bank, lawyer and regulator rows are answered and recorded in the decision closure register.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **A4 inside a mandate** (chosen) | Real autonomy for recurring bills; bounded blast radius; auditable; revocable | Mandate UX; partner and legal work; exceptions still need taps |
| Current v1: no money tools | Safest; already built | Cannot pay bills or deliver the autonomy direction |
| A2: every payment confirmed | Simple; strong control | Not autonomous; defeats the product goal |
| Unrestricted A4: any payee, any amount, no mandate | Maximum “autonomy” | Prompt injection, fraud and model error can move money; likely unacceptable to the bank and regulator |
| Human Ops approves every payment | Safe | Does not scale; not the product |

## Consequences

**Good**

- The agent can genuinely pay recurring bills while the seller keeps authority.
- The mandate gives the bank and lawyer a concrete control to review.
- Exceptions and audit make wrong payments recoverable and explainable.
- The demo can show autonomy safely with a simulated biller and partner.

**Bad**

- Mandate setup is extra work; sellers may not configure it well.
- Exception step-ups can feel like the agent is “not autonomous” in edge cases.
- The partner may add limits, fees or a different bill-payment rail.
- More audit and notification volume.

**Risks**

- A wrong biller or amount is paid before the seller notices. Mitigation: verified biller, caps, first-payment step-up, duplicate detection, kill switch, receipt.
- Prompt injection asks the agent to pay an attacker. Mitigation: mandate-only billers, no agent-added billers, server-held parameters, policy engine, redaction.
- The model misreads a bill. Mitigation: amount comes from the biller/invoice data, not the model; a mismatch blocks.
- The mandate is stale or too broad. Mitigation: expiry, caps, review prompt, auto-pause after repeated blocks.
- Legal characterisation of bill payment and agent authority. Mitigation: `[CONFIRM]` with the partner and lawyer before real money.

## Related rules, features and ADRs

- Proposed rules: `BR-AUT-01` to `BR-AUT-10`, `BR-BIL-01` to `BR-BIL-12` (in file 15).
- Current rules kept for v1 money: `BR-AI-03`, `BR-AI-04`, `BR-AI-09`, `BR-AI-10`, `BR-AI-11`, `BR-AI-12`.
- Features: S-09 Assistant, S-10 Collections, new proposed S-25 Autonomous bill payments.
- ADRs: ADR-010, ADR-015, ADR-018, ADR-022 (this).

## Review trigger

- The partner or lawyer sets a different authority or bill-payment model.
- A real incident pays a wrong biller or amount, even in simulation.
- The mandate proves too complex for sellers in usability testing.
- The regulator classifies bill payment or agent-initiated payment differently.
- The team wants a new payment category or a new source account.

## Open questions

1. Does the partner allow Wassla to initiate bill payments from `AVAILABLE`, or must the seller approve each payment at the bank?
2. What legal authority does a mandate give the agent, and what wording must the mandate and terms carry `[CONFIRM]`?
3. Which biller catalog is used: partner-provided, a licensed bill aggregator, or seller-entered billers?
4. Is “any biller” acceptable to the bank, or only billers from a verified catalog?
5. What are the default caps: per payment, per day, per month, and payments per day?
6. Does the first payment to a new biller always require step-up, or only above a threshold?
7. Who bears a wrong payment if the mandate was valid and the agent followed policy?
8. Is the demo allowed to show a simulated autonomous payment, and how is it labelled?
