# Autonomous Bill Payments

**Purpose:** define how a Wassla agent can read the seller's own app data and pay bills autonomously, the mandate that authorises it, the limits and step-ups, and the simulation and legal gates before real money.
**Owner:** P4 (Business & Intelligence), with P1 (Money) and P2 (Trust & Platform)
**Status:** `[PROPOSED]` — simulation only until ADR-022 is approved for real money. All `[CONFIRM]` items need the partner bank or a lawyer.
**Related:** [Rules catalog](./00-business-rules-catalog.md) · [AI agents behavior](./09-ai-agents-behavior.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Notifications](./11-notifications-catalog.md) · [AI architecture](../02-architecture/07-ai-architecture.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [AI conversation style](../03-design/09-ai-conversation-style.md) · [ADR-022](../04-decisions/ADR-022-autonomous-ai-actions-and-bill-payments.md) · [ADR-010](../04-decisions/ADR-010-ai-agent-guardrails.md) · [ADR-015](../04-decisions/ADR-015-data-residency-and-privacy.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Decision closure register](../08-engineering-spec/11-decision-closure-register.md) · [Simulation package](../packages/bill-payments-sim/README.md)

---

> **This is not a replacement for `BR-AI-03` yet.** The current v1 rule still forbids agent money tools. This file is the proposed A4 design. Real-money execution is blocked until the bank, lawyer and regulator rows are answered and ADR-022 moves from Proposed to Accepted.
>
> **Simulation foundation:** [`packages/bill-payments-sim`](../packages/bill-payments-sim/README.md) implements the mandate, policy checks, step-up flow, kill switch, receipts and audit in memory. No real partner, ledger posting or money is connected.

## 1. Autonomy levels

| Level | Name | Agent may | Still needs |
|---|---|---|---|
| **A0** | No money | Read nothing beyond the current v1 tools | n/a |
| **A1** | Suggest | Read own app data and prepare a bill-payment suggestion | Seller acts |
| **A2** | Assisted | Prepare the payment; execute after a per-payment confirmation | Confirmation every time |
| **A3** | Mandate + confirm | Execute only inside a mandate, with a confirmation for each payment | One tap per payment |
| **A4** | Full autonomy inside a mandate | Read own data and execute in-mandate bill payments without a per-payment confirmation | A valid mandate, all policy checks, step-up on exceptions |

**Product target:** A4 for bill payments. **Not allowed:** unrestricted payments outside a mandate, an agent-created biller, an agent-raised cap, a payment from `HELD`, a card action, a refund, a release or a 3-D Secure decision.

## 2. The mandate

The mandate is the seller's written authority. It is created and changed only by the seller with step-up authentication. The agent can read it; it cannot change it.

| Field | Rule |
|---|---|
| `mandate_id` | Stable ID; versioned |
| Seller | The authenticated seller; one active mandate per seller and currency `[PROPOSED]` |
| Status | `DRAFT`, `ACTIVE`, `PAUSED`, `REVOKED`, `EXPIRED` |
| Source | `AVAILABLE` only; never `HELD`, escrow, another seller or a card |
| Currencies | EUR and/or TND |
| Billers | Explicit list with name, category, masked account reference and verification status |
| Categories | Utilities, supplier invoice, own-bank transfer, Wassla fees, other verified biller |
| Per-payment cap | Required |
| Daily cap | Required |
| Monthly cap | Required |
| Max payments per day | Required |
| Expiry | Required; default 90 days `[PROPOSED]` |
| Step-up threshold | Amount above which a step-up is required, even inside the mandate |
| First-payment rule | First payment to a new biller requires step-up `[PROPOSED]` |
| Created / updated | Date, actor, device, step-up evidence, version |
| Revoked | Date, actor, reason; revocation is immediate |

**Setup:** KYC L2 or higher `[CONFIRM]`; biometric plus OTP; the seller reads back the billers, caps, source and expiry; the terms explain that the agent can pay without asking each time.

**Change:** adding a biller, raising a cap, changing the source or extending expiry is a mandate update with step-up. Lowering a cap or revoking is instant and does not need a second approval.

**Agent limits:** the agent cannot add a biller, change a biller account, raise a cap, extend expiry, change the source or re-activate a revoked mandate.

## 3. Allowed payments and source

| Payment | Allowed | Conditions |
|---|---|---|
| Utility bills | Yes | Biller in the mandate; amount from the bill or biller API; category Utilities |
| Supplier invoices | Yes | Supplier in the seller's Books ledger; invoice amount matches; category Supplier invoice |
| Own-bank transfer | Yes | Verified RIB in the seller's name (`BR-KYC-02`); destination masked; category Own bank |
| Wassla fees | Yes | Deterministic fee from the fee service; category Wassla fee |
| Any other biller | Yes, if explicitly added | Verified biller; category Other; extra review on the first payment |
| Customer escrow / `HELD` | No | Never |
| Another seller or a third party | No | Never |
| Card payment or 3-D Secure | No | Never by the agent |
| Refund, release or chargeback | No | Never by the agent |
| Crypto, gambling, cash-like | No | Blocked categories |

**Amount source of truth:** the biller API or the supplier invoice. The model’s reading of an amount is never the source. If the model and the bill disagree, the payment blocks and asks for a step-up.

**Currency:** if the bill currency differs from the source currency, the agent gets a live quote; the payment may proceed only if the mandate allows that currency and the quote is within the cap `[CONFIRM]`.

## 4. Agent tools

| Tool | Effect | Confirmation | Rule |
|---|---|---|---|
| `read_mandate` | read | no | The active mandate and its version |
| `list_billers` | read | no | Billers in the mandate, masked references |
| `read_bill` | read | no | One bill, amount and due date from the biller source |
| `list_bills` | read | no | Upcoming and overdue bills for the seller |
| `read_payment_history` | read | no | The seller’s own bill-payment history |
| `read_wallet_available` | read | no | `AVAILABLE` only; never `HELD` |
| `execute_bill_payment` | money | **no per-payment confirmation in A4** | Only when every policy check passes; creates a proposal only when an exception is needed |
| `schedule_bill_payment` | money | no in A4 | A future payment inside the mandate and its expiry |
| `cancel_scheduled_payment` | money | no | Only the seller’s own scheduled payment |
| `transfer_to_own_rib` | money | no in A4 | Verified RIB, same name, inside the mandate |
| `settle_wassla_fee` | money | no in A4 | Deterministic fee only |
| `propose_biller_change` | write | **yes** | Proposes adding or changing a biller; the seller confirms on a screen |

Not in the registry for any agent: `release_funds`, `refund_payment`, `approve_card_payment`, `set_kyc_level`, `send_message`, `decide_dispute`, any card secret, any direct database read.

## 5. Policy checks

The policy engine runs before execution and again inside the partner call. It stops at the first failure.

| Order | Check | Failure |
|---|---|---|
| 1 | Global or seller kill switch | Block |
| 2 | Mandate exists, is `ACTIVE`, not expired, version current | Block |
| 3 | Biller is in the mandate and verified | Step-up or block |
| 4 | Category is allowed | Block |
| 5 | Source is `AVAILABLE` and has enough balance | Block |
| 6 | Currency and FX quote valid | Block or step-up |
| 7 | Per-payment, daily and monthly caps | Step-up or block |
| 8 | Max payments per day and velocity | Block |
| 9 | Duplicate invoice, biller reference or idempotency key | Return the first result or block |
| 10 | Amount matches the biller source or invoice | Step-up or block |
| 11 | Risk and fraud rules; KYC level; frozen account | Block |
| 12 | Partner available and biller reachable | Retry or pending |
| 13 | First payment to this biller | Step-up `[PROPOSED]` |
| 14 | Amount above the step-up threshold, unusual hour or anomaly | Step-up |
| 15 | Policy engine or validator error | Fail closed |

**Step-up** means biometric or OTP on the user’s device, with the exact biller and amount shown. The model cannot approve it.

## 6. Reading from the application

| Data | Read | Limit |
|---|---|---|
| Orders, status and deadlines | Yes | The seller’s own orders |
| Wallet balances and payment history | Yes | `AVAILABLE` and `HELD` labels; never another seller |
| Books, customers and suppliers | Yes | The seller’s own records; names aliased in the prompt where possible |
| Mandates and bills | Yes | The seller’s own only |
| Scores and readiness | Yes | Read-only; no financing promise |
| KYC status | Yes | Level and limit only; not the ID images |
| Card details | No | Never |
| Another seller or buyer | No | Never |
| Secrets, OTP, full RIB, ID number | No | Redacted before the model; never stored |

Every read is through a fixed tool, scoped to the acting seller, and audited. The agent does not query the database directly.

## 7. Autonomous execution flow

```mermaid
sequenceDiagram
  autonumber
  participant A as Agent
  participant B as Biller / invoice source
  participant P as Policy engine
  participant M as Mandate
  participant L as Ledger and partner adapter
  participant U as Audit and notifications

  A->>M: Read active mandate and version
  A->>B: Read bill or invoice amount and due date
  A->>P: Check biller, category, source, caps, velocity, duplicate, risk
  alt every check passes and no exception
    P-->>A: Allow autonomous execution
    A->>L: Execute once with idempotency key
    L-->>A: Paid / pending / declined
    A->>U: Audit and send receipt
  else exception
    P-->>A: Step-up required or block
    A->>U: Notify the seller with exact biller and amount
    Note over A: Nothing moves until the seller steps up
  end
```

1. The agent reads the mandate and the bill.
2. It derives the biller, amount, currency and due date from the biller source, never from the model.
3. The policy engine checks the list in section 5.
4. If in-mandate and no exception, the agent calls the partner adapter with an idempotency key.
5. The ledger posts from `AVAILABLE` with a bill-payment posting defined with P1 `[CONFIRM]`.
6. The event `bill.paid` or `bill.payment_pending` is written, audited and notified.
7. If an exception, a step-up proposal is created; no money moves until the seller approves.
8. If a check fails, the payment is blocked and the seller sees a neutral reason and the safe next step.

## 8. Limits and step-up

| Situation | Result |
|---|---|
| In mandate, below caps, no exception | Autonomous execution, no per-payment tap |
| Amount above the per-payment cap but below daily cap | Step-up |
| Daily or monthly cap reached | Block until the next period or a mandate update |
| New biller | Step-up for the first payment |
| Bill amount changed since the last reading | Step-up |
| Duplicate invoice or reference | One payment only; block the duplicate |
| Unusual hour, location or velocity | Step-up or block |
| Risk hit, freeze, KYC downgrade | Block |
| Partner unavailable | Pending; retry; no double payment |
| Mandate revoked or expired | Block |
| Kill switch on | Block |

## 9. Kill switch, audit and notifications

- **Kill switch:** global, per seller and per biller category. It stops new agent payments at once; in-flight payments follow the partner rule `[CONFIRM]`.
- **Audit:** actor (agent), agent name, model version, prompt version, mandate version, biller, amount, currency, policy result, partner reference, idempotency key, outcome and timestamp. Reads are audited separately.
- **Notification:** every autonomous payment sends a receipt with biller, amount, source and remaining cap. Every step-up sends a clear request. Every block sends a neutral explanation, never the risk reason.
- **User control:** the seller can pause autonomy, lower caps, revoke the mandate, remove a biller or turn on “ask me every time” (A2) at any moment.

## 10. Failure modes

| Case | Behaviour | Recovery |
|---|---|---|
| Partner timeout after send | Keep the payment `PENDING`; do not retry blindly | Reconcile with the partner; one effect only |
| Duplicate bill or invoice | Block the second; return the first reference | Seller sees one receipt |
| Biller amount changed | Step-up with the new amount | Seller approves or cancels |
| Biller account changed | Block; require a mandate update | Seller verifies the biller again |
| Mandate expired | Block; ask to renew with step-up | Renew and retry |
| Insufficient `AVAILABLE` | Block; no partial payment | Top up or lower the bill |
| Risk or freeze | Block; neutral message | Ops review |
| Model unavailable | Manual bill-payment screen; no autonomous attempt | Typed/manual flow |
| Prompt injection in a bill | Ignore; use biller source amount; log | Review the biller |
| Wrong biller paid | Stop autonomy, open an incident; partner reversal if possible `[CONFIRM]` | Ops and partner |
| Notification failure | Payment still stands; in-app receipt remains | Retry notification |
| Duplicate scheduled payment | One schedule; dedupe by invoice and date | Cancel the duplicate |

## 11. Demo simulation

The demo must show autonomy without real money:

1. A sandbox biller catalog with a fake water bill, a fake supplier invoice and a fake Wassla fee.
2. A seeded mandate with one biller, a cap and an expiry.
3. The agent reads the bill, checks the mandate and pays autonomously; the audit and receipt appear.
4. A second bill above the step-up threshold triggers a step-up, not a payment.
5. The control panel can revoke the mandate or hit the kill switch.
6. Every screen and receipt carries the **Simulation** mark; the bank is named “Simulated bank”.
7. The honest-claims checklist says “autonomous bill payment is simulated; real money is not enabled”.

## 12. Legal and partner gates

| Gate | Question | Owner |
|---|---|---|
| Partner authority | May Wassla initiate bill payments and own-bank transfers from `AVAILABLE`? | P1 |
| Agent authority | What does the mandate have to say, and is it enforceable? | P2 |
| Biller catalog | Partner, licensed aggregator, or seller-entered? | P1 |
| AML / KYC | What monitoring and limits apply to agent payments? | P2 |
| Liability | Who bears a wrong payment made under a valid mandate? | P1/P2 |
| Receipts | What receipt and evidence does the partner require? | P1 |
| Data | What biller and invoice data may the agent read and send to a model? | P2 |
| Consumer | What disclosure does the seller need before enabling A4? | P2 |

Real-money execution is `[CONFIRM]` and must be recorded in the decision closure register (`DC-20` proposed).

## 13. Acceptance tests

| # | Test |
|---|---|
| 1 | Without a mandate, no agent payment is possible |
| 2 | An in-mandate payment executes once without a per-payment confirmation and writes one audit entry |
| 3 | A biller outside the mandate triggers a step-up or a block |
| 4 | An amount above the cap triggers a step-up |
| 5 | The first payment to a new biller triggers a step-up |
| 6 | A revoked or expired mandate blocks every payment |
| 7 | The kill switch blocks every agent payment |
| 8 | A duplicate invoice produces one payment |
| 9 | A partner timeout leaves one pending payment and no duplicate |
| 10 | The agent can read only the seller’s own data |
| 11 | `HELD` and customer escrow are untouched |
| 12 | A prompt-injected bill cannot change the biller or amount |
| 13 | Every autonomous payment sends a receipt |
| 14 | Model-down offers the manual bill-payment screen |
| 15 | The demo shows the simulation mark on every payment surface |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-AUT-01 | Autonomy levels A0–A4; A4 is autonomous only inside a mandate | Table | Makes autonomy testable |
| BR-AUT-02 | No agent payment without an active mandate and a passing policy check | Absolute | Authority and safety |
| BR-AUT-03 | The agent cannot add a biller, raise a cap, change the source or extend expiry | Absolute | Prevents escalation |
| BR-AUT-04 | Any biller is allowed only after the seller explicitly adds and verifies it | Rule | “Any biller” with a bounded payee list |
| BR-AUT-05 | Reads are scoped to the seller’s own data and go through fixed tools | Rule | Privacy |
| BR-AUT-06 | A global and per-seller kill switch stops agent payments at once | Rule | Incident control |
| BR-AUT-07 | Every read, execution, block and exception is audited with mandate, model and prompt versions | Rule | Evidence |
| BR-AUT-08 | Exceptions require step-up, never a model decision | Rule | Human authority |
| BR-AUT-09 | Agents never touch `HELD`, escrow, cards, 3-D Secure, refunds or releases | Absolute | Money safety |
| BR-AUT-10 | Real-money A4 is disabled until partner, legal and regulatory rows are answered | Absolute | Compliance gate |
| BR-BIL-01 | Allowed payments: utilities, supplier invoices, own-bank transfers, Wassla fees, verified other billers | List | Product scope |
| BR-BIL-02 | The source is `AVAILABLE` only | Absolute | Protects buyer funds |
| BR-BIL-03 | Per-payment, daily and monthly caps plus a daily payment count are required | Rule | Blast radius |
| BR-BIL-04 | The first payment to a biller and any amount above the threshold require step-up | Rule | Fraud control |
| BR-BIL-05 | The amount comes from the biller source or invoice, not the model | Absolute | Prevents misread amounts |
| BR-BIL-06 | Duplicate invoices and idempotency keys produce one payment | Rule | Prevents double pay |
| BR-BIL-07 | A changed biller account or amount blocks until the seller approves | Rule | Prevents redirection |
| BR-BIL-08 | Every payment sends a receipt and updates the remaining caps | Rule | Transparency |
| BR-BIL-09 | A failed or pending partner call is reconciled; no blind retry | Rule | Money safety |
| BR-BIL-10 | The mandate can be paused, lowered or revoked instantly | Rule | User control |
| BR-BIL-11 | Bill-payment records follow the financial retention schedule | Rule | Audit |
| BR-BIL-12 | The demo and pitch label autonomous bill payment as simulated | Rule | Honest claims |

## Open questions

1. Does the partner allow autonomous initiation, or does it require a per-payment bank challenge?
2. Is “any biller” acceptable, or must the biller come from a verified catalog?
3. What default caps and step-up thresholds should the pilot use?
4. Does the first payment to a new biller always require step-up?
5. How is a supplier invoice matched to a Books entry, and what happens on a partial payment?
6. Which biller data may be sent to the model, and where is it processed?
7. Who bears a wrong payment made under a valid mandate?
8. Is a scheduled payment still A4, or does every schedule require a confirmation?
9. Does the demo show a simulated biller catalog or a real sandbox biller?
10. Which regulatory row and decision register entry close real-money A4?
