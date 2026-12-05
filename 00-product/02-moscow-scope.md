# MoSCoW Scope

Final scope for the hackathon demo and first pilot. Every feature has an **ID**, a **backend owner**, a **UI owner**, and a **size** (S ≈ 1.5 days, M ≈ 3.5 days, L ≈ 6 days, XL ≈ 9 days of one person; these are estimates `[PROPOSED]` to be calibrated after the first week).

**Owners:** `P1` Money · `P2` Trust · `P3` Experience · `P4` Business & Intelligence. See `03-team-and-work-split.md`.

**Principle:** *Must* is the common fintech core that nearly every payment app has, plus the single guarantee that makes Wassla different (escrow) and the conversation that makes a cross-border sale possible (chat). *Should* adds the features that make it a complete financial app. *Could* is only built if *Should* is finished and stable.

**Revision note (this version):** added buyer–seller chat (M-31, S-23, S-24, C-19, C-20) and the capabilities of the earlier SmartBiz report that were missing (S-17 to S-22, C-15 to C-18, C-21). The full mapping is in `05-smartbiz-coverage-matrix.md`.

---

## MUST — the product does not exist without these

| ID | Feature | Backend | UI | Size |
|---|---|---|---|---|
| M-01 | Sign-up and login with phone number and OTP | P2 | P3 | M |
| M-02 | Seller profile and settings | P2 | P3 | S |
| M-03 | Identity verification (KYC) levels L0–L3 with document and selfie capture | P2 | P3 | L |
| M-04 | Limits per verification level, enforced on every flow | P2 | P3 | S |
| M-05 | Payment link creation (product, price, shipping, countries, expiry) | P4 | P3 | M |
| M-06 | Link sharing: URL, QR code, WhatsApp button, rich link preview | — | P3 | S |
| M-07 | Buyer checkout web page in Arabic, French, English; no account needed | P1 | P3 | L |
| M-08 | Card payment on the partner's hosted page | P1 | P3 | M |
| M-09 | Escrow hold: paid money stays protected at the partner | P1 | — | L |
| M-10 | Order state machine with timers | P1 | — | L |
| M-11 | Shipping entry: carrier, tracking number, parcel and receipt photo | P4 | P3 | M |
| M-12 | Buyer actions: "It arrived" and "I have a problem" | P1 | P3 | S |
| M-13 | Release, automatic release, automatic refund rules | P1 | — | M |
| M-14 | Fee engine (4%, rounding, minimum) | P4 | — | S |
| M-15 | Currency handling: buyer pays EUR, seller chooses EUR or TND, exchange rate shown before release | P4 | P3 | M |
| M-16 | Payout to the seller's bank account (RIB) | P1 | P3 | M |
| M-17 | Refunds: full and partial | P1 | P3 | M |
| M-18 | Transaction history, status tracking, receipts | P4 | P3 | M |
| M-19 | Seller dashboard: money held, money released, in transit, orders | P4 | P3 | M |
| M-20 | Notification service: push, SMS and email in the Must; the WhatsApp channel is switched on once a provider and its message policy are confirmed (until then SMS and email are the fallback) | P4 | P3 | M |
| M-21 | Security baseline: OTP rules, encryption, access control, audit log, secrets | P2 | — | M |
| M-22 | Ops back office: order queue, seller verification, dispute queue | P2 | P2 | L |
| M-23 | Partner bank adapter, sandbox bank, accelerated clock | P1 | — | L |
| M-24 | Immutable order event log | P1 | — | S |
| M-25 | Minimal dispute: buyer opens a dispute and the release is frozen | P2 | P3 | M |
| M-26 | "Simulation" banner and environment switch on every screen | P1 | P3 | S |
| M-27 | Double-entry ledger core (including the `HELD` and `AVAILABLE` accounts that escrow needs) and idempotency on every state-changing request | P1 | — | L |
| M-28 | CI/CD, environments, logging and monitoring baseline | P2 | — | M |
| M-29 | Design system and app shell: navigation, theming, i18n, right-to-left | — | P3 | L |
| M-30 | API contract (OpenAPI), mock server and generated client | P2 | P3 | M |
| M-31 | **Buyer–seller chat** on the payment link (before purchase) and on the order (after payment): text, photos, automatic order-event messages, report and block. Rules in `../01-business-logic/14-buyer-seller-chat.md`. | P4 | P3 | L |

**Must total:** 31 features: 9 L, 15 M, 7 S, about 117 person-days of one person.

---

## SHOULD — makes it a complete financial app

| ID | Feature | Backend | UI | Size |
|---|---|---|---|---|
| S-01 | PDF invoice and receipt containing the payment link | P4 | P3 | M |
| S-02 | **Wassla Books:** income and expense bookkeeping with the full activity timeline | P4 | P4 | M |
| S-03 | Fraud and risk rules engine | P2 | P2 | L |
| S-04 | Full dispute workflow: evidence (including the chat transcript), seller response, decision table, appeal, penalties | P2 | P3 | L |
| S-05 | Webhooks and public API with keys | P2 | — | M |
| S-06 | Voice input in darija (speech-to-text) | P4 | P4 | L |
| S-07 | Products, raw materials, inventory and customer ledger | P4 | P4 | M |
| S-08 | **Wassla Wallet** (the user-facing wallet): balances view, top-up, withdrawal, statements. The `HELD` and `AVAILABLE` ledger accounts it shows already exist from M-27. | P1 | P3 | XL |
| S-09 | AI Seller Assistant: create links, log sales, production and expenses, answer questions about the seller's own numbers, explain fees, status and financial concepts | P4 | P4 | L |
| S-10 | AI Collections agent (payment reminders) | P4 | P4 | M |
| S-11 | AI Dispute helper (evidence and chat summary and recommendation for ops) | P4 | P2 | M |
| S-12 | AI KYC pre-check (document quality and consistency for ops) | P4 | P2 | M |
| S-13 | **Wassla Passport:** automatic record from released orders and PDF export | P1 | P4 | M |
| S-14 | Biometric login and device binding | P2 | P3 | M |
| S-15 | Offline queue for ledger and voice entries | P4 | P3 | M |
| S-16 | Chargeback handling and reserve logic | P1 | P2 | M |
| S-17 | **Business profile and sector modes:** artisan, farmer or producer, trader, service provider; each mode adapts fields, categories and dashboard cards | P4 | P3 | M |
| S-18 | **Reports and analytics:** estimated result (income minus expenses) with its disclaimer, sales trend, expense analysis by period and category | P4 | P4 | M |
| S-19 | **Cost and pricing calculator:** raw-material cost, cost of production, suggested price and margin | P4 | P3 | M |
| S-20 | **Smart alerts and tips:** expenses rising, activity falling, best-selling products, margin ideas | P4 | P3 | M |
| S-21 | **Linked accounts (simulated):** connect a test e-wallet with consent and import its transactions as provider-verified entries | P1 | P3 | M |
| S-22 | **Supporting documents vault:** upload and attach invoices, photos and certificates to entries and to the Passport | P2 | P3 | M |
| S-23 | Chat voice notes: record in darija, send, optional transcript | P4 | P3 | M |
| S-24 | Chat safety filter (off-platform payment and personal-data detection, warnings) and Ops chat review | P2 | P2 | M |

**Should total:** 24 features, about 100 person-days.

---

## COULD — only after every Should is stable

| ID | Feature | Backend | UI | Size |
|---|---|---|---|---|
| C-01 | **Wassla Card:** virtual card issued by the partner under the brand, freeze and limits | P1 | P3 | XL |
| C-02 | Business account with multiple users and roles | P2 | P3 | M |
| C-03 | Exports and monthly statements | P4 | P3 | S |
| C-04 | QR payment at a point of sale | P1 | P3 | M |
| C-05 | In-app help and ticketing | P2 | P3 | S |
| C-06 | Consent-based sharing of the seller's file with a bank or lender | P4 | P4 | M |
| C-07 | Business Health Score with explanation (seasonality-aware) | P4 | P4 | M |
| C-08 | Financing Readiness Score with improvement plan (seasonality-aware) | P4 | P4 | M |
| C-09 | Academy: 3-minute darija lessons chosen by weakest score | P4 | P4 | M |
| C-10 | Growth tools: comparison, goals, stock planning | P4 | P4 | M |
| C-11 | AI cash-flow forecaster | P4 | P4 | M |
| C-12 | AI financing-readiness coach | P4 | P4 | S |
| C-13 | Card wallet-pay tokenization (Apple Pay, Google Pay) | P1 | P3 | M |
| C-14 | Financing cards and monthly-payment simulator ("not an offer") | P4 | P4 | S |
| C-15 | Real e-wallet integrations (needs the provider's API and a written agreement) | P1 | P3 | L |
| C-16 | **Credit Readiness Report (PDF):** activity presentation, history, supporting documents and the missing-items list; the seller chooses what to include | P4 | P4 | M |
| C-17 | Plans: Free and Plus subscription (advanced analytics, personalised tips, detailed reports, more storage) | P2 | P3 | M |
| C-18 | Production and harvest tracking: crops or products, quantities produced and sold, season | P4 | P4 | M |
| C-19 | AI chat helper: summarise a thread and draft a reply (never sends by itself) | P4 | P3 | S |
| C-20 | Chat translation (Tunisian Arabic ↔ French or English), labelled as machine translation | P4 | P3 | M |
| C-21 | Raw-material purchase planning | P4 | P4 | S |

**Could total:** 21 features, about 70 person-days.

---

## WON'T — explicitly out of scope this time

| Item | Reason |
|---|---|
| Marketplace | Postponed. The sales channel is the shared payment link. |
| Loans, buy-now-pay-later, any lending | No credit risk; outside the plan |
| Crypto | Banned for the public in Tunisia |
| Insurance products | Later, only via a licensed partner |
| Family money transfers (phase 2 of the plan) | Roadmap only |
| Other countries | Roadmap only |
| Legal e-invoicing | Connect to an approved provider later; do not replace it |
| Physical cards | Virtual only |
| Person-to-person wallet transfers | Avoids extra regulatory exposure in v1 |
| Group chats, public messaging, buyer-to-buyer messaging | Chat exists only between one seller and one buyer about one link or order |
| Chat attachments other than photos and voice notes (documents, video) | Limits abuse and storage |

---

## Capacity check (read this before promising a date)

Effective capacity is about **4 productive days per person per week** (the rest goes to meetings, reviews and integration), so a team of four delivers about **16 person-days per week**.

| Scope | Effort | Weeks at 16 person-days a week |
|---|---|---|
| All Musts | about 117 person-days | **about 7** |
| Musts + Shoulds | about 217 person-days | **about 14** |
| Musts + Shoulds + Coulds | about 287 person-days | **about 18** |

Consequences:
- The hackathon time box is **not known yet** `[CONFIRM]`. Whatever it is, a demo-depth build (the smallest version of each Must that still tells the story) must fit inside it. Each Must and Should gets a **demo depth** and a **pilot depth** in `../06-workstreams/` and `../08-engineering-spec/10-master-project-plan.md`. Sizes above are pilot depth.
- If the box is shorter than 7 weeks, follow the cut line below. Do not start Shoulds until the demo-depth Musts are green.
- The sizes are estimates. After week 1, measure real velocity and recompute this table.

## Cut line (when time is short)

Build in this order and stop where the time ends. Each line is a safe stopping point with a working demo.

| Stop after | You can demo |
|---|---|
| **Demo depth of M-01 … M-31** | Link → pay → held → ship → confirm → release, with chat, dashboard, ops console, notifications, simulation banner |
| + S-04, S-08, S-16 | Real dispute handling (with the chat as evidence) and a wallet with withdrawals |
| + S-06, S-09, S-02, S-17, S-18 | Darija voice creates a link and logs sales; the seamstress story (sold 180, bought 65, difference 115) |
| + S-13, S-21, S-22, S-14, S-07 | Passport PDF, a linked test wallet, documents vault, biometric login, products and inventory |
| + C-07, C-08, C-16, C-01 | The two scores, the readiness report, and the virtual card |

**Rule:** never start a *Could* while a *Must* or *Should* is red in the demo run.

---

## What changed against the original plans

| Item | Original plan(s) | Now |
|---|---|---|
| Wallet that holds funds | Rejected ("Smart Wallet"); funds stay at the partner | **Included (S-08).** A ledger view of funds held for the user at the partner in segregated accounts. See `ADR-005`. |
| Cards issued under the brand | Later, via partner bank | **Included (C-01)** as a partner-issued virtual card |
| AI agents | A voice assistant only | **Four agents in Should (S-09 to S-12), more in Could** |
| Inventory, Academy, Growth | Later phases | Inventory in Should (S-07), Academy and Growth in Could |
| Passport and scores | Differentiator | Passport in Should (S-13), scores in Could (C-07, C-08) |
| Buyer–seller chat | Not in the plan | **Must (M-31)**, with voice notes, safety filter, AI helper and translation as later items |
| SmartBiz report features (sector modes, analytics, cost calculator, alerts, linked wallets, documents vault, readiness report, plans, production tracking) | SmartBiz report | **Added** as S-17 to S-22, C-15 to C-18, C-21 |
| Marketplace | Phase 3 | Won't |

> **Consequence to keep in mind:** the wallet and cards weaken the plan's promise that "Wassla never touches the money". The accurate statement is: *client money is held by the licensed partner in segregated accounts and Wassla never holds it on its own balance sheet.* The structure is in `04-decisions/ADR-005` and `05-risk-compliance/01-regulatory-and-legal-checklist.md`. Do not announce a wallet or card to real users before a lawyer and the partner bank confirm the structure `[CONFIRM]`.
