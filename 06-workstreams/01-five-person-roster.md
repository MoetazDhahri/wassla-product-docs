# Five-Person Roster

**Purpose:** assign the five team members to the four existing workstreams, split P3 and P4 explicitly, define database ownership, review pairs, and show the Must/Should/Could load each person carries.
**Owner:** P3 (Experience), coordinator
**Related:** [START HERE](START-HERE.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Dependency map](00-dependency-map.md) · [P1 backlog](p1-money-backlog.md) · [P2 backlog](p2-trust-backlog.md) · [P3 backlog](p3-experience-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md) · [Backend-first plan](02-backend-first-launch-plan.md) · [AI agents plan](04-ai-agents-implementation-plan.md)

---

> **Status:** this is a `[PROPOSED]` addendum to the frozen `03-team-and-work-split.md`. Until the team accepts it, the four-profile file remains the canonical structure. Ticket prefixes stay `P1`–`P4`; a person may own a ticket from another prefix when the workstream is split.

Wassla is a mobile application for sellers. The buyer checkout is a web page and the ops console is internal; the AI module runs behind the app and API, not as a separate platform.

## 1. People and workstreams

| Person | Role title | Workstream | Primary backlog | Secondary |
|---|---|---|---|---|
| **Khalil** | Money & Ledger Lead | P1 Money | All `P1-*` tickets | Reviewer for fees, FX and ledger effects in P4 |
| **Chochane** | Trust & Platform Lead | P2 Trust | All `P2-*` tickets | OpenAPI owner, security reviewer, migration CI |
| **Hadyl** | Business Core Backend | P4 core | `P4-*` tickets for links, shipping, fees, FX, history, dashboard, notifications, chat backend, Books, inventory, Passport and scores data | Data owner for AI read models |
| **Hajer** | Seller Experience & Design Lead + AI UX | P3 seller + P4 AI UX | Seller `P3-*` tickets, design system, shell, i18n/RTL, seller screens; AI confirmation and voice UX | Reviewer for all seller UI; joint AI accountability |
| **Moetaz** | Buyer/Ops Frontend + AI Runtime | P3 buyer/ops + P4 AI | Buyer `P3-*` tickets, buyer chat UI, ops console UI, Books/Assistant/Passport UI; AI runtime, tools, provider calls, evaluation harness | Joint AI accountability; buyer/ops API client |

**Rule:** the ticket prefix is the backlog, not the person. P3 and P4 tickets are split by surface and layer as shown below.

## 2. Must ownership

### 2.1 Backend and domain

| Person | Must features | Ticket anchors |
|---|---|---|
| **Khalil** | M-07 API, M-08, M-09, M-10, M-12 rules, M-13, M-16, M-17, M-23, M-24, M-26 flag, M-27 | `P1-005`, `P1-006`–`P1-020`, `P1-022`–`P1-029` |
| **Chochane** | M-01, M-02, M-03, M-04, M-21, M-22 API, M-25 rules, M-28, M-30 | `P2-001`–`P2-030`, `P2-048`–`P2-056` |
| **Hadyl** | M-05, M-11, M-14, M-15, M-18, M-19, M-20, M-31 | `P4-001`–`P4-020`, `P4-026` |
| **Moetaz** | M-30 client-side use; no core Must backend | `P3-006`, AI foundation only |
| **Hajer** | M-06 and M-29 are UI-only; no core Must backend | `P3-001`–`P3-005` |

### 2.2 UI

| Person | Must UI features | Ticket anchors |
|---|---|---|
| **Hajer** | M-01–M-06, M-11, M-15–M-20 in-app, M-25 seller, M-26 seller, M-29, M-31 seller | `P3-001`–`P3-005`, `P3-008`–`P3-011`, `P3-014`, `P3-015`, `P3-017`–`P3-029`, `P3-047` |
| **Moetaz** | M-07, M-08, M-12, M-17 buyer receipt, M-20 email/push templates, M-22 ops console, M-25 buyer, M-26 buyer/ops, M-30 client, M-31 buyer | `P3-006`, `P3-007`, `P3-012`, `P3-013`, `P3-016`, `P3-030`, `P3-035`, `P2-016`, `P2-017` |

**Coverage check:** every Must has one backend/domain owner and one UI owner. M-06 and M-29 are intentionally UI-only. M-22 and M-30 are split: Chochane owns the API/contract; Moetaz owns the client and the ops console.

## 3. Should wave

| Person | Should features | Notes |
|---|---|---|
| **Khalil** | S-08 Wallet, S-13 Passport backend, S-16 Chargebacks and reserve, S-21 Linked accounts | P1’s Should load; start only after Musts are green |
| **Chochane** | S-03 Fraud rules, S-04 Disputes backend, S-05 Webhooks/public API, S-14 Biometric/device binding, S-22 Documents vault, S-24 Chat safety and Ops review | Reviews AI safety and privacy |
| **Hadyl** | S-01 Invoices, S-02 Books backend, S-07 Inventory/customer ledger, S-15 Offline queue, S-17 Sector modes, S-18 Reports, S-19 Pricing calculator, S-20 Smart alerts, S-23 Chat voice backend | Does not own AI agent behavior |
| **Hajer** | Seller UI for S-01, S-04, S-08, S-14, S-15, S-17, S-19, S-20, S-21, S-22, S-23; AI confirmation, voice UX and prompt/eval review | Joint AI accountability with Moetaz |
| **Moetaz** | AI runtime for S-06, S-09, S-10, S-11, S-12; UI for S-02, S-06, S-07, S-09, S-10, S-11, S-12, S-13, S-18; buyer and ops AI surfaces | Joint AI accountability with Hajer |

**AI split:** Moetaz is feature lead for Assistant (`S-09`), Collections (`S-10`) and the voice runtime (`S-06`). Hajer is feature lead for the Dispute helper (`S-11`), KYC pre-check (`S-12`) and voice/confirmation UX. Both sign off on every agent’s evaluation run.

## 4. Could wave

Could items are not individually claimed until every Should is stable. The claim order is:

1. Khalil: C-01, C-04, C-13, C-15.
2. Chochane: C-02, C-05, C-17.
3. Hadyl: C-03, C-06, C-07, C-08, C-09, C-10, C-14, C-16, C-18, C-21.
4. Moetaz + Hajer: C-11, C-12, C-19, C-20, with Moetaz on the runtime and Hajer on the UX and evaluation.

If a Could is cut, it is named as not built in the pitch’s honest-claims checklist.

## 5. Database ownership

| Person | Schema area | Responsibility |
|---|---|---|
| **Khalil** | `orders`, `order_events`, `ledger_accounts`, `ledger_transactions`, `ledger_postings`, `payments`, `refunds`, `payouts`, `wallets`, `cards`, `linked_accounts`, `bank_*` | **Migration gatekeeper** for the whole team; owns money invariants |
| **Chochane** | `users`, `devices`, `sessions`, `kyc_*`, `risk_*`, `disputes`, `documents`, `audit`, `ops_*`, `billing_*` | Migration CI, backup/restore, security and privacy review |
| **Hadyl** | `links`, `shipping`, `fx_quotes`, `notifications`, `notification_preferences`, `chat_*`, `books_*`, `inventory`, `customers`, `scores` | Business data and read models; provides data to agents |
| **Moetaz** | `agent_runs`, `agent_tools`, `ai_evals`, `agent_messages` | AI data with PII review by Chochane |
| **Hajer** | No core schema | Client persistence, offline queue contract, design tokens |

Rules:

1. One migration owner per schema area. No one writes to another owner’s tables without review.
2. Every migration is forward-only and tested from an empty database.
3. Khalil reviews migration order; Chochane reviews indexes, constraints and security.
4. A schema change that affects a contract updates OpenAPI in the same pull request.
5. No agent reads a table directly; it calls an allow-listed tool owned by Hadyl or Khalil.

## 6. Review pairs

| Pair | Covers |
|---|---|
| **Khalil ↔ Chochane** | Money and security; limits, risk, ledger, partner, audit |
| **Hajer ↔ Moetaz** | Seller and buyer UI; AI UX and runtime; design consistency |
| **Hadyl ↔ Khalil** | Fees, FX, Books, Passport and chat events that affect money |
| **Hadyl ↔ Chochane** | Notifications, chat safety, documents, ops read models |
| **Chochane ↔ Moetaz** | AI safety, privacy, ops console, KYC and dispute helpers |

Chochane owns the OpenAPI file. Backend owners add endpoints; clients build against the mock from day 2.

## 7. Capacity

| Scope | Effort | At 20 person-days/week (5 people × 4 productive days) |
|---|---|---|
| All Musts | ~117 person-days | About 6 weeks |
| Musts + Shoulds | ~217 person-days | About 11 weeks |
| + Coulds | ~287 person-days | About 14–15 weeks |

These are planning numbers, not commitments. The original capacity table uses 16 person-days per week for four people; the fifth person shortens the plan only if the work is actually parallelisable.

## 8. Interfaces

| Provider | Consumer | Artefact | Ready when |
|---|---|---|---|
| Chochane | Everyone | OpenAPI v0, mock, generated client | End of day 2 |
| Khalil | Hadyl, Moetaz, Hajer | Order API, order events, ledger postings | End of week 1 |
| Hadyl | Khalil, Moetaz, Hajer | `computeFee`, `quoteFx`, link and shipping APIs, read models | End of week 1 |
| Chochane | Khalil, Hadyl | `checkLimits`, `assessRisk`, audit, document storage | End of week 1 |
| Moetaz | Hajer, Chochane | AI tool contracts, proposal shape, eval harness | End of week 2 |
| Hajer | All | Design tokens, shell, confirmation pattern | End of week 1 |

## 9. What changes against the frozen team file

1. The four workstreams stay; P3 is split by seller versus buyer/ops, and P4 by core backend versus AI.
2. Feature owners are named people, not only profiles.
3. Database ownership is explicit.
4. Review pairs are expanded so the split surfaces still review each other.
5. Capacity is recalculated for five people.

If accepted, the coordinator adds a short addendum line to the frozen file rather than rewriting it.

## 10. Decisions the team must confirm

| # | Decision | Default |
|---|---|---|
| 1 | Accept the five-person split | Proposed |
| 2 | Moetaz and Hajer jointly own AI agents | Proposed |
| 3 | Hadyl does not own agent behavior, only the data they read | Proposed |
| 4 | Khalil is migration gatekeeper | Proposed |
| 5 | Moetaz owns the ops console UI; Chochane owns its API | Proposed |
| 6 | Frontend starts only against OpenAPI and the mock | Proposed |

## Open questions

1. Is the fifth person full-time for the first two weeks, or only for the Should wave?
2. Who backs up Khalil on the ledger if he is ill or unavailable?
3. Does Chochane keep the ops console UI, or is Moetaz’s ownership accepted?
4. Are AI tickets counted under P4 or under a new P5 prefix in the tracker?
5. Should the roster be merged into the frozen team file after the first week, or kept as an addendum?
6. Does anyone have a hard skill gap against their role, and what is the pairing plan to cover it?
