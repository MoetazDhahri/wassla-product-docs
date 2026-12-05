# First Two Weeks Ticket Board

**Purpose:** give each person an ordered, dependency-aware ticket queue for the first 10 working days, using the existing backlog IDs, so the team can start without re-planning.
**Owner:** P2 (Trust & Platform)
**Related:** [START HERE](START-HERE.md) · [Five-person roster](01-five-person-roster.md) · [Backend-first plan](02-backend-first-launch-plan.md) · [AI agents plan](04-ai-agents-implementation-plan.md) · [P1 backlog](p1-money-backlog.md) · [P2 backlog](p2-trust-backlog.md) · [P3 backlog](p3-experience-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md) · [Dependency map](00-dependency-map.md)

---

> **Status:** `[PROPOSED]` board. It reuses existing ticket IDs and does not create new ones. “Must finish” means the ticket blocks the gate; “can spill” means it may move into the next window without breaking the gate.

## 1. Rules

1. WIP limit: two open tickets per person.
2. A ticket starts only when its dependencies have met their acceptance criteria or the mock exists.
3. A ticket larger than L is split before starting.
4. The reviewer is the pair from the roster, not the same person.
5. A red build stops new work until it is green.
6. The board is reviewed at the 09:00 stand-up and at the mid-day integration check.
7. Ticket acceptance criteria live in the original backlog; this board adds the gate evidence.

## 2. Window 1 — Days 1–2 (B0 gate)

### Khalil

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P1-001` Money type | Yes | Integer minor units; mixed currencies rejected; property test green |
| `P1-002` State table | Yes | All states covered; guards and event names agreed with P2/P3/P4 |
| `P1-003` Adapter stub | Yes | Four operations; deterministic; swap without caller change |
| `P1-004` Injectable clock | Yes | Real and accelerated modes; no direct system time |
| `P1-005` Order/checkout contract | Yes | OpenAPI entries match the state table; mock examples |

### Chochane

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P2-001` Monorepo | Yes | Fresh clone installs and builds; import boundaries enforced |
| `P2-002` CI | Yes | Lint, typecheck, tests, build; failing PR cannot merge |
| `P2-003` OpenAPI v0 | Yes | Valid 3.1 file; conventions; no unresolved refs |
| `P2-004` Mock and client | Yes | One command runs clients against the mock; client regenerates |
| `P2-005` Environments and secrets | Yes | No secret in repo; separate keys; production blocked |
| `P2-007` DB, Redis, queues | Yes | Migrations from zero; delayed job fires; app role cannot alter tables |

### Hadyl

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-001` Fee function | Yes | €80 → €3.20 fee / €76.80 net; minimum €1 |
| `P4-002` FX quote | Yes | Integer conversion; 30-second expiry; planning rate labelled |
| `P4-003` Property tests | Yes | Fee + net equals total; 1,000 random cases |
| `P4-004` Link schema | Yes | Minor units; UTC expiry; reusable quantity rule |
| `P4-005` Notification skeleton | Yes | Template registry in three languages; no secrets |
| `P4-006` Link/shipping/read contracts | Yes | OpenAPI examples; P3 confirms it can build against them |

### Moetaz

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-014` Darija benchmark | Start | First test set and candidate scoring plan |
| `P4-022` AI platform | Start | Provider abstraction, model config, prompt store; audit hook after `P2-008` |
| `P3-006` Client use | Yes | Buyer/ops app runs against the mock |
| Review `P2-003`, `P2-004` | Yes | Buyer and ops shapes reviewed without inventing fields |

Work package: [`P4-014` Darija benchmark](assignments/moetaz/P4-014-darija-benchmark/README.md) — inventory, scoring sheet, rubric, consent and candidate scorecard.

### Hajer

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P3-001` Design tokens | Yes | One source for app and checkout; money-state colors |
| `P3-002` UI components v0 | Yes | LTR/RTL; money text; 44 px targets |
| `P3-004` i18n and RTL | Yes | Three language files; missing key fails CI |
| `P3-005` Simulation banner | Start | Banner reads the API flag; not dismissible |

## 3. Window 2 — Days 3–5

### Khalil

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P1-006` Ledger schema | Yes | Balanced posting enforced by DB; append-only |
| `P1-007` Idempotency | Yes | Same key and payload returns the first result; different payload conflicts |
| `P1-008` Outbox and publisher | Yes | Event published once after recovery; rollback leaves nothing |
| `P1-009` Orders and locking | Yes | Concurrent transitions: one wins; illegal transition refused |
| `P1-010` Checkout API | Start after `P4-007` | Buyer loads link, sees total and starts payment |
| `P1-011` Sandbox payment | Start | Test cards for success, decline, 3-D Secure |

### Chochane

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P2-006` Logging, tracing, errors | Yes | Request ID in logs and errors; redaction test |
| `P2-008` Audit log | Yes | Append-only; agent action slot; ops reads audited |
| `P2-009` OTP | Yes | 6 digits, 5 minutes, 5 attempts, rate limited |
| `P2-010` Sessions and tokens | Yes | Silent refresh; revoke within 1 minute; no token in logs |
| `P2-011` Access control | Yes | Cross-user access returns not found; role guard test |
| `P2-012` Seller profile API | Yes | Language, currency, notification preferences; audited |
| `P2-013` KYC L0/L1 | Yes | L1 only when ID, selfie and RIB approved; history |

### Hadyl

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-007` Link API | Yes | Create/read/list/cancel; URL under 1 s; idempotent |
| `P4-008` Link validation | Yes | Countries, prohibited goods, per-order limit, L0 |
| `P4-009` Shipping proof API | Start | Four required items; private photos; immutable proof |
| `P4-010` Notification channels | Yes | Push, SMS, WhatsApp, email sandbox senders; delivery status |
| `P4-011` Thin-slice triggers | Yes | Paid, shipped, delivered, confirmed, released messages; idempotent |

### Moetaz

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-022` AI platform | Yes | Provider switch by config; audit hook; typed unavailable |
| `P4-023` Tool registry and gate | Yes | No money tool; proposal until confirmation; deny unknown tool |
| `P4-024` Evaluation harness | Yes | Golden set runs; per-field accuracy; demo subset tagged |
| `P3-007` Buyer link page | Yes | Against mock; total in EUR; expired/sold-out states |
| `P3-012` Delivery details | Start | Against mock; validation; terms unchecked |
| `P3-013` Payment hand-off | Start | Partner named; no card fields; idempotent double tap |

### Hajer

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P3-003` App shell | Yes | Expo Router; auth guard; error boundary |
| `P3-005` Simulation banner | Yes | API flag; environment and clock mode |
| `P3-008` Login screens | Yes | OTP flow against mock; error and lock states |
| `P3-009` Profile screens | Yes | Activity, wilaya, language, settings |
| `P3-010` Create link | Yes | Live buyer total and seller net; draft |
| `P3-011` Share link | Yes | URL, QR, WhatsApp; L0 lock state against the mock |

## 4. Window 3 — Days 6–7 (thin-slice gate)

### Khalil — thin-slice chain

| Tickets | Must finish | Gate evidence |
|---|---|---|
| `P1-011`, `P1-012` | Yes | Sandbox payment → `PAID_HELD`; balanced escrow posting |
| `P1-013`, `P1-014`, `P1-015` | Yes | Timers, ship proof, delivery signals |
| `P1-016` | Yes | Release: €3.20 fee, €76.80 net, exactly once |
| `P1-017` | Yes | Order events append-only and ordered |
| `P1-018`, `P1-019` | Can spill | Webhook verification; simulation flag |
| `P1-020`, `P1-021` | Yes | Stable events; AT2/AT4 API test in CI |

### Chochane

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P2-014` Document storage | Yes | Signed links 10 minutes; private; virus scan |
| `P2-015` Limits and risk stub | Yes | L0/L1 limits; typed verdict; integrated by P1 |
| `P2-016` Ops shell | Yes | Login, roles, banner, no seller data before a case |
| `P2-017` Ops order queue | Yes | Filters, timeline, audit; 1,000 orders under 2 s |
| `P2-018` Sandbox deploy | Yes | Auto deploy from main; rollback on failed health |

### Hadyl

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-009` Shipping proof | Finish | Four items; proof available to P1 |
| `P4-012` Transaction history | Yes after `P1-020` | Read model within 5 s; totals equal ledger |
| `P4-013` Dashboard | Yes | Held + released + in transit reconciles |
| `P4-015` FX preview | Yes | Seller preview matches release except rate day |
| `P4-019` History filters | Start | Search and receipt data |

### Moetaz

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P4-023`, `P4-024` | Finish | Tool registry gate and evaluation harness ready |
| `P3-016` Buyer actions | Yes | “It arrived” and “I have a problem” against mock |
| `P3-030`, `P3-035` | Start | Payment result and confirmation states |
| `P2-016` ops shell review | Yes | UI matches ops roles and audit rules |

### Hajer

| Ticket | Must finish | Output / evidence |
|---|---|---|
| `P3-015` Shipping entry | Yes | Four required items; ship-by date; offline photo queue |
| `P3-017` Dashboard | Yes | Held, released, in transit; stale-data label |
| `P3-018` Notification centre | Yes | Groups, read state, simulation tag |
| `P3-014` History | Start after `P4-012` | Transaction rows and receipt link |
| `P3-020` Design QA pass | Start | Contrast, RTL, touch targets, empty states |

## 5. Window 4 — Days 8–10 (trust-core checkpoint)

### Khalil

| Tickets | Must finish | Output / evidence |
|---|---|---|
| `P1-022` Shipping timers | Yes | Buyer cancel at day 5; auto-cancel and refund at day 10 |
| `P1-023` Delivery timers | Yes | Auto-confirm at 5 days; no-signal path at 21 + 5 |
| `P1-024`, `P1-025` | Yes | Dispute freeze and release review |
| `P1-026`, `P1-027` | Yes | Full and partial refunds; fee zero on full refund |
| `P1-028` | Yes | Payout once; returned payout recovered |

### Chochane

| Tickets | Must finish | Output / evidence |
|---|---|---|
| `P2-019` KYC review queue | Yes | 24-hour timer; approve/reject with reason; audited |
| `P2-020` L2/L3 rules | Yes | Automatic upgrade only when conditions hold |
| `P2-021` RIB ownership | Yes | Name mismatch refused; Ops flag |
| `P2-022` Limits on all flows | Yes | CP-1, CP-2, CP-3, CP-4, CP-8 |
| `P2-023`, `P2-024` | Yes | Minimal dispute; ops decision; freeze |
| `P2-025` | Start | Dispute queue and order detail review |

### Hadyl

| Tickets | Must finish | Output / evidence |
|---|---|---|
| `P4-016` Carrier tracking | Yes | Delivered signal once; unknown carrier prompt |
| `P4-017` Notification catalog | Yes | Every Must event in three languages |
| `P4-018` Retries and fallback | Yes | Failed push → SMS within 2 minutes for critical |
| `P4-019` History filters | Yes | Search and receipt data |
| `P4-020` Fee/FX preview | Yes | €80 → €3.20 / €76.80; buyer never sees fee |

### Moetaz

| Tickets | Must finish | Output / evidence |
|---|---|---|
| `P3-030`, `P3-035` | Yes | Payment result, confirmation, private buyer link |
| `P2-017` ops UI review | Yes | Queue and timeline usable by Ops |
| `P4-025` Should API contract | Start | Books/assistant/Passport shapes for later screens |

### Hajer

| Tickets | Must finish | Output / evidence |
|---|---|---|
| `P3-021`, `P3-022` | Yes | KYC capture and limits screens |
| `P3-023`, `P3-024` | Yes | Currency and withdrawal screens |
| `P3-025`, `P3-026` | Yes | Refunds and history screens |
| `P3-027`, `P3-028` | Yes | Notification preferences and seller dispute |
| `P3-029` | Yes | Dashboard final states |
| `P3-047` | Start | Shell slots for Books, assistant, Passport |

## 6. Integration checkpoints

| Checkpoint | When | Evidence | Owner |
|---|---|---|---|
| **B0** | End of day 2 | OpenAPI, mock, client, migrations, money type, fee/FX | Chochane |
| **First money** | End of day 5 | One paid and held order with balanced postings | Khalil |
| **Thin slice** | End of day 7 | Full order flow green; AT2/AT4 in CI | Khalil |
| **Trust core** | End of day 10 | Dispute freeze, refund, payout, KYC, ops queue | Chochane |
| **AI foundation** | End of day 10 | Benchmark, tool registry, confirmation gate, eval harness | Moetaz + Hajer |

## 7. If something slips

1. Protect the gate: drop a “can spill” ticket before dropping a “must finish”.
2. A blocked backend ticket gets a pair, not a second owner.
3. Do not start a Should or a Could to fill time.
4. A Must in red at day 7 stops all Should work.
5. Any change to the gate is recorded in the decision closure register.

## 8. Known ticket gaps

| Gap | Impact | Action |
|---|---|---|
| S-21 linked accounts has no clear P1 ticket | Wallet Should cannot start | Add a ticket before scheduling |
| S-22 documents vault has no clear P2 ticket | Evidence storage Should lacks a plan | Add a ticket before scheduling |
| C-19/C-20 chat helper and translation have no tickets | AI Could wave | Add when the Could wave opens |
| `P2-007` says PostgreSQL 16, BOM says 17 | Migration environment mismatch | Fix before the first migration |

## Open questions

1. Is the day-7 thin-slice gate realistic for one person on P1, or should Hadyl take some money-adjacent tickets?
2. Does the team accept the P3 split as listed, or does it need a one-time ticket-by-ticket sort?
3. Should AI tickets start on day 3 or only after day 7?
4. Is the ops console UI Moetaz’s from day 3, or Chochane’s until the backend is stable?
5. Are the “can spill” tickets allowed to move to week 3, or must they finish inside the two weeks?
6. Who owns the ticket board updates: Chochane as P2, or the coordinator P3?
