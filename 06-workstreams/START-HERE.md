# START HERE: Team Start Pack

**Purpose:** the one-page entry point for the five-person team. It tells you what to read, what to do first, and which document owns each decision.
**Owner:** P3 (Experience), with P2 for the backend gate
**Related:** [Five-person roster](01-five-person-roster.md) · [Backend-first launch plan](02-backend-first-launch-plan.md) · [First two weeks ticket board](03-first-two-weeks-ticket-board.md) · [AI agents implementation plan](04-ai-agents-implementation-plan.md) · [Day-one checklist](05-day-one-start-checklist.md) · [Dependency map](00-dependency-map.md)

---

> **Status:** this is a proposed addendum to the frozen team file (`00-product/03-team-and-work-split.md`). It does not replace the four workstreams; it assigns five people to them and splits P3 and P4.

## 1. The decision

| Person | Workstream | One-line mission |
|---|---|---|
| **Khalil** | P1 Money | Make the money path correct, balanced and idempotent |
| **Chochane** | P2 Trust | Own identity, limits, disputes, security, ops and the API contract |
| **Hadyl** | P4 Business core | Own links, shipping, fees, FX, notifications, chat, Books and read models |
| **Hajer** | P3 Seller + AI UX | Own the seller app, design system, i18n/RTL and agent confirmation UX |
| **Moetaz** | P3 Buyer/Ops + AI runtime | Own checkout, buyer chat, ops UI and the AI runtime |

**Product shape:** Wassla is a mobile application for sellers. The buyer pays through a web checkout; the ops console is internal. The AI agents are a module inside the app and API, not a separate platform.

**AI agents are jointly owned by Moetaz and Hajer.** Moetaz is accountable for the runtime, tools, provider calls and evaluation harness. Hajer is accountable for prompts, conversation design, confirmation UX and the golden set. Chochane reviews safety and privacy. Hadyl owns the data the agents read.

## 2. Read in this order

1. [Five-person roster](01-five-person-roster.md) — who owns what, including database boundaries.
2. [Backend-first launch plan](02-backend-first-launch-plan.md) — the order of work and the gates.
3. [First two weeks ticket board](03-first-two-weeks-ticket-board.md) — your actual tickets for the first 10 working days.
4. [AI agents implementation plan](04-ai-agents-implementation-plan.md) — Moetaz and Hajer’s agent plan.
5. [Day-one checklist](05-day-one-start-checklist.md) — setup and cadence.

## 3. Do this first

| When | Action | Owner |
|---|---|---|
| Today | Create the ticket board and paste the first-two-weeks tickets | Chochane |
| Today | Confirm the roster and the P3/P4 split with the team | P3 |
| Day 1, 09:00 | 30-minute kickoff using the day-one checklist | P2 |
| Day 2, end | OpenAPI v0, mock server and generated client published | Chochane |
| Day 2, end | Money type, state table, fee/FX functions and link schema exist | Hadyl, Khalil |
| Day 5, end | One sandbox order is paid and held, with balanced postings | Khalil |
| Day 7, end | The thin slice is green end to end | Khalil |
| Day 10, end | Trust core checkpoint; first AI evaluation run | All |

## 4. Rules the team starts with

1. **Backend first.** No screen is built on an endpoint that is not in OpenAPI.
2. **AI is Should, not Must.** Moetaz and Hajer build only the AI foundation and evaluation set until the money path is green.
3. **One ticket owner, one reviewer.** WIP limit is two open tickets per person.
4. **Khalil is migration gatekeeper.** Chochane owns the contract and security review.
5. **No agent can move money, send a message, or decide a case.**
6. **The demo is simulated.** The banner and the honest-claims checklist stay current.

## 5. What not to start yet

- Seller screens beyond the shell and the first login/link screens.
- Buyer checkout beyond the mock contract.
- The Assistant, Collections, dispute helper or KYC pre-check features.
- Wallet, cards, Passport, scores, Academy, Growth.
- Any Could item.

## Open questions

1. Is the five-person split accepted by the whole team, and does the frozen team file get an addendum or a replacement?
2. Is everyone full-time for the first two weeks?
3. Who is Khalil’s backup on the ledger if he is unavailable?
4. Does Moetaz own the ops console UI, or does Chochane keep it?
5. Are the first-two-weeks tickets exported to the team’s tracker, or kept in the markdown board?
