# @wassla/bill-payments-sim

**Purpose:** a simulation-only autonomous bill-payment engine for ADR-022: a seller mandate, deterministic policy checks, caps, step-up exceptions, a kill switch, receipts and audit — with no real partner and no real money.
**Owner:** Moetaz (AI runtime), with P1 (Money) and P2 (Trust)
**Ticket:** ADR-022 implementation — simulation phase
**Related:** [Autonomous bill payments](../../01-business-logic/15-autonomous-bill-payments.md) · [ADR-022](../../04-decisions/ADR-022-autonomous-ai-actions-and-bill-payments.md) · [ADR-010](../../04-decisions/ADR-010-ai-agent-guardrails.md) · [Wallet and ledger](../../01-business-logic/04-wallet-and-ledger-rules.md) · [AI architecture](../../02-architecture/07-ai-architecture.md) · [AI module](../ai/README.md) · [Decision closure register](../../08-engineering-spec/11-decision-closure-register.md)

---

> **Status:** `[PROPOSED]` simulation only. **No real money, no partner call, no card data, no `HELD` balance.** Real-money execution is blocked until the bank, lawyer and regulator rows are answered. The demo must show the Simulation banner on every bill-payment surface.
>
> This package is deliberately separate from `@wassla/ai`. The v1 AI module still has no money tool; this simulator is the proposed A4 path from ADR-022.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Mandate | `src/simulator.ts` | Seller creates a revocable mandate with billers, categories, source, caps, velocity and expiry |
| Policy | `src/policy.ts` | Deterministic checks for mandate, biller, category, source, caps, duplicate, amount source, risk, freeze, kill switch, first payment and step-up |
| Simulation | `src/simulator.ts` | In-memory `AVAILABLE` balance, payments, step-up records, receipts and audit |
| Tests | `test/bill-payments.test.ts` | 20 mandate, policy, step-up and audit tests |

## 2. Mandate contract

| Field | Rule |
|---|---|
| Seller | One authenticated seller |
| Source | `AVAILABLE` only |
| Currencies | EUR and/or TND |
| Billers | Explicit, verified, with a masked account reference |
| Categories | `utility`, `supplier_invoice`, `own_bank`, `wassla_fee`, `other` |
| Per-payment cap | Positive integer minor units |
| Daily and monthly caps | Positive integers, `per ≤ daily ≤ monthly` |
| Max payments per day | At least 1 |
| Step-up threshold | Non-negative integer |
| First payment | Step-up by default |
| Expiry | Required, in the future |
| Revocation | Immediate; the next payment blocks |

The agent cannot create, change, widen or re-activate a mandate. Only the seller can.

## 3. Policy checks

The engine evaluates in this order and stops at the first block.

| Check | Failure |
|---|---|
| Mandate exists, is active, belongs to the seller and is not expired | Block |
| Biller is in the mandate and verified | Block |
| Biller category is allowed | Block |
| Currency is allowed | Block |
| Amount is a positive integer | Block |
| Bill amount matches the verified biller source | Step-up |
| `AVAILABLE` covers the amount | Block |
| Risk, freeze or kill switch | Block |
| Daily cap, monthly cap or max payments per day | Block |
| Amount above the per-payment cap | Step-up |
| First payment to the biller | Step-up |
| Amount above the step-up threshold | Step-up |
| Unusual activity | Step-up |
| Every check passes | Execute |

A step-up shows the exact biller and amount; the model cannot approve it. Blocks never move money.

## 4. Step-up flow

1. `payBill` returns `step_up_required` and stores the payment; no balance changes.
2. The app shows the biller, amount, currency and reason to the seller.
3. The seller approves with biometrics or OTP.
4. `confirmStepUp` re-runs the checks with `stepUpApproved: true`. Daily, monthly, funds, risk, freeze and kill-switch checks still apply.
5. If the checks pass, the payment becomes `paid` with a receipt; otherwise it becomes `blocked`.

## 5. Audit and receipts

Every decision writes an audit entry with the actor, action, mandate, bill, payment, amount and reason. A paid payment gets a `RCPT-...` reference. The simulator has no real ledger posting; the real integration will post from `AVAILABLE` with P1 `[CONFIRM]`.

## 6. Usage

```ts
import { BillPaymentSimulator } from "@wassla/bill-payments-sim";

const sim = new BillPaymentSimulator({
  balances: { EUR: 100_000 },
  now: () => new Date()
});

const mandate = sim.createMandate({
  sellerId: "seller-1",
  currencies: ["EUR"],
  billers: [{
    id: "biller-steg",
    name: "STEG",
    category: "utility",
    accountRefMasked: "**** 1234",
    verified: true
  }],
  categories: ["utility"],
  perPaymentCapMinor: 5_000,
  dailyCapMinor: 10_000,
  monthlyCapMinor: 50_000,
  maxPaymentsPerDay: 3,
  stepUpThresholdMinor: 10_000,
  firstPaymentStepUp: true,
  expiresAt: new Date("2026-02-10")
});

const payment = sim.payBill({
  sellerId: "seller-1",
  mandateId: mandate.id,
  idempotencyKey: "bill-2026-01-001",
  bill: {
    id: "bill-1",
    sellerId: "seller-1",
    billerId: "biller-steg",
    amountMinor: 3_000,
    currency: "EUR",
    dueDate: new Date("2026-01-20"),
    invoiceRef: "STEG-01"
  }
});
```

## 7. Acceptance mapping

| Rule | Evidence |
|---|---|
| A4 executes in-mandate payments without a per-payment tap | `payBill` returns `paid` when every check passes |
| No mandate, no payment | `no mandate` block test |
| Any biller must be explicitly added and verified | Mandate validation and biller-not-in-mandate test |
| Agent cannot change the mandate | No mutation method for billers/caps; only `revokeMandate` by the seller |
| `AVAILABLE` only, never `HELD` | Balance map only has available funds |
| Caps, velocity and duplicates | Policy tests |
| Step-up on first payment, cap, threshold, changed amount, anomaly | Step-up tests |
| Kill switch and freeze | Block tests |
| One effect and audit | Idempotency, duplicate bill and audit tests |
| Real money gated | No partner, no HTTP, no production wiring; simulation only |

## 8. What is not included

- The partner adapter, ledger posting, HTTP API and NestJS module.
- The seller UI for mandate creation, step-up, receipts and kill switch.
- Real biller catalog, biller verification and invoice matching.
- Risk/KYC integration, production rate limits and cost controls.
- Real-money activation; that is `[CONFIRM]` in ADR-022.

## Open questions

1. Does the partner allow autonomous initiation, or must the seller confirm at the bank each time?
2. Which biller catalog is used: partner, licensed aggregator, or seller-entered?
3. What default caps and step-up thresholds should the pilot use?
4. Does the first payment to a biller always require step-up?
5. How is a supplier invoice matched to a Books entry?
6. Who bears a wrong payment made under a valid mandate?
7. Is a scheduled payment still A4, or does every schedule require confirmation?
8. Which regulatory row closes real-money A4?
