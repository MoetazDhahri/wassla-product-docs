# ADR-011: Darija speech strategy (benchmark first, typed fallback always)

Purpose: record how we choose a speech-to-text provider for Tunisian Arabic, and what happens if none is good enough.
Owner: P4
Related: [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) · [AI architecture](../02-architecture/07-ai-architecture.md) · [i18n, RTL, accessibility and voice UX](../03-design/06-i18n-rtl-accessibility-and-voice-ux.md) · [Testing and quality](../02-architecture/10-testing-and-quality.md)

**Status:** Proposed. The provider decision is pending the benchmark.
**Date:** 2026-12-05

## Context

Voice in darija is one of Wassla's three differentiators (vision file). Sellers speak a mix of Tunisian Arabic and French, use number words such as "alfeyn" and "miya w khamsin", and say dates like "el bareh" (`BR-AI-07`). General speech services are not guaranteed to handle this. We do not know yet which provider works best, and we should not guess. The team split already commits to a benchmark in week 1.

## Decision

1. **Benchmark 2 to 3 candidate providers** on a fixed set of **100 real darija sentences** recorded by different speakers and regions, with phone microphones, some background noise, and Arabic-French mixing.
2. The test set covers every intent the assistant supports: record a sale, record an expense, create a link, ask about status, explain a fee. Each sentence has a written reference answer for the intent, the amount and the other fields.
3. **Acceptance follows `BR-AI-08`:** at least 90 of 100 correct on type and amount, and at least 85 of 100 correct on all fields.
4. Metrics recorded per provider: type and amount accuracy, all-field accuracy, number-word accuracy, delay from end of speech to text, cost per minute, where audio is processed and how long it is kept `[CONFIRM]`, and behavior on low-quality audio.
5. **Typed input is always available**, in the same screen, and is the fallback if speech fails, is unavailable, or is declined by the user (`BR-AI-12`).
6. Whatever the transcription quality, the parsed result goes through the confirmation gate (`ADR-010`). Low confidence triggers a question (`BR-AI-01`).
7. The transcription step sits behind a provider interface in the AI architecture, so the choice can change without touching agents.
8. If no provider reaches `BR-AI-08`: ship voice as an optional, clearly marked beta, keep typed entry as the default, and do not claim voice-first in the pitch.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Benchmark 2 to 3 providers, choose by data** (chosen) | Evidence over assumption; clear acceptance rule; fallback defined | Costs recording and scoring time in week 1 |
| Choose the best-known provider without testing | Zero delay | Risk of poor darija accuracy discovered late |
| Send audio directly to a multimodal language model, no separate speech step | Fewer moving parts | Cannot be compared easily; cost, data handling and accuracy unknown; can be added as a candidate in the benchmark |
| On-device speech recognition | Works offline; audio stays on the phone | Darija support unknown; heavy on low-end devices |
| No voice, typed only | Simplest and most reliable | Loses the differentiator and the 60-second link target (`BR-DEM-04`) for non-typists |

## Consequences

**Good**
- The pitch only claims what the numbers support.
- The benchmark set becomes the regression suite for speech and parsing.

**Bad**
- Collecting 100 real recordings needs real speakers and consent for use.
- Results may force a late change of provider.

**Risks**
- Recorded test data includes personal voices. Mitigation: consent, no personal details in the sentences, store privately (`ADR-015`).
- The test set is too easy or from too few speakers. Mitigation: define speaker and region coverage before recording (`RSK-17`).
- Voice data processed outside the chosen region. Mitigation: ask each provider where audio is processed and retained `[CONFIRM]` (`RSK-39`).

## Related rules, features and ADRs

- Rules: BR-AI-01, BR-AI-07, BR-AI-08, BR-AI-12, BR-DEM-04.
- Features: S-06, S-09, S-15 (offline voice entries).
- ADRs: [ADR-010](ADR-010-ai-agent-guardrails.md), [ADR-013](ADR-013-offline-first-scope.md), [ADR-014](ADR-014-i18n-and-rtl-first-class.md), [ADR-015](ADR-015-data-residency-and-privacy.md).

## Review trigger

- Benchmark results are in (this ADR moves to Accepted with the named provider).
- A provider changes its model, price or data terms.
- Pilot sellers show real accuracy lower than the benchmark.
- A new provider with explicit Tunisian Arabic support appears.

## Open questions

- Who records the 100 sentences, and from which regions?
- Which 2 to 3 providers are candidates (to be named after a short market check)?
- Is audio kept after transcription for evaluation, and with which consent text?
