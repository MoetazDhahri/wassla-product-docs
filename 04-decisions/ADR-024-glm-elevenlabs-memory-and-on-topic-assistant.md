# ADR-024: GLM 4.7 Flash, ElevenLabs voice, memory and on-topic assistant

**Purpose:** record the provider and behavior choices for the virtual assistant: GLM 4.7 Flash for reasoning, ElevenLabs for voice, persistent memory, on-topic guardrails, and the friendly/cool/kind persona.
**Owner:** P4 (Business & Intelligence), with P3 and P2
**Related:** [AI module](../packages/ai/README.md) · [Voice module](../packages/voice/README.md) · [AI conversation style](../03-design/09-ai-conversation-style.md) · [ADR-023](ADR-023-voice-first-virtual-assistant-persona.md) · [ADR-010](ADR-010-ai-agent-guardrails.md) · [ADR-022](ADR-022-autonomous-ai-actions-and-bill-payments.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Tech stack BOM](../08-engineering-spec/01-tech-stack-bill-of-materials.md)

**Status:** Accepted for hackathon. Real-money A4 remains `[CONFIRM]`.
**Date:** 2026-12-05

## Context

The assistant needs a free, capable language model, a natural voice, persistent memory of the seller’s own business, and a guardrail against off-topic drift. The team selected GLM 4.7 Flash as the free model and ElevenLabs for speech. The product owner recorded internal approval for the autonomous direction; the partner bank, lawyer and regulator still have to approve real money.

The user also asked for a friendly, cool, kind assistant that keeps light humor, remembers the seller, and does not answer unrelated topics. The previous persona was chill but more reserved; this ADR widens the warmth while keeping the serious switch.

## Decision

1. **Language model.** Default to **GLM-4.7-Flash** from Z.ai at `https://api.z.ai/api/paas/v4/chat/completions`, model ID `glm-4.7-flash`, free in the current offer. The key is read from `GLM_API_KEY`; it is never committed. GLM-4.5-Flash is the free fallback when GLM-4.7-Flash returns 429; Anthropic remains a second fallback behind the same port `[CONFIRM]`.
2. **Voice output.** Use **ElevenLabs** text-to-speech, model `eleven_flash_v2_5`, REST endpoint `/v1/text-to-speech/{voice_id}`, key from `ELEVENLABS_API_KEY`. The key is stored in `.env` by the onboarding CLI and `.env` is gitignored.
3. **Voice personas.** Provide two named voices, one female and one male: **Yasmine** and **Adam**. The seller can switch to the opposite voice at any time; the assistant identity remains “the Wassla assistant”. Voice IDs come from `ELEVENLABS_VOICE_ID_FEMALE` and `ELEVENLABS_VOICE_ID_MALE`; public fallback IDs are `[CONFIRM]`.
4. **Voice-first.** Speech output follows the persona voice profile: relaxed pace, pauses after numbers and next steps, barge-in, and a typed fallback.
5. **Memory.** `MemoryStore` keeps the seller’s own conversation turns and structured facts with redaction, retention, forget and export. It never stores OTP, card data, full RIB, full ID number or another user’s data. “Remembers everything” means the seller’s own business context, not an unbounded sensitive log.
6. **On topic.** The assistant stays on Wassla and the seller’s business. Clearly unrelated requests are refused briefly and kindly, then redirected. The deterministic `topicGuard` and the prompt both enforce it.
7. **Persona.** Super friendly, kind, cool, chill and lightly funny by default. Humor is off in money, security, disputes, KYC, errors, refusals and distress; no emoji; no sarcasm at the user’s expense.
8. **Legal status.** Internal product approval is recorded. Real-money A4, partner-held funds and production AI remain `[CONFIRM]` with the bank, lawyer and regulator.
9. **UI.** Still frozen. This ADR covers backend/provider/behavior only.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **GLM-4.7-Flash + ElevenLabs + scoped memory** (chosen) | Free model, low-latency voice, local control over memory and guardrails | Provider data terms; voice ID selection; memory retention design |
| Claude only | Familiar, strong | Paid; conflicts with the free-model request |
| Browser speech synthesis | No key | Poor Darija quality, inconsistent across devices |
| No memory | Simplest, privacy-safe | Fails the “remembers me” promise |
| Unbounded memory | Literal “everything” | Privacy and retention risk; secrets and PII |
| No topic guard | Fewer refusals | Off-topic, unprofessional, prompt-injection surface |

## Consequences

**Good**

- The assistant can run on a free model and a natural voice.
- Two named voices give the seller a gender choice.
- Memory makes repeat tasks faster without keeping secrets.
- On-topic guardrails protect the brand and reduce prompt-injection surface.

**Bad**

- GLM and ElevenLabs data terms must be reviewed before real seller data.
- Two voices double the voice-QA work.
- Memory needs retention, consent and deletion UX.
- Strict topic blocking can occasionally refuse a legitimate question.

**Risks**

- The GLM key leaks in logs or the repo. Mitigation: env only, secret scan, no key in code.
- A voice ID is wrong for Darija. Mitigation: native listening test; env override.
- Memory stores sensitive text. Mitigation: redaction, retention, forget/export.
- An off-topic false positive frustrates a seller. Mitigation: block only clearly unrelated topics; fail open when unsure.

## Related rules, features and ADRs

- Rules: `BR-AI-01` to `BR-AI-18`, proposed `BR-MEM-01` to `BR-MEM-05`, `BR-TOP-01` to `BR-TOP-03`.
- Features: S-06, S-09, C-19, C-20.
- ADRs: ADR-010, ADR-011, ADR-015, ADR-022, ADR-023.

## Open questions

1. Does the GLM key work at `api.z.ai` and `open.bigmodel.cn`, and which base URL is the production one?
2. Which ElevenLabs voice IDs are approved for Darija, French and English?
3. Does ElevenLabs Flash v2.5 support Darija well enough, or is a different model needed?
4. What is the memory retention window: 30, 90 or 180 days?
5. Which topics are “clearly unrelated” versus “ask the seller to rephrase”?
6. Who signs the provider data terms: P2 or the lawyer?
7. Is internal approval enough to enable the simulated bill-payment agent in the demo?
