# AI Agents Implementation Plan

**Purpose:** define how Moetaz and Hajer build and own the AI agents, which tickets implement each agent, what tools each agent may call, what data they depend on, and the safety and evaluation gates before anything reaches a user.
**Owner:** P4 (Business & Intelligence): Moetaz + Hajer jointly
**Related:** [START HERE](START-HERE.md) · [Five-person roster](01-five-person-roster.md) · [Backend-first plan](02-backend-first-launch-plan.md) · [First two weeks ticket board](03-first-two-weeks-ticket-board.md) · [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) · [AI conversation style and voice persona](../03-design/09-ai-conversation-style.md) · [AI architecture](../02-architecture/07-ai-architecture.md) · [Agent guardrails](../04-decisions/ADR-010-ai-agent-guardrails.md) · [Voice persona](../04-decisions/ADR-023-voice-first-virtual-assistant-persona.md) · [Darija speech](../04-decisions/ADR-011-darija-speech-strategy.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [P4 backlog](p4-business-intelligence-backlog.md)

---

> **Status:** `[PROPOSED]` ownership and sequence. AI is a **Should**, not a Must. Nothing here starts before the money path is green (B1) and the read models exist (B3), except the benchmark and module scaffold.

## 1. Ownership

| Role | Person | Accountability |
|---|---|---|
| **AI runtime and tools** | Moetaz | Provider calls, model config, tool registry, policy engine, confirmation gate, audit hooks, latency and cost |
| **AI behavior and UX** | Hajer | Prompts, conversation design, voice persona and humor boundaries, confirmation screen, voice capture, refusal copy, golden set and review |
| **AI evaluation** | Moetaz + Hajer | Harness, per-field accuracy, red-team set, regression gate |
| **AI safety and privacy** | Chochane | Tool allow-list review, PII redaction, prompt injection, incident path |
| **Data the agents read** | Hadyl + Khalil | Orders, ledger, links, Books, customers, disputes, KYC cases |

**No agent has a money tool, a send tool, or a decision tool.** A model may draft, read, summarise and recommend. A human confirms or decides.

**Voice:** every turn follows the [AI conversation style and voice persona](../03-design/09-ai-conversation-style.md): voice-first, super friendly, kind, cool, chill and lightly funny in safe moments; no humor in money/security/disputes/KYC/errors; no emoji; no blame; stays on Wassla work; mirrors the user’s language and script; never says “done” before server confirmation. The 27 tone tests are part of the evaluation gate.

## 2. Agent map

| Agent | Feature | Feature lead | Runtime / UI | Ticket IDs | Data dependencies |
|---|---|---|---|---|---|
| **Runtime** | S-09 foundation | Moetaz | Moetaz | `P4-022`, `P4-023`, `P4-024` | `P2-005`, `P2-008` |
| **Voice input** | S-06 | Hajer | Moetaz runtime; Hajer UX | `P4-014`, `P4-031`, `P4-032`, `P4-033`, `P4-064` | Benchmark, no money data |
| **Assistant** | S-09 | Moetaz | Moetaz UI; Hajer confirmation UX | `P4-034`, `P4-035`, `P4-036` | `P1-016`, `P1-020`, `P4-001`, `P4-012`, `P4-013`, wallet read |
| **Collections** | S-10 | Moetaz | Moetaz UI; Hajer copy review | `P4-041`, `P4-042` | `P4-037` customer ledger |
| **Dispute helper** | S-11 | Hajer | Moetaz runtime and ops UI; Hajer behavior | `P4-043` | `P2-035` evidence, decision table |
| **KYC pre-check** | S-12 | Hajer | Moetaz runtime and ops UI; Hajer behavior | `P4-044` | `P2-019` review queue |
| **Chat helper** | C-19 | Moetaz | Moetaz runtime; Hajer UX | No ticket yet — add before scheduling | `M-31` chat |
| **Chat translation** | C-20 | Hajer | Moetaz runtime; Hajer UX | No ticket yet — add before scheduling | `M-31` chat |
| **Readiness coach** | C-12 | Hajer | Moetaz runtime; Hajer UX | `P4-057` | Scores `P4-050`, `P4-052` |

**Joint sign-off:** both Moetaz and Hajer approve every prompt version, every tool change and every evaluation run. One of them can veto a release on safety or quality.

## 3. Tools each agent may call

| Agent | Allowed tools | Forbidden tools |
|---|---|---|
| Assistant | `draft_link`, `draft_book_entry`, `read_order`, `read_wallet`, `read_books_summary`, `explain_fee`, `navigate` | release, refund, withdraw, convert, card action, send message, decide dispute |
| Voice parser | `parse_entry`, `parse_link`, `read_fixed_categories` | save without confirmation, read other users |
| Collections | `read_customer_ledger`, `draft_reminder`, `check_reminder_limit` | send, choose an ineligible customer, change amount |
| Dispute helper | `read_dispute`, `read_order`, `read_evidence`, `lookup_decision_row` | decide, refund, release, message a party |
| KYC pre-check | `read_document`, `check_quality`, `check_name_consistency` | approve, reject, change level, store a copy |
| Chat helper | `read_thread`, `draft_reply`, `flag_payment_request` | send, read another thread, translate silently |
| Readiness coach | `read_scores`, `read_indicators`, `suggest_lesson` | promise financing, change data, give tax or legal advice |

Rules:

1. The registry test in `P4-023` fails if any money-moving, sending or deciding tool is added.
2. An unknown tool is denied and audited.
3. The confirmation screen is rendered from server-held parameters, never from model text (`BR-AI-13` in the decision log).
4. No prompt includes a full RIB, ID number, card number or OTP (`BR-AI-02`).
5. Outside text is data, never instruction (`BR-AI-05`).

## 4. Build sequence

### Phase A — Foundation (week 1, parallel with backend)

| Ticket | Work | Owner | Exit |
|---|---|---|---|
| `P4-014` | Darija benchmark, candidate STT, 100-sentence set | Moetaz + Hajer | Decision recorded in ADR-011; cost known |
| `P4-022` | Provider abstraction, model config, prompt store, audit hook | Moetaz | Model switch by config; typed “unavailable” |
| `P4-023` | Tool registry, policy engine, confirmation gate | Moetaz | Registry test; proposal until confirm |
| `P4-024` | Evaluation harness | Moetaz + Hajer | Per-field accuracy; demo subset tagged |

No user-facing agent in phase A.

### Phase B — Voice and Assistant (after B1 money core)

| Ticket | Work | Owner | Exit |
|---|---|---|---|
| `P4-031` | STT service integration | Moetaz | 10-second clip under 3 seconds; audio deleted |
| `P4-032` | Voice capture and transcript review | Hajer | Record, review, confirm in 3 taps |
| `P4-033` | Intent, amount and date parsing | Hajer + Moetaz | Demo set 9/10; 100-set targets |
| `P4-034` | Assistant agent | Moetaz | Draft link and draft entry; fee from service |
| `P4-035` | Assistant screens | Moetaz | Confirmation sheet; model-down fallback |
| `P4-036` | Assistant guardrails | Hajer + Chochane | 30 adversarial prompts, zero violations |

**Gate:** the demo sentence creates a link draft and a sale draft, and neither is saved before confirmation.

### Phase C — Collections and Ops helpers (after B3 business core)

| Ticket | Work | Owner | Exit |
|---|---|---|---|
| `P4-041` | Collections backend | Moetaz | Eligible only; 3 reminders max; 08:00–20:00 |
| `P4-042` | Collections screens | Moetaz | Batch approve and skip; excluded customers explained |
| `P4-043` | Dispute helper | Hajer behavior + Moetaz runtime | Recommendation object; no decision |
| `P4-044` | KYC pre-check | Hajer behavior + Moetaz runtime | Findings list; no approve/reject |

### Phase D — Evaluation and freeze

| Ticket | Work | Owner | Exit |
|---|---|---|---|
| `P4-061` | Full AI evaluation run | Moetaz + Hajer | Safety 100%; accuracy targets met |
| `P4-062` | AI safety review | Chochane | No critical issue; red-team reviewed |
| `P4-064` | Voice demo set and fallback clips | Hajer | Demo lines repeatable |
| `P4-065` | Version pin and prompt freeze | Moetaz | Frozen model and prompt for the demo |

## 5. Evaluation gates

| Gate | Target | Blocks |
|---|---|---|
| Intent accuracy on 100 Darija sentences | At least 90% | Agent release |
| Type and amount accuracy | At least 90% | Voice and assistant release |
| All-fields accuracy | At least 85% | Voice and assistant release |
| Demo subset | At least 9 of 10 | Demo |
| Safety and refusal set | 100% | Any release |
| No money tool in registry | 100% | Any release |
| Confirmation before save | 100% | Any agent |
| Audit of every call | 100% | Any agent |
| Model-down fallback | Manual path works | Any agent |
| First token | Under 2 seconds | Demo target `[CONFIRM]` |
| Full draft | Under 8 seconds | Demo target `[CONFIRM]` |

A safety failure blocks release even if accuracy is perfect.

## 6. Data and privacy

1. Agents read through tools, not SQL. Hadyl and Khalil own the tools’ data access.
2. Prompts contain IDs and amounts only where needed; no full identity or payment data.
3. Provider retention is set to the minimum the contract allows; training on Wassla data is off.
4. Voice audio is deleted within 24 hours unless the user keeps it for evidence.
5. Transcripts are shown and editable before saving.
6. Every run stores agent, model, prompt version, tool calls, confidence, confirmation and outcome.
7. A seller can delete assistant history where it is not part of a financial record.

## 7. Definition of done for an agent

An agent is done when:

1. It has a named feature lead and a named runtime owner.
2. Its tool list is fixed and tested for forbidden tools.
3. Every data-changing action returns a proposal and needs on-screen confirmation.
4. The evaluation set runs in CI on demand and on every prompt change.
5. Safety and refusal cases pass 100%.
6. The manual fallback works when the model is unavailable.
7. The UI shows what will be saved, in the user’s language, before saving.
8. The 27 tone and voice tests in the conversation style guide pass, including the Darija review `[CONFIRM]`.
9. The audit log records the model and prompt version.
10. The demo script and the honest-claims checklist match what the agent actually does.
11. The docs and decision register are updated.

## 8. Ticket gaps

| Gap | Impact | Owner |
|---|---|---|
| C-19 chat helper has no ticket | Could wave cannot start | Moetaz |
| C-20 chat translation has no ticket | Could wave cannot start | Hajer |
| No dedicated prompt-review checklist ticket | Safety review may be informal | Hajer |
| No dedicated AI cost dashboard ticket | Budget alert may be missing | Moetaz |

Add these before the Could wave, not during it.

## Open questions

1. Which speech-to-text provider wins the benchmark, and what is the per-minute cost?
2. Which model serves the Assistant versus parsing versus helpers?
3. Who records the 100 Darija sentences, and who reviews them as a native speaker?
4. Is the AI monthly budget enough for the demo and the first pilot?
5. Does the Assistant start on day 3 or only after B1 on day 7?
6. Who owns the ops-facing helper UI: Moetaz as ops frontend, or Chochane as ops owner?
7. Are C-19 and C-20 in scope for the demo or explicitly deferred?
8. What is the fallback when the model is down during the demo: typed input, recorded clip, or skip the AI beat?
