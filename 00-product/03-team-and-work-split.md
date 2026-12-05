# Team and Work Split (4 people)

Work is split into four workstreams, each with a clear mission, a set of features, and defined interfaces to the others. Feature IDs come from `02-moscow-scope.md`. Detailed backlogs are in `../06-workstreams/`.

> **Time box is not known yet `[CONFIRM]`.** An earlier version of this file assumed 20 working days. That did not fit the effort estimates (the Musts alone are about 117 person-days; four people deliver about 16 person-days a week, so the Musts take about 7 weeks at pilot depth). This version plans by **capacity and cut line** instead, and the day-by-day plan is produced once the hackathon date is known (`../08-engineering-spec/10-master-project-plan.md`).

## 1. The four workstreams

### P1 — Money (payments and ledger engineer)
**Mission:** make money movement correct, auditable and impossible to double-spend.

**Owns:** escrow, order state machine and timers, double-entry ledger, partner bank adapter and sandbox, payouts, refunds, wallet, chargebacks, linked-account adapters, Passport generation, virtual cards.

| Phase | Features (backend unless noted) |
|---|---|
| Must | M-07 (API side), M-08, M-09, M-10, M-12 (rules), M-13, M-16, M-17, M-23, M-24, M-26 (backend flag), M-27 |
| Should | S-08 Wallet, S-13 Passport (backend), S-16 Chargebacks and reserve, S-21 Linked accounts (simulated) |
| Could | C-01 Cards, C-04 QR POS, C-13 Tokenization, C-15 Real e-wallet integrations |

**Profile:** backend engineer, strong with transactions, concurrency and testing; comfortable with finance concepts.
**Modules:** `apps/api` modules `orders`, `ledger`, `payments`, `wallet`, `cards`, `bank-adapter`, `linked-accounts`, `passport`; `packages/domain` (state machine, money type).

### P2 — Trust (platform, identity, risk, safety and operations engineer)
**Mission:** know who is who, keep the platform and its conversations safe, and give Ops the tools to decide fairly.

**Owns:** authentication, KYC, limits, fraud rules, dispute workflow, chat safety, documents vault, ops console, audit, security baseline, API contract, public API and webhooks, CI/CD and observability, plans and billing.

| Phase | Features |
|---|---|
| Must | M-01, M-02, M-03, M-04, M-21, M-22 (with its UI), M-25, M-28, M-30 |
| Should | S-03 Fraud, S-04 Disputes, S-05 Webhooks and API, S-14 Biometric and device binding, S-22 Documents vault, S-24 Chat safety and Ops chat review (with its UI), ops UI for S-11 and S-12 |
| Could | C-02 Roles, C-05 Help desk, C-17 Plans |

**Profile:** full-stack engineer with security awareness and DevOps skill; builds the ops console (web).
**Modules:** `apps/api` modules `auth`, `kyc`, `risk`, `disputes`, `documents`, `audit`, `gateway`, `billing`; `apps/ops-console`; infrastructure and CI.

### P3 — Experience (mobile engineer and product designer)
**Mission:** a mobile app and buyer pages that feel trustworthy, fast and natural in darija, French and English.

**Owns:** design system, app shell, navigation, all seller-app screens except the Books, assistant and Passport feature modules built by P4, buyer checkout and buyer chat web, i18n and right-to-left, push integration, accessibility, simulation banner.

| Phase | Features (UI) |
|---|---|
| Must | M-29 (shell and design system), M-06, UI for M-01, M-02, M-03, M-04, M-05, M-07, M-08, M-11, M-12, M-15, M-16, M-17, M-18, M-19, M-20, M-25, M-26, M-30 (client), M-31 (chat screens, seller and buyer) |
| Should | UI for S-01, S-04, S-08, S-14, S-15, S-17, S-19, S-20, S-21, S-22, S-23 |
| Could | UI for C-01, C-02, C-03, C-04, C-05, C-13, C-15, C-17, C-19, C-20 |

**Profile:** React Native engineer with strong design sense; comfortable with right-to-left layouts.
**Modules:** `apps/mobile`, `apps/checkout-web`, `packages/ui`, `packages/design-tokens`.

### P4 — Business & Intelligence (product backend and AI engineer)
**Mission:** turn raw transactions and conversations into everyday business tools and build agents that speak darija safely.

**Owns:** payment-link domain, shipping proof, fee engine, currency and FX display, history and dashboard read models, notification service, chat, invoices, bookkeeping, inventory, analytics, alerts, scores, consent sharing, voice and AI agents, Academy and Growth, and the UI of the Books, assistant and Passport modules.

| Phase | Features |
|---|---|
| Must | M-05, M-11, M-14, M-15, M-18, M-19, M-20, **M-31 Chat** (backend and rules) |
| Should | S-01, S-02, S-06, S-07, S-09, S-10, S-11, S-12, S-15, S-17, S-18, S-19, S-20, S-23; UI for S-02, S-06, S-07, S-09, S-10, S-13, S-18 |
| Could | C-03, C-06, C-07, C-08, C-09, C-10, C-11, C-12, C-14, C-16, C-18, C-19, C-20, C-21 |

**Profile:** backend engineer with applied-AI experience (tool use, evaluation, prompt safety) and product sense.
**Modules:** `apps/api` modules `links`, `shipping`, `fees`, `fx`, `reporting`, `notifications`, `chat`, `books`, `inventory`, `scores`, `agents`; the assistant, bookkeeping and Passport feature modules inside `apps/mobile`.

## 2. Load balance (person-days at pilot depth)

Computed from the sizes in `02-moscow-scope.md`; where a feature has a backend and a UI owner, 60% is counted for backend and 40% for UI.

| Workstream | Must | Should | Must + Should | Notes |
|---|---|---|---|---|
| P1 Money | 40.7 | 11.7 | 52.4 | Heaviest Must; wallet is the biggest Should |
| P2 Trust | 24.7 | 25.0 | 49.7 | Ops console, DevOps, safety, KYC |
| P3 Experience | 33.9 | 17.2 | 51.1 | Most screens in the product |
| P4 Business & Intelligence | 17.7 | 44.2 | 61.9 | Light Must (but owns chat), heavy Should |
| **Total** | **117.0** | **98.1** | **215.1** | About 14 weeks of the whole team |

**Balancing rules**
1. If P1 or P3 falls behind on Musts, P4 helps with Must work first; P4's Shoulds shrink first.
2. P1 has the most spare Should capacity: when its Musts are green it takes over P4 Should items in this order: S-18 Reports, S-07 Inventory, S-02 Books backend.
3. Coulds go to whoever is idle, in MoSCoW order.

## 3. Interfaces between workstreams

| Provider | Consumer | What is provided | Contract |
|---|---|---|---|
| P2 | everyone | OpenAPI contract, mock server, generated TypeScript client | `packages/api-client`, available by the end of the second working day |
| P1 | P2, P3, P4 | Order lifecycle API and events; ledger posting API | `POST/GET /v1/orders…`, domain events in the outbox |
| P4 | P1 | Fee engine and FX quote functions | Pure functions in `packages/domain`: `computeFee`, `quoteFx` |
| P4 | P3 | Dashboard, history, receipts and chat read models | `GET /v1/dashboard`, `GET /v1/transactions`, chat endpoints |
| P2 | P1 | Limit checks and risk verdicts | `checkLimits(user, amount)`, `assessRisk(order)` |
| P2 | P4 | Secrets and provider accounts for notifications; chat safety rules | Notification service owned by P4; filter rules owned by P2 (S-24) |
| P4 | P2 | AI KYC and dispute helper outputs | Recommendation objects attached to review tickets |
| P3 | all | Design tokens and UI components | `packages/ui`, `packages/design-tokens` |
| P1 | P4 | Released-order events feed Books and Passport | Domain event `order.released` |
| P1 | P4 | Card spend and linked-account transactions feed Books | Domain events `card.spend.settled`, `linked.transaction.imported` |
| P1 | P4 | Order events become chat system messages | Domain events `order.*` consumed by the `chat` module |
| P2 | P4, P3 | Documents vault service (secure upload, scan, storage) | `POST /v1/documents` and signed download links |

**Contracts-first:** the OpenAPI file is the single contract. No endpoint is built before it is in the spec. P3 builds against the mock server from the second working day, so nobody waits for a real backend.

## 4. Shared ownership (everyone)

| Area | Primary | Reviewer |
|---|---|---|
| Money rules and ledger invariants | P1 | P2 |
| Security and privacy | P2 | P1 |
| Chat rules and safety | P4 (rules), P2 (filter and Ops) | each other |
| Design system and accessibility | P3 | P4 |
| AI safety and evaluations | P4 | P2 |
| Demo script and acceptance tests | P3 (script) + P1 (data) | all |
| Documentation upkeep | each owner for their folder | — |

## 5. Ways of working

- **Trunk-based development** with short branches, small pull requests, and a required review from the paired reviewer.
- **Pairs:** P1↔P2 review each other (money and security). P3↔P4 review each other (UI and data/AI).
- **Daily 15-minute stand-up**, plus a 10-minute mid-day integration check on the demo environment.
- **Twice-weekly demo** of whatever works end to end, in the sandbox.
- **Definition of Done** for any feature: acceptance criteria met, tests written, runs on the demo environment, event logged and audited where relevant, translated in ar/fr/en, simulation banner correct, docs updated.
- **Work-in-progress limit:** at most two open features per person.
- **Red-build rule:** a broken demo environment is fixed before new work begins.
- **Weekly recalibration:** every Friday, compare planned and finished person-days, update the capacity table in `02-moscow-scope.md`.

## 6. Milestones (relative to the time box T)

The milestones are expressed as shares of the time box so they work for any duration. Day numbers are filled in once the date is known.

| Milestone | Share of T | Goal | Exit criterion |
|---|---|---|---|
| **M0 Foundations** | first 10% | Monorepo, CI, OpenAPI v0, mock server, design tokens, domain package skeleton, sandbox adapter stub | Everyone can run the app against the mock; CI is green |
| **M1 Thin slice** | next 30% | Link → pay → held → ship → confirm → release, end to end in the sandbox, at demo depth | One order completes with ledger entries and notifications |
| **M2 Complete Musts** | next 25% | Minimal disputes, refunds, payouts, dashboard, KYC levels, ops console, limits, i18n, chat | All 31 Musts pass their acceptance criteria at the depth the time box allows |
| **M3 Should wave** | next 20% | Wallet, full disputes, chargebacks, voice and assistant, bookkeeping, Passport, linked test wallet, documents vault, biometric, offline queue | Demo with voice link creation and wallet withdrawal |
| **M4 Hardening and Coulds** | next 10% | Card and scores if M3 is stable; security review; AI evaluations | AI targets met; no open critical issue |
| **M5 Demo freeze** | last 5% | Rehearsals, backup video, acceptance tests three times in a row | Three clean runs on a real phone |

**Which scope fits which box** (at 16 person-days a week):

| Time box | Realistic scope |
|---|---|
| 1 week | A demo-depth thin slice only: link, pay, held, ship, confirm, release, with a mocked identity step. No Shoulds. |
| 2 to 3 weeks | The demo-depth Musts, chat included, and one Should chosen for the story (the darija voice assistant with Books is the strongest) |
| 7 weeks | All Musts at pilot depth |
| 14 weeks | Musts and Shoulds at pilot depth |

## 7. Risks to the plan itself

| Risk | Mitigation |
|---|---|
| The date is unknown, so the plan could be built to the wrong size | Ask for the date first; until then work in the cut-line order |
| P1 becomes the bottleneck | P4 builds the fee, FX, history and notifications; P2 builds limits and risk; the sandbox adapter is stubbed in week 1 |
| P4 is overloaded (62 person-days of Must and Should) | Balancing rule 2; Shoulds shrink first |
| P3 blocked by missing backend | Mock server from day 2; screens built against contracts |
| Darija speech quality is poor | Benchmark early; typed input always works as fallback (`ADR-011`) |
| Scope creep from Could items | The cut line; Coulds only when Shoulds are green |
| Legal structure for wallet and cards unresolved | Both are simulated and labelled; legal questions logged in `../05-risk-compliance` |
| One person is unavailable | Pairs review each other's code, so each area has two people who understand it |
