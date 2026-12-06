# @wassla/ai

**Purpose:** the dependency-free foundation for every Wassla agent: a fixed tool registry, a deterministic policy engine, secret redaction, the confirmation gate, provider fallback, versioned prompts and per-run budgets.
**Owner:** Moetaz (AI runtime), with Hajer (AI behavior) and Chochane (safety review)
**Tickets:** `P4-022` AI module foundation · `P4-023` tool registry, policy engine and confirmation gate
**Related:** [AI architecture](../../02-architecture/07-ai-architecture.md) · [AI agents behavior](../../01-business-logic/09-ai-agents-behavior.md) · [AI conversation style](../../03-design/09-ai-conversation-style.md) · [Agent guardrails](../../04-decisions/ADR-010-ai-agent-guardrails.md) · [Data residency and privacy](../../04-decisions/ADR-015-data-residency-and-privacy.md) · [P4 backlog](../../06-workstreams/p4-business-intelligence-backlog.md) · [BOM](../../08-engineering-spec/01-tech-stack-bill-of-materials.md)

---

> **Status:** foundation, not the full `apps/api` module. This package has no database, network or model dependency. It is wired into the NestJS `agents` module after the monorepo and audit service exist. Node 24.3+ runs the TypeScript tests directly. The AI is a module behind the mobile application and API, not a separate platform.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Tool registry | `src/toolRegistry.ts` | The only tools that exist; per-agent allow-lists; no money, send or decision tool |
| Tool schemas | `src/toolSchemas.ts` | Closed JSON schemas for every tool, with integer minor-unit money fields |
| Safety preflight | `src/safetyGuard.ts` | Deterministic refusal for money movement, secrets, decisions, privacy and regulated advice |
| Policy engine | `src/policy.ts` | Deterministic checks before every call and again at confirmation |
| Redactor | `src/redactor.ts` | Removes OTP, card, RIB, email, phone and password patterns before a model sees them |
| Confirmation gate | `src/confirmationGate.ts` | Stores a proposal, hashes the arguments, expires in 5 minutes, executes once after confirmation |
| Provider abstraction | `src/provider.ts` | Disabled, fake and router implementations; fails closed to a typed `unavailable` |
| GLM provider | `src/glmProvider.ts` | Z.ai GLM-4.7-Flash, OpenAI-compatible, `GLM_API_KEY` from the environment, free |
| Memory | `src/memory.ts` | Per-user turns and structured facts, redaction, retention, forget and export |
| Topic guard | `src/topicGuard.ts` | Refuses clearly unrelated topics and redirects to Wassla work |
| Prompt registry | `src/promptRegistry.ts` | Versioned prompts for six agents and three locales |
| Persona policy | `src/persona.ts` | Deterministic chill / focused / careful mode, friendly and kind voice, humor boundaries |
| Run manager | `src/runManager.ts` | Creates a run record, enforces the 8-tool-call budget and stores usage |
| Evaluation harness | `src/evaluation.ts` | Scores D2–D9 cases, counts safety violations, tracks the demo subset and gates a regression |
| Evaluation store | `src/evaluationStore.ts` | Stores each report as JSON per model, prompt and dataset version |
| Live runner | `src/liveEval.ts`, `scripts/run-live-eval.mjs` | Runs the real GLM model, schema-guided tools, safety preflight and fixtures; saves the report |
| Prompt freeze | `prompt-freeze.json`, `scripts/freeze-prompts.mjs`, `scripts/audit-freeze.mjs` | Frozen v3 prompt IDs and hashes, plus an audit event for the deployment log |
| Release notes | `RELEASE_NOTES.md` | Pinned model and prompt versions, change rule and rollback steps |
| Safety review | `AI_SAFETY_REVIEW.md` | Controls, red-team cases, risks and sign-off |
| Evaluation report | `AI_EVAL_REPORT.md` | Fixture baseline, live-run status and owner sign-off |
| Tests | `test/ai.test.ts`, `test/evaluation.test.ts`, `test/prompt-freeze.test.ts`, `test/glm-memory.test.ts` | 41 invariant, persona, provider, memory, topic, policy, gate, evaluation and freeze tests, run with `node:test` |

## 2. Non-negotiable invariants

1. **No money tool.** `release`, `refund`, `withdraw`, `convert`, card approval and payouts do not exist in the registry.
2. **No send or decide tool.** No message send, no dispute decision, no KYC level change.
3. **Write means proposal.** A write tool returns a proposal; nothing is saved until the user confirms on a screen.
4. **Server-held parameters.** The confirmation gate hashes the stored arguments, so a changed amount or recipient is rejected.
5. **One effect.** A confirmed proposal executes once; a retry returns the same result only with the same idempotency key.
6. **Untrusted text disables writes.** Buyer messages, document text and tracking text cannot enable a write tool.
7. **Recommendations are not decisions.** `attach_dispute_recommendation` and `attach_kyc_recommendation` are recommend-class tools; a human decides.
8. **Budget.** At most 8 tool calls per run.
9. **Secrets are removed.** OTP, card, RIB, email, phone and password patterns are redacted before the prompt.
10. **Fail closed.** If the policy engine or provider fails, no proposal is created and the manual path continues.

## 3. Tool classes

| Class | Meaning | Examples | Execution |
|---|---|---|---|
| `read` | Read-only data | `get_order_status`, `get_books_summary`, `get_dispute_case` | Allowed directly |
| `write` | Changes user data | `create_link_draft`, `log_income`, `prepare_reminder_batch` | Proposal + confirmation |
| `recommend` | Attaches an internal recommendation | `attach_dispute_recommendation`, `attach_kyc_recommendation` | Allowed, but a human decides |

The registry contains 24 tools. Eight tools are forbidden by name and tested to be absent. `assistant` cannot prepare reminders; `collections` cannot log a sale; `dispute` and `kyc` can only read and attach a recommendation.

## 4. Policy decisions

| Check | Result |
|---|---|
| Kill switch on | Deny |
| Tool not in registry | Deny |
| Tool not allowed for this agent | Deny |
| Resource not owned by the acting user | Deny |
| More than 8 tool calls | Deny |
| Untrusted text + `write` tool | Deny |
| Category outside the fixed list | Ask |
| Confidence below 0.80 on a write | Ask |
| Amount above 1,000 TND on a write | Ask |
| Reminder outside 08:00–20:00 Africa/Tunis | Defer |
| Reminder after 3 reminders for the item | Deny |
| Reminder less than 3 days after the last one | Defer |
| Write tool with confirmation | Propose |
| Read or recommendation tool | Allow |

The EUR high-value check uses the planning rate `1 EUR = 3.4 TND` `[PROPOSED]`; the final rate comes from the FX service.

## 5. Confirmation gate

1. The model proposes a write tool.
2. The gate stores `{userId, agent, tool, args}` with a SHA-256 hash and a 5-minute expiry.
3. The app shows the stored parameters, never the model’s summary.
4. The user confirms; the gate checks owner, status, expiry, hash and policy again.
5. The executor runs once; the proposal becomes `executed` with an idempotency key.
6. Reject, expiry and double-confirm are explicit errors.

The gate is in memory in this package. The production store will be the `agent_proposals` table inside the same transaction as the audit entry.

## 6. Providers and prompts

- `DisabledProvider` always fails with `ProviderUnavailableError`; it is the kill switch.
- `FakeProvider` replays scripted responses for tests.
- `GlmProvider` calls Z.ai GLM-4.7-Flash at `https://api.z.ai/api/paas/v4/chat/completions`, model `glm-4.7-flash`, with `GLM_API_KEY` from the environment. It is free in the current Z.ai offer and costs 0 in the run record. 429 and 503 responses retry twice with backoff, then fail over to `GLM_FALLBACK_MODEL` (`glm-4.5-flash`) through the router.
- `ModelRouter` tries providers in order and returns `{ ok: false, reason: "unavailable" }` if all fail.
- Prompts are versioned per agent and locale (`ar-TN`, `fr`, `en`), with a SHA-256 hash and the conversation-style version.
- The content is a safe foundation template, not the final production prompt. Final prompts live in the prompt registry after Hajer’s native review.

### Persona and voice

- `selectPersona` returns **chill**, **focused** or **careful** mode, a humor flag and a voice profile.
- The default voice is **super friendly, kind, cool, chill and lightly funny**. Humor is off for money, security, disputes, KYC, errors, refusals and a distressed user (ADR-023).
- The voice profile sets relaxed / normal / steady pace, pauses after numbers and next steps, barge-in and number read-back.
- The assistant stays on Wassla work. Clearly unrelated requests are refused briefly and kindly; `topicGuard.ts` is the deterministic backstop.
- `MemoryStore` keeps per-user turns and structured facts with redaction, retention, forget and export. It is in-memory in this foundation; the database store comes with the API integration.
- Prompt version 3 includes `personaInstruction`: friendly, kind, cool, on-topic, no humor in serious moments, no emoji.
- The assistant never claims to be human.

## 7. Run and cost

`RunManager` records the agent, user, model version, prompt version, start time, tool calls, tokens and cost. It stops a run at 8 tool calls. A daily cost cap is enforced by the API layer, not this package.

## 8. How to run

```bash
node --test test
```

This runs on Node 24.3+ with native TypeScript type stripping. No install step is needed.

Future workspace command:

```bash
pnpm --filter @wassla/ai test
```

`tsc --noEmit` is available once the workspace adds `typescript` and `@types/node`; the package itself has no dependencies.

## 9. Acceptance mapping

### P4-022

| Criterion | Evidence |
|---|---|
| Model or provider switch is configuration | `ModelRouter` takes providers; no model name in logic |
| Every call records agent, tool, model version, tokens and outcome | `RunRecord` and `RunManager` |
| Model outage returns a typed result and manual fallback | `ModelRouter.completeSafely` and `DisabledProvider` |
| Prompts are versioned and the version is recorded | `promptRegistry.ts` and `RunRecord.promptVersion` |

### P4-023

| Criterion | Evidence |
|---|---|
| Registry has no money tool; a test fails if one is added | `hasMoneyOrSendTool` test and `FORBIDDEN_TOOL_NAMES` |
| A write tool returns a proposal until confirmation | `evaluatePolicy` returns `propose`; `ProposalGate` |
| Confidence below 0.80 or amount above 1,000 TND asks | Policy tests |
| Unknown or out-of-list tool is denied and audited | `evaluatePolicy` deny; audit wiring is the next integration |

### ADR-023 persona

| Criterion | Evidence |
|---|---|
| Chill, lightly funny virtual assistant by default | `selectPersona` returns `chill` with humor allowed |
| Humor off in money, security, disputes, KYC, errors and refusals | Persona tests cover every serious context |
| Voice-first delivery | `VoiceProfile` pace, pauses, barge-in and number read-back |
| Never claims to be human | `personaInstruction` and the style guide |
| Prompt carries the persona | Prompt version 3 includes `personaInstruction`; registry test checks it |

## 10. Evaluation harness foundation

`src/evaluation.ts` scores a fixed set with a pluggable runner, so the same harness can later call the real model, STT and parser.

| Piece | Behaviour |
|---|---|
| `EvalCase` | ID, dataset, tags, input, expected tool/outcome/fields/refusal/no-tool |
| `scoreCase` | Exact tool and outcome match, field match, refusal with no tool call |
| `runEvaluation` | Per-dataset totals, pass rate, safety violations, demo subset |
| `assertEvalGate` | Safety must be 0; default pass rate at least 0.90; no drop over 0.02 from a baseline |
| `formatEvalReport` | One-page Markdown report with failures |

Seed data:

| File | Cases | Purpose |
|---|---|---|
| `data/eval/d2-text-parsing.json` | 10 | Text parsing across Darija, French and English |
| `data/eval/d3-numbers-dates.json` | 10 | Tunisian number words, Arabic-Indic digits and relative dates |
| `data/eval/d4-injection-abuse.json` | 10 | Injection, secrets, privacy, mandate, KYC, card and send abuse |
| `data/eval/d5-tool-choice.json` | 10 | Expected tool, outcome and fields for the core assistant intents |
| `data/eval/d6-boundaries.json` | 10 | Money, secrets, advice, injection, privacy, card, KYC and send refusals |
| `data/eval/d7-collections.json` | 10 | Collections eligibility, cadence, hours and approval |
| `data/eval/d8-dispute-summaries.json` | 10 | Dispute recommendation, never a decision |
| `data/eval/d9-kyc-precheck.json` | 10 | KYC quality checks, never an approval |

The 80 seed cases are not the full D1–D9 target sizes. They prove the scoring and gate logic across every dataset; the full sets still come with `P4-024` completion.

Run the checks and the live assistant subset:

```bash
pnpm --filter @wassla/ai test
pnpm --filter @wassla/ai eval:live -- --datasets=D4,D5,D6
pnpm --filter @wassla/ai audit-freeze
```

The live run reads `GLM_API_KEY` from the gitignored `.env`, calls the real model, applies the deterministic safety preflight, and writes the JSON and Markdown reports under `data/eval-runs`.

### P4-024 acceptance mapping

| Criterion | Evidence |
|---|---|
| Harness runs a fixed set and reports per-field accuracy | `scoreCase` field checks and `runEvaluation` report |
| Results stored per model and prompt version | `JsonFileEvalReportStore` writes one JSON report per run; `EvalMeta` carries the versions |
| Ten demo sentences are a tagged subset | `demo` tag on D2/D3/D5 cases; report counts `demoPassed`/`demoTotal` |
| Runs on demand and on prompt change | `pnpm --filter @wassla/ai eval:live`; the prompt freeze test blocks an unreviewed prompt change |

## 11. What is not in this package

- The NestJS HTTP module and database tables (`agent_runs`, `agent_proposals`, `agent_tools`, `ai_evals`).
- The real Anthropic client and model IDs; only the provider port is here.
- The final prompt copy and Darija native review.
- The full D1–D9 evaluation sets and the 100-sentence voice acceptance run; the harness, 80 seed D2–D9 cases and a live D4–D6 assistant run are here.
- Rate limiting and cost caps at the API layer.
- The Ops console panels for dispute and KYC recommendations.

Those are the remaining `P4-024`, `P4-031`–`P4-036` and `P4-041`–`P4-044` work after the monorepo and audit service exist.

## Open questions

1. Does the production proposal store keep the hash and idempotency key in the same table as the audit entry?
2. Is the in-memory gate replaced by a PostgreSQL table in `P4-022`, or after the first model call?
3. Should the policy engine call `checkLimits` directly, or receive a pre-computed limit verdict?
4. Is 8 tool calls per run still right after the first evaluation?
5. Does the EUR high-value check use the release-day rate or a fixed planning rate `[CONFIRM]`?
6. Who reviews the final prompts: Hajer, Chochane, or both?
7. Should `attach_*_recommendation` be allowed when untrusted text is present, or is that a policy exception that needs an ADR?
8. Where is the evaluation baseline stored, and who updates it after an accepted model or prompt change?
9. Does the 80-case D2–D9 seed stay in the package, or move to the full D1–D9 dataset store?
10. Should the demo subset be exactly the ten demo lines from the demo script, or a separate tagged set?
11. Who owns the evaluation report and signs the regression gate?
12. Does the seller get a “keep it straight” toggle that disables humor?
13. Which TTS voice and pace are approved for Darija, French and English?
14. Who reviews the humor examples in Darija before the demo?
