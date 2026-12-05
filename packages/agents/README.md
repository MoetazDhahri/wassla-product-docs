# @wassla/agents

**Purpose:** the non-UI backends for the four agent services: Seller Assistant drafts, Collections batches, Dispute recommendations and KYC pre-check. They wrap `@wassla/ai` guardrails and never build a screen.
**Owner:** Moetaz (AI runtime), with Hajer (behavior and review)
**Tickets:** `P4-034` Assistant backend · `P4-041` Collections backend · `P4-043` Dispute helper · `P4-044` KYC pre-check
**Related:** [AI agents behavior](../../01-business-logic/09-ai-agents-behavior.md) · [Voice backend](../voice/README.md) · [AI architecture](../../02-architecture/07-ai-architecture.md) · [AI conversation style](../../03-design/09-ai-conversation-style.md) · [AI module](../ai/README.md) · [P4 backlog](../../06-workstreams/p4-business-intelligence-backlog.md) · [ADR-010](../../04-decisions/ADR-010-ai-agent-guardrails.md) · [ADR-022](../../04-decisions/ADR-022-autonomous-ai-actions-and-bill-payments.md)

---

> **Status:** `[PROPOSED]` deterministic foundation. It uses fake read models and no model call, database, network or UI. The model phrasing and real repositories come later.

## 1. What is implemented

| Service | File | Behaviour |
|---|---|---|
| Seller Assistant | `src/assistant.ts` | Drafts a link, sale or expense through the confirmation gate; reads order, wallet, Books, scores and fee |
| Collections | `src/collections.ts` | Filters overdue customers by eligibility, cadence and hours; creates one batch proposal for seller approval |
| Dispute helper | `src/disputeHelper.ts` | Summarises facts, lists missing evidence and recommends an outcome from the decision-table shape; never decides |
| KYC pre-check | `src/kycPrecheck.ts` | Checks quality, type, name consistency and expiry; returns retake / review / likely approve; never approves |
| Voice assistant | `src/voiceAssistant.ts` | Voice or text → parse → proposal, read, clarification or unavailable |
| Tests | `test/agents.test.ts`, `test/voice-assistant.test.ts` | 23 backend and voice-to-assistant tests |

## 2. Seller Assistant

| Method | Result |
|---|---|
| `draftLink` | Fee and net from the backend, policy check, stored proposal; nothing saved until the seller confirms |
| `draftSale` | Income-entry proposal; confirmation required |
| `draftExpense` | Expense-entry proposal; confirmation required |
| `orderStatus` | Read-only order summary or a clear “not found” |
| `wallet`, `books`, `scores` | Read-only summaries |
| `explainFee` | Deterministic fee and net |
| `confirm` / `reject` | Uses the shared confirmation gate |

The Assistant has no tool that sends, releases, refunds, withdraws, decides or changes KYC.

## 3. Collections

1. Read the seller’s overdue items.
2. Exclude disputed items, items with 3 reminders, and items reminded less than 3 days ago.
3. Check the 08:00–20:00 Africa/Tunis window and the kill switch through the shared policy engine.
4. Create one batch proposal with the eligible recipients and template key.
5. Send nothing until the seller approves the batch.

Outside hours returns `defer`; the kill switch returns `deny`; an empty batch returns no proposal.

## 4. Dispute helper

The helper returns:

- a neutral list of facts with tracking, delivery, photos and proof;
- missing evidence;
- the relevant decision-table shape;
- a recommendation (`release`, `refund`, `partial_refund`, `seller_policy`, `needs_human`);
- a confidence word and `decision: "recommendation_only"`.

It never writes to the parties, never sets an amount as final and never decides. Ops decides with a written reason.

## 5. KYC pre-check

| Check | Failure |
|---|---|
| Document type | Unknown document |
| ID front, ID back, selfie | Blurry, glare or cropped |
| Name on ID | Does not match the declared name |
| Name on RIB | Does not match the ID holder |
| ID expiry | Expired or unreadable |

Any failure returns `retake`; a clean file returns `likely_approve`. The result always carries `humanDecides: true` and `readsImages: false`; the reviewer decides.

## 6. Safety

- No agent has a money, send or decision tool.
- Assistant drafts and Collections batches require confirmation.
- The shared policy engine enforces ownership, confidence, amount, hours, cadence and kill switch.
- Dispute and KYC helpers recommend only.
- No model sees full ID images, card data, OTPs or RIBs.
- No UI, no database, no network in this package.

## 7. Voice-to-assistant end to end

`VoiceAssistant` connects the voice backend to the Assistant service.

| Input | Result |
|---|---|
| “create a link for 5 litres of olive oil at 70 euros with 10 euros shipping to France” | Link proposal with fee and net |
| “record a sale of 150 dinars to Ali” | Income proposal |
| “record an expense of 40 euros for packaging” | Expense proposal |
| “where is order W-1042” | Read-only order summary |
| “explain the fee on 80 euros” | Read-only fee quote |
| Missing fields or unknown intent | `needs_clarification` with the missing list |
| Policy blocks the amount | `blocked` with the policy decision |
| Speech provider down | `unavailable` with reason `speech` |
| Clearly unrelated request | `off_topic` with a kind redirect back to Wassla |
| Memory enabled | The user turn and the assistant outcome are stored, redacted and user-deletable |

`handleText` parses typed text. `handleAudio` uses the `VoicePipeline` and returns the same result shape. Nothing is saved; proposals still need confirmation.

## 8. What is not included

- The real model calls and prompt routing.
- The NestJS HTTP module and database tables.
- Real order, Books, dispute and KYC repositories; tests use fakes.
- The Assistant/Collections/Dispute/KYC screens (UI frozen).
- The full decision table and native Darija prompt review.

## Open questions

1. Does the Assistant call the model for phrasing, or return structured drafts only?
2. Should Collections use the seller’s edited template per batch or a fixed template?
3. Which decision-table rows must the dispute helper quote for each reason?
4. Does the KYC pre-check ever read document images, or only quality metadata?
5. Who reviews the Darija templates before the demo?
6. When the monorepo exists, should these services move under `apps/api` modules or stay a shared package?
