# ADR-010: AI agent guardrails

Purpose: record the controls that keep AI agents useful and unable to move money, leak data or follow hostile text.
Owner: P4
Related: [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) · [AI architecture](../02-architecture/07-ai-architecture.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Wassla ships agents for the seller assistant (S-09), collections (S-10), dispute help (S-11) and KYC pre-check (S-12). They read free text and voice, call tools, and talk to users in darija. Language models make mistakes, can be tricked by text hidden in messages or documents (prompt injection), and may be unavailable. Wassla handles money, identity documents and trust. The non-negotiable is that AI never moves money by itself (README, rule 5).

## Decision

1. **Tool allow-list.** Each agent has a fixed list of tools in a registry. Anything not on the list does not exist for that agent. Tools read data or create **drafts**. No agent has a tool that releases, refunds, withdraws, or otherwise moves funds (`BR-AI-03`).
2. **Policy engine.** Every tool call passes a policy check outside the model: allowed tool, allowed user and amount, rate limits, hours and frequency for reminders (`BR-AI-09`), and the thresholds that force a question (`BR-AI-01`).
3. **Confirmation gate on a screen.** Anything that creates, changes, shares or moves money is confirmed by the user on a screen, not in chat. The confirmation screen is drawn from the structured parameters held by the server, not from the model's wording, so the user sees what will really happen. OTP is added where a rule requires it.
4. **Outside text is data.** Buyer messages, document text, tracking pages and any retrieved content are marked as data, never treated as instructions (`BR-AI-05`). They cannot add tools, change recipients or change amounts without the confirmation gate.
5. **Recommend only for judgment calls.** Dispute and KYC helpers recommend; a human decides (`BR-AI-04`). No tax, legal or investment advice (`BR-AI-10`).
6. **Secrets stay out.** Agents never ask for passwords, OTPs or card numbers, and such text is removed from the conversation (`BR-AI-02`). Personal data sent to a model is minimized (`ADR-015`).
7. **Audit.** Every agent action is logged: who, which tool, summary of inputs, outcome, model version (`BR-AI-11`).
8. **Graceful failure.** If the model is unavailable, manual entry and typed input continue to work (`BR-AI-12`).
9. **Evaluation harness.** A fixed darija test set, including injection and abuse cases, is run before any model, prompt or tool change ships.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Allow-list, policy engine, screen confirmation, audit** (chosen) | Limits blast radius even if the model fails; explainable to the partner and regulators | Extra taps; more engineering; some flows feel slower |
| Broad tool access with rules written in the prompt | Fast to build; flexible | Prompt rules are not enforceable; injection can override |
| Confirmation inside chat | Smooth | A hostile or mistaken message can confirm itself; the user does not see real parameters |
| No agents | No AI risk | Loses the darija voice-first differentiator |
| Human review of every agent action | Very safe | Does not scale; defeats the purpose |

## Consequences

**Good**
- A wrong or hijacked agent can at worst produce a bad draft that a human must approve.
- The partner and the lawyer can inspect a short, testable rule set.

**Bad**
- Confirmation costs a tap; "confirm fatigue" may lead users to approve without reading.
- Maintaining the test set and policy rules is ongoing work.

**Risks**
- New injection techniques bypass marking of outside text. Mitigation: no money tools at all, confirmation drawn from server data, evaluation cases added after every incident (`RSK-16`).
- Wrong amounts from misheard numbers (`RSK-15`). Mitigation: confidence threshold and large-amount question (`BR-AI-01`), and the confirmation screen.
- Model version changes behavior silently. Mitigation: pin versions, evaluate before upgrade.

## Related rules, features and ADRs

- Rules: BR-AI-01 to BR-AI-12, BR-SEC-05, BR-CON-01.
- Features: S-06, S-09, S-10, S-11, S-12, C-11, C-12.
- ADRs: [ADR-011](ADR-011-darija-speech-strategy.md), [ADR-013](ADR-013-offline-first-scope.md), [ADR-015](ADR-015-data-residency-and-privacy.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- A red-team test or real incident shows an agent produced a harmful action, even as a draft.
- We consider giving any agent a tool that has a financial effect (this requires a new ADR and a lawyer).
- Regulation or the partner sets rules on automated decisions or on AI use with customer data `[CONFIRM]`.
- The model provider changes terms or data handling.

## Open questions

- Which tools exist for each agent (the full registry belongs in the AI architecture file)?
- How do we measure confirm fatigue in the pilot?
- Are audit logs of agent conversations retained, and for how long `[CONFIRM]`?
