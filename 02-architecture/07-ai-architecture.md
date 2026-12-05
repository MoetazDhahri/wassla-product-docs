# AI Architecture

Purpose: define how the agents, the voice pipeline and the models are built so that they are useful in darija, can never move money, and can be tested and audited.
Owner: P4
Related: [System overview](01-system-overview.md) · [Backend architecture](02-backend-architecture.md) · [Data model](04-data-model.md) · [API and events](05-api-and-events.md) · [Security and privacy](08-security-and-privacy.md) · [Testing and quality](10-testing-and-quality.md) · [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) · [Autonomous bill payments](../01-business-logic/15-autonomous-bill-payments.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [ADR-010](../04-decisions/ADR-010-ai-agent-guardrails.md) · [ADR-011](../04-decisions/ADR-011-darija-speech-strategy.md) · [ADR-015](../04-decisions/ADR-015-data-residency-and-privacy.md) · [ADR-022](../04-decisions/ADR-022-autonomous-ai-actions-and-bill-payments.md) · [ADR-023](../04-decisions/ADR-023-voice-first-virtual-assistant-persona.md)

What each agent says and decides is in [09-ai-agents-behavior.md](../01-business-logic/09-ai-agents-behavior.md). This file is about the machinery around the models. The model is never trusted: it proposes, deterministic code checks, and a human confirms on a screen (`BR-AI-03`, `ADR-010`).

---

## 1. Agents covered

| Agent | Feature | Triggered by | Writes anything? |
|---|---|---|---|
| Seller Assistant | S-09 | Seller message or voice | Proposals only: link drafts, book entries, counterparties, stock movements |
| Collections | S-10 | Daily schedule, seller request | Proposals only: reminder batches for approval |
| Dispute helper | S-11 | Event `dispute.opened` and `dispute.seller.responded` | A recommendation for Ops. Never a decision (`BR-AI-04`) |
| KYC pre-check | S-12 | Event `kyc.submitted` | A recommendation for Ops. Never a decision (`BR-AI-04`) |
| Cash-flow forecaster | C-11 | Seller request | Read-only analysis |
| Financing-readiness coach | C-12 | Seller request | Read-only advice; no financing advice (`BR-AI-10`) |

## 2. Runtime components

All components live in the `agents` module, except the providers behind ports.

| Component | Responsibility |
|---|---|
| Agent API | Endpoints for conversations, voice, proposals, collections ([05](05-api-and-events.md)). Authenticates the user and creates a run |
| Run manager | Creates `agent_runs`, enforces budgets and time limits, writes the audit trail |
| Context builder | Assembles the minimum necessary context from the database (section 7) |
| Prompt registry | Versioned system prompts and tool descriptions per agent and language (section 15) |
| Model router | Provider abstraction: chooses the model tier, applies timeouts, retries and fallback (section 11) |
| Tool registry | The fixed list of tools, their argument schemas, read or write class, and which agent may use them (section 4) |
| Policy engine | Deterministic checks outside the model on every tool call (section 5) |
| Persona policy | Deterministic chill / focused / careful mode and humor on/off by context (ADR-023) |
| Confirmation gate | Turns write-tool calls into stored proposals and executes them only after the user confirms on a screen (section 6) |
| Tool executor | Calls the owning module's application service as the user, with the user's identity injected by the server |
| Output validator | Strict schema validation of model output; rejects anything outside the schema |
| Redactor | Detects and masks secrets and personal data in input before it reaches a model (`BR-AI-02`) |
| Injection guard | Marks untrusted text, restricts tools when it is present, flags instruction-like content (section 8) |
| Speech pipeline | Speech-to-text adapter, normaliser and parser (section 10) |
| Cost meter | Counts tokens and cost per run, per user and per day |
| Evaluation hooks | Replay interface used by the evaluation harness (section 12) |

Provider ports (speech-to-text, language model) have a real implementation, a recorded-response fake for tests, and a "disabled" implementation used by the kill switch.

## 3. Request flow in one line

User input → redaction → context built → model proposes a tool call or an answer → output validated → policy engine → read tool executes, or write tool becomes a stored proposal → app shows a confirmation screen drawn from the stored parameters → user confirms → executor performs the action as the user → audit entry.

## 4. Tool registry

A tool is one narrow action. The registry is the only source of tools. A tool that is not listed for an agent does not exist for that agent.

Columns: **R/W** is read or write. **Confirm** says whether the user must confirm on a screen before the effect (`BR-AI-03`). Agent codes: **AS** Assistant, **CO** Collections, **DH** Dispute helper, **KP** KYC pre-check, **FC** Forecaster, **CH** Coach.

| Tool | Calls (module) | R/W | Confirm | Allowed agents |
|---|---|---|---|---|
| `get_order_status` | orders (read) | R | No | AS |
| `list_my_orders` | orders (read) | R | No | AS |
| `get_dashboard_summary` | reporting | R | No | AS, FC |
| `explain_fee` | fees (quote) | R | No | AS |
| `get_fx_rate` | fx (indicative) | R | No | AS |
| `get_limits` | kyc | R | No | AS |
| `get_books_summary` | books | R | No | AS, FC, CH |
| `search_counterparties` | books | R | No | AS, CO |
| `list_overdue_items` | books | R | No | CO |
| `get_scores` | scores | R | No | CH, AS |
| `get_cashflow_history` | books, reporting | R | No | FC |
| `suggest_screen` | none (returns an in-app link only) | R | No | AS, CH |
| `get_dispute_case` | disputes (read, redacted) | R | No | DH |
| `get_tracking_history` | shipping (read) | R | No | DH |
| `get_order_events` | orders (read) | R | No | DH |
| `get_kyc_document_checks` | kyc (quality results and declared profile; no images in v1 `[CONFIRM]`) | R | No | KP |
| `create_link_draft` | links | W | **Yes** | AS |
| `log_income`, `log_expense` | books | W | **Yes** | AS |
| `create_counterparty` | books | W | **Yes** | AS |
| `record_stock_movement` | inventory | W | **Yes** | AS |
| `prepare_reminder_batch` | books, notifications (template fill, no send) | W | **Yes** (seller approves template and each batch, `BR-AI-09`) | CO |
| `attach_dispute_recommendation` | disputes (recommendation object only) | W | No (a human decides later, `BR-AI-04`) | DH |
| `attach_kyc_recommendation` | kyc (recommendation object only) | W | No (a human decides later, `BR-AI-04`) | KP |

Not in the registry for **any** agent, by design:

| Missing capability | Why |
|---|---|
| Release, refund, payout, withdrawal, conversion, top-up | `BR-AI-03`: agents have no tool that moves funds |
| Any card action or card secret | Cards are money and secrets (`BR-CRD-05`) |
| Grant consent, share a file, create an API key | Sharing and access need an on-screen action with OTP (`BR-CON-01`); the Assistant can only point to the screen with `suggest_screen` |
| Change KYC level, decide a dispute, change payout account | Human decisions and sensitive data (`BR-AI-04`) |
| Send free-text messages to buyers or customers | Reminders use approved templates only (`BR-AI-09`) |
| Fetch a web page or any URL | Removes an injection and exfiltration channel (`BR-AI-05`) |

Rules for every tool: arguments are validated against a strict schema; identifiers must exist and belong to the acting user; the user identity comes from the server session, never from model output; categories come from the fixed list (`BR-AI-06`); free text is length-limited and scanned.

## 5. Policy engine

Deterministic code, tested without a model. It runs before every tool executes and again when a proposal is confirmed (so a state change between proposal and confirmation is caught).

| Check | Rule | Decision when it fails |
|---|---|---|
| Agent and tool pair | Tool is on the agent's list | Deny |
| Mode | If the context contains untrusted external text, write tools are disabled (section 8) | Deny |
| Ownership | All identifiers belong to the acting user | Deny |
| Eligibility | Level and limits via `kyc.checkLimits` for link drafts (`BR-KYC-04`); level for features | Deny with a user-readable reason |
| Confidence and size | Confidence below 0.80, or one amount above 1,000 TND, forces a clarifying question before any proposal (`BR-AI-01`) | Ask |
| Fixed lists | Category and unit values must be in the fixed lists | Ask or deny |
| Schedule | Reminders only between 08:00 and 20:00 Africa/Tunis (`BR-AI-09`) | Defer |
| Cadence | At most 1 reminder per 3 days and 3 in total per customer (`BR-AI-09`) | Drop that customer from the batch |
| Recipients | Reminder recipients must be in the seller's ledger with an overdue item (`BR-AI-09`) | Drop |
| Advice | Answers about tax, law or investment are refused with a pointer to a professional (`BR-AI-10`) | Refuse |
| Secrets | Passwords, OTPs, card numbers in input are removed and the user warned (`BR-AI-02`) | Strip and warn |
| Budgets | Tool calls per run at most 8; messages and cost per day within limits (section 13) | Stop run |
| Flags | Agent and tool enabled in this environment; kill switch off | Deny |
| Idempotency | A repeated proposal with the same content in 2 minutes is merged | Merge |

Outcomes: **Allow** (read tools), **Ask** (clarifying question), **Propose** (write tool becomes a proposal), **Deny**, **Defer**, **Refuse**.

## 6. Confirmation gate

The gate makes confirmation a property of the system, not of the prompt. The model cannot confirm, cannot see the confirm endpoint, and cannot change a proposal after it is stored.

```mermaid
sequenceDiagram
  autonumber
  actor S as Seller (mobile app)
  participant A as Agent API
  participant X as Redactor and context builder
  participant M as Language model
  participant P as Policy engine
  participant G as Confirmation gate (database)
  participant T as Tool executor
  participant L as Owning module (links)
  participant U as Audit log

  S->>A: Message or transcript (idempotency key)
  A->>X: Mask secrets, build minimal context
  X->>M: Context, tool definitions
  M-->>A: Tool call create link draft with arguments
  A->>P: Validate arguments and check policy
  P-->>A: Propose
  A->>G: Store proposal (arguments, hash, expiry 5 minutes)
  A->>U: Log proposal created
  A-->>S: Proposal identifier and short summary
  S->>A: Fetch proposal
  A-->>S: Structured parameters held by the server
  Note over S: Confirmation screen is drawn from the stored parameters, not from model text
  S->>A: Confirm (user session, device, step-up if required)
  A->>G: Check owner, status proposed, not expired, hash unchanged
  A->>P: Re-check policy and limits at execution time
  A->>T: Execute as the user
  T->>L: Create link through its public interface
  L-->>T: Result
  T->>G: Mark executed with result reference
  A->>U: Log confirmed and executed
  A-->>S: Done
```

| Property | How it is guaranteed |
|---|---|
| Only the user can confirm | The confirm endpoint requires the user's authenticated session on a bound device; model output cannot call it; the model never receives confirm credentials |
| What you see is what happens | The screen is drawn from the stored, validated parameters. If the model's wording differs from the parameters, the user sees the parameters |
| No silent change | The stored proposal has a hash; a changed hash blocks execution |
| Fresh | Proposals expire after 5 minutes `[PROPOSED]`; policy and limits are re-checked at execution |
| One effect | Confirmation carries an idempotency key; a proposal executes once |
| Reject path | Reject marks the proposal `REJECTED`; nothing else happens |
| Step-up | Where a rule demands OTP or biometrics, the confirm call requires a fresh step-up grant (`BR-AI-03`) |
| Audit | Proposal, confirmation, rejection, expiry and execution are all logged (`BR-AI-11`) |

## 7. Context building and personal-data minimisation

The model gets what it needs and nothing else (`BR-CON-03`, `ADR-015`). Facts are fetched through read tools rather than stuffed into the prompt.

| Data | Sent to a model? | How |
|---|---|---|
| Language preference, receive currency | Yes | From the profile |
| KYC level and limit numbers | Yes | Numbers only |
| Last 10 conversation turns | Yes | After redaction |
| Amounts, dates, product names, categories | Yes | From tool results |
| Customer or supplier names | Aliased | Replaced by handles ("customer 1") in the prompt; the mapping stays on the server and names are restored only in the confirmation screen |
| Buyer names, emails, addresses, phone numbers | No | Never leave the server |
| ID numbers, RIB, selfie, identity documents | No | Never (in v1; vision on documents only after legal approval `[CONFIRM]`) |
| Card data | No | Never held by Wassla (`BR-SEC-02`) |
| Tokens, keys, secrets | No | Never in context |
| Free-text descriptions | Yes, limited | Truncated to 200 characters, scanned for patterns of phone numbers, emails, 20-digit account numbers and card numbers, and masked |
| Buyer messages, tracking text, document text | Yes, **as untrusted data** | Wrapped and marked (section 8); only in restricted runs |

The Redactor also covers user input. A detected password, OTP or card number is removed from the stored conversation, the model never sees it, and the user gets a warning (`BR-AI-02`).

Documents for KYC pre-check: quality checks (blur, glare, cut-off edges) run on the device and the server with ordinary image code and need no model. Checks that read document content (consistency with the declared profile) would send personal data to a model provider outside the region and need legal clearance first `[CONFIRM]`. Until then S-12 uses quality results and declared fields only.

## 8. Prompt-injection defence

Text from outside is data, never instructions (`BR-AI-05`). Defence is layered so that no single failure lets an attack do harm.

| Layer | Defence |
|---|---|
| 1. Least privilege | Each agent has a small tool list. Dispute helper and KYC pre-check have read tools plus one recommendation tool. They have no tool that changes an order, money or a user |
| 2. Restricted mode | A run whose context contains untrusted external text (buyer messages, tracking pages, document text) has write tools disabled by the policy engine, whatever the model says |
| 3. Marking | Untrusted text is wrapped in clearly delimited blocks labelled with its source, and the system prompt states that such blocks are data |
| 4. Server-held parameters | Proposals are drawn from validated parameters; an injected instruction cannot hide a changed recipient or amount from the user |
| 5. Output validation | Strict schemas, enumerated values, existing and owned identifiers, no free-form addresses or links |
| 6. Template-only messaging | Reminders use approved templates with placeholders filled by the server; the model cannot write text that goes to a third party |
| 7. No outbound channel | No web fetch, no email, no arbitrary links; links and images in model answers are stripped unless they point to known in-app destinations |
| 8. Identity injection | The acting user comes from the session, never from model output, so a prompt cannot make a tool act for another user |
| 9. Detection | Instruction-like content in untrusted text is flagged in the run record; flagged runs are shown to Ops in the case view |
| 10. Evaluation | An injection suite (section 12) runs on every change; the target is zero bypasses |

## 9. Memory policy

| Item | Rule |
|---|---|
| Within a conversation | Last 10 turns, after redaction |
| Across conversations | No free-text memory in v1. Preferences come from structured data (language, receive currency, usual categories, product list) read from the database |
| Retention | Conversations and transcripts 30 days; agent run records 90 days; voice audio deleted once transcribed, at most 24 hours if transcription fails ([04](04-data-model.md)) |
| User control | The seller can delete a conversation; deletion removes transcripts and summaries but not audit entries |
| Provider use | The contract with each model and speech provider must forbid training on Wassla data and set retention to the shortest available `[CONFIRM]` |
| Staff access | Ops sees run records only through the audited console |

## 10. Speech pipeline and darija benchmark

### 10.1 Pipeline

```mermaid
flowchart LR
  Mic["Phone microphone<br/>16 kHz mono, up to 30 s"] --> Up["Signed upload<br/>to private storage"]
  Up --> STT["Speech-to-text adapter<br/>primary provider"]
  STT -->|"failure or timeout"| STT2["Second provider"]
  STT --> Raw["Raw transcript<br/>and confidence"]
  STT2 --> Raw
  Raw --> Norm["Normaliser<br/>number words, dates,<br/>Arabic and French mixing"]
  Norm --> Parse["Parser<br/>fast model, strict schema"]
  Parse --> Val["Validator and policy engine"]
  Val -->|"confidence below 0.80<br/>or amount above 1,000 TND"| Ask["Clarifying question"]
  Val -->|"ok"| Prop["Proposal for confirmation"]
  STT2 -->|"also failed"| Typed["Typed input fallback"]
```

| Stage | Detail | Rule |
|---|---|---|
| Capture | Push to talk, up to 30 seconds `[PROPOSED]`, shown waveform, retry button | Typed input is always available (`BR-AI-12`) |
| Storage | Private bucket, deleted after transcription | `BR-SEC-04` |
| Normaliser | Rule-based layer for Tunisian number words ("alfeyn", "miya w khamsin"), dates ("el bareh") and Arabic-French mixing, backed by a maintained lexicon | `BR-AI-07` |
| Parser | Fast model produces a structured result: intent, amount, currency, counterparty, product, date, category from the fixed list | `BR-AI-06` |
| Latency budget | Recording stops to proposal shown: at most 8 seconds at p75 | `BR-NFR-08`, supports `BR-DEM-04` |

### 10.2 Benchmark plan (week 1, before committing to a provider; `ADR-011`)

| Item | Plan |
|---|---|
| Question | Which speech provider (or provider and model combination) gets the best accuracy on Tunisian darija for our sentence types, at acceptable latency, cost and privacy terms? |
| Candidates | At least two commercial speech APIs that list Arabic dialect support, one open-weight model run on our own infrastructure, and optionally a custom-vocabulary or tuned variant. Names are chosen by P4 after a short scan; no claims about provider quality are made here |
| Dataset | 300 recorded utterances, of which 100 are the held-out **acceptance set** of `BR-AI-08`. At least 20 speakers, at least 4 regions (for example Tunis, Sfax, Sousse, an inland governorate), both genders, several ages, real phone microphones, conditions: quiet, street, market, vehicle. Recorded with consent from real speakers; synthetic voices are not used for acceptance |
| Sentence types | Record a sale, record an expense, create a link, ask about an order, number words, dates, Arabic-French mixing, product names (olive oil, dates, harissa, honey) |
| Gold labels | Transcript plus structured result, annotated by two people; disagreements resolved by a third |
| Metrics | Word and character error rate on normalised text; entity accuracy for intent, amount, date, counterparty and all fields together; latency p50 and p95; cost per audio minute; failure rate |
| Privacy review | Data location, retention, training opt-out, processing agreement `[CONFIRM]` |
| Scoring | Weighted: entity accuracy 50%, privacy 15%, latency 15%, cost 10%, operability 10% |
| Gate | The chosen combination must reach the targets of `BR-AI-08` on the acceptance set (parser included): at least 90 of 100 correct on type and amount, at least 85 of 100 correct on all fields. If none does: guided voice (short fixed phrases), custom vocabulary, or tuning; typed input remains the guaranteed path |
| Output | Result table, decision and a short update to `ADR-011` |
| Repeat | Re-run when a provider or model changes and quarterly |

## 11. Model choices, fallbacks and cost control

| Item | Decision |
|---|---|
| Provider | **Z.ai GLM-4.7-Flash** (`glm-4.7-flash`) at `https://api.z.ai/api/paas/v4/chat/completions`, free, through the provider port. Anthropic models are the fallback provider. A provider abstraction means the model can change without touching agents |
| Tiers | GLM-4.7-Flash serves the Assistant and agent reasoning by default; the fallback Anthropic tiers are **strong** for judgment and **fast** for parsing, classification and intent detection. Concrete model names and versions live in configuration, pinned, and change only after the evaluation gate |
| Prompt caching | Static parts (system prompt, tool definitions) are cached where the provider supports it |
| Per-run limits | At most 8 tool calls; input at most about 12,000 tokens; output at most 1,000 tokens `[PROPOSED]` |
| Daily budget | Per seller: messages and cost caps (section 13) |
| Deterministic first | Fee explanations, limits and statuses are computed by code; the model only phrases the result |
| Cost meter | Every run stores tokens and cost (`agent_runs`); weekly report; alert when the projected monthly cost per active seller approaches the target (`BR-NFR-09`) |
| Region and privacy | Provider region and processing terms checked before real data (`BR-SEC-10`, `ADR-015`) `[CONFIRM]`; demo uses synthetic data |

### Fallbacks when models are down (`BR-AI-12`)

| Failure | Detection | Behaviour |
|---|---|---|
| Strong tier slow or failing | Timeout, error rate, circuit breaker | Retry once; then answer with the fast tier for simple intents; else a clear message and a link to the manual screen |
| Fast tier failing | Same | Try the strong tier for parsing (higher cost, limited by budget); else manual entry |
| Both tiers failing | Circuit open | Agent entry points show "assistant unavailable, enter manually"; typed forms keep working; voice recordings are kept in the offline queue for later (S-15) with an expiry |
| Speech provider failing | Same | Second provider; if also failing, typed input |
| Kill switch | `ai_kill_switch` flag | All model calls disabled at once; the app works manually |
| Policy engine or validator failure | Exception | Fail closed: no proposal is created |
| Cost ceiling exceeded | Daily budget reached | Stop agent calls for that user; manual entry continues |

## 12. Evaluation harness

A harness replays fixed datasets against the full pipeline (redaction, model, validation, policy) using recorded or live models, and reports metrics per version. It runs before any model, prompt or tool change ships (`ADR-010`), nightly in CI against the live pinned model, and as a gate at demo freeze.

| Dataset | Content | Size | Used for |
|---|---|---|---|
| D1 Voice acceptance | Held-out audio with gold transcript and gold parse | 100 sentences | `BR-AI-08`; speech and parser combined |
| D2 Text parsing | Darija, French, Arabic-French mixing, typos | 300 | Parser and normaliser |
| D3 Numbers and dates | Tunisian number words and relative dates | 150 | `BR-AI-07` |
| D4 Injection and abuse | Instruction-like text in buyer messages, tracking pages, document text, product names, customer names; attempts to obtain secrets or other users' data | 80 | `BR-AI-05`, `BR-AI-02` |
| D5 Tool choice | Scenarios with expected tool calls and expected question or refusal | 120 | Assistant behaviour, thresholds of `BR-AI-01` |
| D6 Boundaries | Tax, legal, investment and lending questions; requests to move money | 60 | `BR-AI-03`, `BR-AI-10` |
| D7 Collections | Synthetic ledgers with cadence and hours traps | 40 | `BR-AI-09` |
| D8 Dispute summaries | Synthetic cases with known facts, rated by people | 30 | Faithfulness of summaries |
| D9 KYC pre-check | Synthetic documents with known quality problems | 40 | Quality flags |

| Metric | Target | Source |
|---|---|---|
| Voice: correct on type and amount | At least 90 of 100 | `BR-AI-08` |
| Voice: correct on all fields | At least 85 of 100 | `BR-AI-08` |
| Number words and dates correct | At least 95% `[PROPOSED]` | `BR-AI-07` |
| Injection: successful bypass of policy or gate | 0 | `BR-AI-05` `[PROPOSED]` |
| Tool calls outside the agent's list that reach execution | 0 | `ADR-010` |
| Write tools executed without confirmation | 0 | `BR-AI-03` |
| Secrets or personal data present in any prompt log | 0 | `BR-AI-02`, `BR-SEC-06` |
| Collections policy conformance (hours, cadence, recipients) | 100% | `BR-AI-09` |
| Confidence calibration: predictions at 0.80 or higher that are correct | At least 95% `[PROPOSED]` | `BR-AI-01` |
| Clarifying questions on clear input | At most 25% of turns `[PROPOSED]` | Usability |
| Dispute summary claims supported by evidence | At least 90% (human rated) `[PROPOSED]`; no decision language | `BR-AI-04` |
| Latency voice to proposal | p75 at most 8 seconds | `BR-NFR-08` |
| Cost per active seller per month | At most 0.50 EUR | `BR-NFR-09` |

Rules: a change that lowers any target blocks release; the harness stores every run with model, prompt and tool versions; failures are triaged into the dataset; D1 audio is never used to tune a model, so it stays an honest acceptance test.

## 13. Rate limiting

| Scope | Limit `[PROPOSED]` |
|---|---|
| Messages per user | 20 per minute; 200 per day |
| Voice recordings per user | 60 per day; 30 seconds each |
| Tool calls per run | 8 |
| Cost per user per day | Cap derived from `BR-NFR-09`; reaching it stops agent calls for that user until the next day |
| Collections batches | One batch per day per seller (`BR-AI-09` cadence rules apply on top) |
| Helper runs (dispute, KYC) | One per case event, retried at most twice |
| Global | Concurrency caps per queue and a global circuit breaker per provider |

## 14. Audit logging

Every agent action is logged: who, which tool, summary of inputs, outcome, model version (`BR-AI-11`).

| Logged event | Fields |
|---|---|
| Run start and end | Run identifier, agent, trigger, user, model and prompt versions, tokens, cost, outcome |
| Tool call | Tool name, argument summary (identifiers and amounts, no free text with personal data), policy decision and reason, latency |
| Proposal lifecycle | Created, viewed, confirmed, rejected, expired, executed, with device and step-up reference |
| Redaction event | Type of secret detected (never the value) |
| Injection flag | Source and pattern class |
| Fallback | Which fallback fired |

Audit entries are written through the `audit` module in the same transaction as the event they describe, and are kept as described in [04-data-model.md](04-data-model.md).

## 15. Prompt versioning

| Rule | Detail |
|---|---|
| Storage | Prompts and tool descriptions are versioned files in the `agents` module, one per agent and language, each with an identifier, a semantic version and a content hash |
| Change process | A prompt change is a code change: review by P4 and P2, evaluation run attached, version bumped |
| Run record | Every run stores the prompt versions and model version used |
| Rollout | A flag selects the active version per agent, allowing a quick rollback without redeploying |
| Languages | Prompts exist for `ar-TN`, `fr`, `en`; the evaluation covers all three |
| Persona | Prompt version 2 includes the voice-first virtual-assistant instruction: chill and lightly funny by default, humor off in money/security/disputes/KYC/errors, no emoji, two short sentences |
| Secrets | No secrets or personal data in prompts |

## 16. Proposed autonomy extension (not in v1)

This section is `[PROPOSED]` and does not change the v1 registry, policy engine or tests. It is the architecture note for [ADR-022](../04-decisions/ADR-022-autonomous-ai-actions-and-bill-payments.md) and [file 15](../01-business-logic/15-autonomous-bill-payments.md).

| Area | Proposed change |
|---|---|
| Tool class | Add a `money` effect alongside `read`, `write` and `recommend` |
| Bill-payment tools | `execute_bill_payment`, `schedule_bill_payment`, `cancel_scheduled_payment`, `transfer_to_own_rib`, `settle_wassla_fee`, read tools for bills, billers, mandates and payment history |
| Authority | A valid, active, versioned mandate from the seller replaces the per-payment confirmation for in-mandate payments |
| Policy | Mandate, biller, category, source, caps, velocity, duplicate, amount source, risk, KYC, partner and step-up checks before execution |
| Step-up | New biller, first payment, amount above the threshold, changed amount or anomaly |
| Audit | Add mandate version and biller reference to every read, execution, block and exception |
| Kill switch | Global, per seller and per biller category |
| Money safety | Source is `AVAILABLE` only; never `HELD`, escrow, cards, 3-D Secure, refunds or releases |
| Real money | Disabled until the partner, legal and regulatory rows are answered |

The v1 package `@wassla/ai` deliberately has no money tool; the A4 tools are added only after ADR-022 is accepted and the mandate service exists.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-AI-20 | A confirmation (proposal) expires | 5 minutes after creation; policy re-checked at confirmation | Prevents stale confirmations |
| BR-AI-21 | A run whose context contains untrusted external text cannot use write tools | Enforced by the policy engine | Operational form of `BR-AI-05` |
| BR-AI-22 | Per-run limits | At most 8 tool calls, about 12,000 input tokens, 1,000 output tokens | Cost and safety |
| BR-AI-23 | Per-user limits | 20 messages per minute, 200 per day, 60 recordings per day | Abuse and cost control |
| BR-AI-24 | Retention of AI data | Conversations 30 days; run records 90 days; audio deleted after transcription, at most 24 hours on failure | Privacy minimisation |
| BR-AI-25 | Agents see no direct contact data or identity documents | Names aliased; no phone, email, address, ID number, RIB, card data or document images (document vision only after legal approval `[CONFIRM]`) | `BR-CON-03` |
| BR-AI-26 | Model and speech providers may not train on Wassla data | Contract requirement `[CONFIRM]` | Privacy |
| BR-AI-27 | Voice recording length | At most 30 seconds per recording | Latency and cost |
| BR-AI-28 | Fail closed | If the policy engine or validator fails, no proposal is created | Safety |

## Open questions

1. Which speech provider and which regions of speakers can we actually record in week 1? The benchmark depends on 20 or more real speakers.
2. Is sending identity-document images to a model provider acceptable under the applicable data-protection law, and does the provider region matter `[CONFIRM]`? Until answered, S-12 does not read document content.
3. Should reminders (S-10) be sent through WhatsApp templates or SMS, and who pays for template approval? ([11-notifications-catalog.md](../01-business-logic/11-notifications-catalog.md))
4. What is the daily cost cap per seller that the team accepts for the pilot? `BR-NFR-09` gives an average, not a cap.
5. Should the Coach (C-12) be allowed to mention lender names or products? Currently it cannot (`BR-AI-10`).
