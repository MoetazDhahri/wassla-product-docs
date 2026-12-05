# Backend-First Launch Plan

**Purpose:** define the order in which the team builds the backend, the exact tickets that must pass at each gate, what frontend and AI work is allowed in parallel, and what “backend is ready” means before screens or agents depend on it.
**Owner:** P2 (Trust & Platform)
**Related:** [START HERE](START-HERE.md) · [Five-person roster](01-five-person-roster.md) · [First two weeks ticket board](03-first-two-weeks-ticket-board.md) · [AI agents plan](04-ai-agents-implementation-plan.md) · [Dependency map](00-dependency-map.md) · [P1 backlog](p1-money-backlog.md) · [P2 backlog](p2-trust-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md) · [API and events](../02-architecture/05-api-and-events.md) · [Testing and quality](../02-architecture/10-testing-and-quality.md)

---

> **Status:** `[PROPOSED]` execution order. It does not change feature scope; it changes sequence. Ticket IDs are the existing backlog IDs, so the team works from one board.

## 1. Start rule

**Backend first means:** contract, schema, money, trust and read models before business screens and agents.

| Allowed now | Not allowed now |
|---|---|
| OpenAPI, mock server, generated client | A screen calling an undocumented endpoint |
| Migrations, schema, seeds | Direct table access from a client |
| Money type, ledger, orders, partner adapter | A release or refund without a balanced posting |
| Auth, limits, KYC, audit, ops API | Real users or real money |
| Fee, FX and link domain functions | AI agents with money tools |
| Notification and chat skeletons | A marketplace, cards, scores, Academy |
| Design tokens and shell against the mock | Polished seller or buyer flows |

## 2. Phases and gates

### B0 — Contract and foundation (days 1–2)

| Work | Ticket IDs | Owner |
|---|---|---|
| Monorepo, CI, secrets and environments | `P2-001`, `P2-002`, `P2-005` | Chochane |
| OpenAPI v0, mock, generated client | `P2-003`, `P2-004` | Chochane |
| PostgreSQL, Redis, queues and migrations | `P2-007` | Chochane |
| Money type, state table, adapter stub, clock | `P1-001`, `P1-002`, `P1-003`, `P1-004` | Khalil |
| Order and checkout contract entries | `P1-005` | Khalil |
| Fee, FX and property tests | `P4-001`, `P4-002`, `P4-003` | Hadyl |
| Link, notification and read-model contracts | `P4-004`, `P4-005`, `P4-006` | Hadyl |
| Design tokens and i18n foundation | `P3-001`, `P3-004` | Hajer |
| AI benchmark and platform scaffold | `P4-014`, `P4-022` start | Moetaz |

**Gate B0 exit evidence:**

- [ ] A fresh clone installs, migrates and builds with the documented commands.
- [ ] OpenAPI lints clean; the mock serves every documented endpoint with examples.
- [ ] The generated client is published for the clients.
- [ ] `computeFee(8000)` returns `320`; `quoteFx` returns a valid quote.
- [ ] Money type rejects mixed currencies and floats.
- [ ] CI runs lint, typecheck, unit tests and contract checks.
- [ ] No secret is in the repository; each environment has its own keys.
- [ ] No client has built a screen on a guessed endpoint.

### B1 — Money core (days 3–7)

| Work | Ticket IDs | Owner |
|---|---|---|
| Ledger schema and chart of accounts | `P1-006` | Khalil |
| Idempotency | `P1-007` | Khalil |
| Outbox and event publisher | `P1-008` | Khalil |
| Order creation and state transitions | `P1-009` | Khalil |
| Checkout API | `P1-010` | Khalil |
| Sandbox card payment | `P1-011` | Khalil |
| Escrow hold | `P1-012` | Khalil |
| Link and payment timers | `P1-013` | Khalil |
| Shipped and delivery signals | `P1-014`, `P1-015` | Khalil |
| Confirmation and release posting | `P1-016` | Khalil |
| Event log enforcement | `P1-017` | Khalil |
| Webhook verification | `P1-018` | Khalil |
| Simulation flag | `P1-019` | Khalil |
| Domain events | `P1-020` | Khalil |
| Thin-slice end-to-end test | `P1-021` | Khalil |
| Link API and validation | `P4-007`, `P4-008` | Hadyl |
| Notification skeleton, channels and triggers | `P4-005`, `P4-010`, `P4-011` | Hadyl |
| Transaction and dashboard read models | `P4-012`, `P4-013` | Hadyl |
| OTP, sessions, access control, profile | `P2-009`, `P2-010`, `P2-011`, `P2-012` | Chochane |
| KYC L0/L1 and document storage | `P2-013`, `P2-014` | Chochane |
| Limits and risk stub | `P2-015` | Chochane |
| Logging, tracing and audit log | `P2-006`, `P2-008` | Chochane |

**Gate B1 exit evidence:**

- [ ] One sandbox order completes `CREATED → PAID_HELD → SHIPPED → CONFIRMED → RELEASED`.
- [ ] The ledger sums to zero per currency; seller net is exactly €76.80 on an €80 order.
- [ ] A duplicate payment request or webhook creates no duplicate order or posting.
- [ ] A release without `CONFIRMED` is refused with a typed error.
- [ ] An expired link and an abandoned payment timer fire exactly once after a worker restart.
- [ ] `order.released` contains enough data for Books and Passport.
- [ ] The end-to-end test runs in CI in under 5 minutes.

### B2 — Trust core (days 6–12)

| Work | Ticket IDs | Owner |
|---|---|---|
| KYC review queue and L2/L3 | `P2-019`, `P2-020`, `P2-021` | Chochane |
| Limits on every flow | `P2-022` | Chochane |
| Minimal dispute and freeze | `P2-023`, `P2-024` | Chochane |
| Ops order queue and audit | `P2-017`, `P2-025` | Chochane + Moetaz |
| Sandbox deploy and monitoring | `P2-018`, `P2-028` | Chochane |
| Shipping timers, refunds, payouts | `P1-022`–`P1-028` | Khalil |
| Carrier tracking | `P4-016` | Hadyl |
| Complete Must notification catalog and fallback | `P4-017`, `P4-018` | Hadyl |
| History filters and receipt data | `P4-019` | Hadyl |
| Fee/FX preview | `P4-015`, `P4-020` | Hadyl |
| Seller KYC, limits, withdraw and dispute screens | `P3-021`–`P3-028` | Hajer |
| Buyer dispute and receipt screens | `P3-016`, `P3-030`, `P3-035` | Moetaz |
| Ops console shell | `P2-016` | Moetaz |

**Gate B2 exit evidence:**

- [ ] A dispute freezes release and an Ops decision is audited.
- [ ] A refund is posted once; the fee is zero on a full refund.
- [ ] A payout is posted once and a returned payout is recovered.
- [ ] KYC approval changes the level and the limits.
- [ ] The ops console shows queues, an order timeline and an audit entry.
- [ ] Every Must notification has a template in three languages.
- [ ] The sandbox deploy is automatic from `main`.

### B3 — Business core (days 10–16)

| Work | Ticket IDs | Owner |
|---|---|---|
| Books entries and categories | `P4-028` | Hadyl |
| Automatic entries from release | `P4-030` | Hadyl |
| Inventory and customer ledger | `P4-037` | Hadyl |
| Passport backend | `P4-039` | Hadyl |
| Wallet backend | `P1-038`–`P1-045`, `P1-048`, `P1-049` | Khalil |
| Public API and webhooks | `P2-040` | Chochane |
| Chargebacks and reserve | `P1-046`, `P1-047` | Khalil |
| Documents vault (`S-22`, ticket gap — add before starting) | No dedicated ticket in the P2 backlog | Chochane |
| Linked accounts (`S-21`, ticket gap — add before starting) | No dedicated ticket in the P1 coverage table | Khalil |

**Gate B3 exit evidence:**

- [ ] A released order creates one grade-3 income entry and one fee entry, idempotently.
- [ ] The wallet balance equals the ledger postings.
- [ ] Passport refuses to generate below 8 weeks or 30 transactions.
- [ ] A webhook replay is rejected.
- [ ] Books and wallet totals agree to the cent.

### B4 — AI agents and client finish

Starts only after B1 and B3 read models are green. See [AI agents implementation plan](04-ai-agents-implementation-plan.md).

| Work | Ticket IDs | Owner |
|---|---|---|
| AI platform, tools and evaluation harness | `P4-022`, `P4-023`, `P4-024` | Moetaz + Hajer |
| Voice pipeline and screens | `P4-031`, `P4-032`, `P4-033` | Moetaz + Hajer |
| Assistant | `P4-034`, `P4-035`, `P4-036` | Moetaz + Hajer |
| Collections | `P4-041`, `P4-042` | Moetaz + Hajer |
| Dispute helper and KYC pre-check | `P4-043`, `P4-044` | Hajer + Moetaz |
| Evaluation and safety review | `P4-061`, `P4-062`, `P4-065` | Moetaz + Hajer + Chochane |

## 3. Ten-day sequence

| Day | Primary outcome | Owner |
|---|---|---|
| 1 | Monorepo, CI, DB, OpenAPI draft, money type, fee/FX functions | All |
| 2 | Spec v0, mock and client; ledger schema; link schema; AI benchmark started | Chochane gate |
| 3 | Ledger, idempotency, outbox; OTP and sessions; link API; shell | Khalil, Chochane, Hadyl, Hajer |
| 4 | Orders, checkout API; KYC storage; notifications; buyer checkout against mock | Khalil, Chochane, Hadyl, Moetaz |
| 5 | Sandbox payment and hold; limits; read models; seller link screens | Khalil, Chochane, Hadyl, Hajer |
| 6 | Release posting; dispute freeze; shipping proof; AI tools and eval harness | Khalil, Chochane, Hadyl, Moetaz |
| 7 | Thin slice green end to end; ops queue; notifications complete | All |
| 8 | Refunds, payouts, timers; KYC review; Books entries; AI confirmation UX | Khalil, Chochane, Hadyl, Hajer |
| 9 | Wallet start; disputes; fee/FX preview; buyer dispute UI | Khalil, Chochane, Hadyl, Moetaz |
| 10 | Trust core checkpoint; Books/wallet integration; first AI eval run | All |

Day numbers are planning only; the gates matter more than the dates.

## 4. What frontend does while backend is first

| Allowed | Ticket examples |
|---|---|
| Design tokens, components, shell, i18n/RTL | `P3-001`–`P3-005`, `P3-047` |
| Screens against the mock only | `P3-007`–`P3-018` |
| Buyer checkout layout, no real payment | `P3-012`, `P3-013` |
| Ops console layout, no decisions | `P2-016` |
| Confirmation pattern for future AI | Design spec, no agent call |

**Not allowed:** inventing API fields, wiring to a local stub that differs from OpenAPI, or building wallet, cards, scores or Academy before their backend exists.

## 5. What AI does while backend is first

| Allowed | Not allowed |
|---|---|
| `P4-014` Darija benchmark | Agent with a money tool |
| `P4-022` provider abstraction, prompts and audit hooks | Agent reading tables directly |
| `P4-023` tool registry and confirmation gate | A draft saved without confirmation |
| `P4-024` evaluation harness and golden set | Assistant, Collections or helpers wired to incomplete read models |
| Prompt-injection and red-team set | Any decision by a model |

## 6. Definition of backend done

A backend ticket is done only when:

1. The endpoint is in OpenAPI, or the internal function is typed and tested.
2. The migration exists, runs from zero, and is backward compatible for one release.
3. The happy path and at least one failure path are tested.
4. Money changes have a property or ledger test proving balance and idempotency.
5. Every state change writes one immutable event and an audit entry where required.
6. Logs carry a request ID and no personal data.
7. The sandbox seed produces the demo scenario.
8. The reviewer can run the test locally with one command.
9. The docs and the decision register are updated if a decision changed.

## 7. Blockers and escalation

| Blocker | First action | Owner |
|---|---|---|
| OpenAPI late | Stop new endpoints; pair with Chochane | P2 |
| Migration conflict | Khalil decides the order; rebase and re-run from zero | P1 |
| Partner sandbox unavailable | Use the adapter stub; do not fake a real result | P1 |
| Legal answer missing | Keep the default and mark it simulated; no real money | P2 |
| A ticket grows past L | Split it the same day; update the board | Ticket owner |
| A Must is red at day 7 | Stop Shoulds; all hands on the Must | P3 |
| AI eval fails | Disable the agent; manual path stays | P4 |

## Open questions

1. Is day 7 the hard thin-slice checkpoint, or does the team extend to day 10?
2. Does Chochane own the entire P2 backlog, including the ops UI, or does Moetaz take the UI from day 2?
3. Is `P2-007` PostgreSQL 16 or 17? The BOM says 17; the backlog says 16. This must be fixed before migrations.
4. Does the partner sandbox return a usable payment result by day 5, or is the stub the only path for the demo?
5. Is Hadyl’s fee/FX work on the critical path early enough, or should Khalil own the pure functions temporarily?
6. Is an AI benchmark realistic in week 1 while the team is backend-first?
7. What is the exact demo seed: one seller, one buyer, one link, one order, one dispute?
8. Who runs the day-7 end-to-end test, and who signs the gate?
