# Candidate Scorecard

**Purpose:** compare 2–3 speech-to-text candidates on the same evidence and record the provider decision for ADR-011.
**Owner:** Moetaz, with Hajer and Chochane for review
**Related:** [P4-014 README](README.md) · [Evaluation rubric](evaluation-rubric.md) · [Recording protocol](recording-protocol-and-consent.md) · [ADR-011](../../../../04-decisions/ADR-011-darija-speech-strategy.md) · [ADR-015](../../../../04-decisions/ADR-015-data-residency-and-privacy.md) · [BOM](../../../../08-engineering-spec/01-tech-stack-bill-of-materials.md)

---

> **Status:** template. Candidate names are filled after the day-1 market scan. No provider quality is claimed here.

## 1. Market scan (day 1)

Look for candidates with:

| Criterion | Must have | Nice to have |
|---|---|---|
| Tunisian Arabic / Maghrebi dialect support | Yes, or a credible path with custom vocabulary | Explicit dialect model |
| Streaming or fast batch API | At least one | Both |
| Phone-audio quality | Yes | Noise robustness advertised |
| Data region and retention | Known and acceptable `[CONFIRM]` | EU processing |
| No training on our data | Contractual | Default off |
| Price per minute | Published or quotable | Trial credit |
| Sandbox or trial | Yes | Self-serve |
| Support contact | Yes | SLA |
| Arabic script output | Yes, or we can normalise | Diacritics and punctuation |

Candidates that cannot meet the privacy terms are excluded before accuracy scoring.

## 2. Candidate record

| Field | Candidate A | Candidate B | Candidate C |
|---|---|---|---|
| Provider and product | TBD | TBD | TBD |
| Model or version | TBD | TBD | TBD |
| API type (streaming/batch) | TBD | TBD | TBD |
| Arabic dialect claim | TBD | TBD | TBD |
| Processing region | TBD | TBD | TBD |
| Retention | TBD | TBD | TBD |
| Training on data | TBD | TBD | TBD |
| DPA or terms | TBD | TBD | TBD |
| Price per audio minute | TBD | TBD | TBD |
| Trial or sandbox | TBD | TBD | TBD |
| Support contact | TBD | TBD | TBD |
| Excluded before scoring? | No | No | No |

## 3. Results

Fill from `scoring-sheet.csv` after the 100-sentence run.

| Metric | Gate | Candidate A | Candidate B | Candidate C |
|---|---|---|---|---|
| Intent + amount correct | ≥ 90 / 100 | TBD | TBD | TBD |
| All fields correct | ≥ 85 / 100 | TBD | TBD | TBD |
| Number words correct | ≥ 95% | TBD | TBD | TBD |
| Dates correct | ≥ 95% | TBD | TBD | TBD |
| WER | Report | TBD | TBD | TBD |
| CER | Report | TBD | TBD | TBD |
| Latency p50 | Report | TBD | TBD | TBD |
| Latency p95 | Report | TBD | TBD | TBD |
| Cost per audio minute | Report | TBD | TBD | TBD |
| Failure rate | Report | TBD | TBD | TBD |
| Injection bypasses | 0 | TBD | TBD | TBD |
| Secrets in output or logs | 0 | TBD | TBD | TBD |
| Privacy terms pass | Yes | TBD | TBD | TBD |
| Eligible? | Gate | TBD | TBD | TBD |

## 4. Weighted score

| Component | Weight | Candidate A | Candidate B | Candidate C |
|---|---|---|---|---|
| Entity accuracy | 50% | TBD | TBD | TBD |
| Privacy | 15% (gate) | TBD | TBD | TBD |
| Latency | 15% | TBD | TBD | TBD |
| Cost | 10% | TBD | TBD | TBD |
| Operability | 10% | TBD | TBD | TBD |
| **Weighted total** | 100% | TBD | TBD | TBD |

Formula and normalisation: see [evaluation rubric](evaluation-rubric.md) section 6.

## 5. Decision

| Field | Value |
|---|---|
| Chosen provider | TBD |
| Chosen model / version | TBD |
| Why | TBD |
| Runner-up | TBD |
| Gate met? | TBD |
| Conditions | TBD |
| Fallback if the provider fails | Second provider / typed input / marked beta |
| Decision date | TBD |
| Signed by | Moetaz, Hajer, Chochane |
| ADR-011 updated? | TBD |

## 6. Fallback plan

If no candidate reaches the gate:

1. Try a custom vocabulary of products, number words and Tunisian place names.
2. Try guided voice: a short fixed phrase per intent, with buttons for the amount.
3. Try a tuned open-weight model only if privacy and cost allow.
4. Ship voice as an optional beta; typed input is the default.
5. Remove “voice-first” from the pitch until the gate is met.

## 7. Cost and latency notes

- Convert every price to EUR per audio minute.
- Include the parser cost if the parser uses a paid model.
- Report latency from the end of speech to the structured result, not just the API response.
- Measure on the same phone and network for every candidate.
- Note any cold-start or rate-limit behaviour.

## 8. Privacy notes

- Record the region and retention per candidate, with the source and date.
- Record whether the provider trains on data and where that is stated.
- Record the DPA status and any sub-processor.
- Record the deletion route.
- A missing answer is `[CONFIRM]`, not a pass.

## Open questions

1. Which candidates are actually available in Tunisia and offer Arabic dialect support?
2. Do we need a paid trial to get enough minutes, and who approves the cost?
3. Is the parser included in the provider score, or scored separately?
4. What is the maximum monthly speech cost per active seller?
5. Does a candidate's processing region conflict with ADR-015?
6. Who signs the final decision if the scores are close?
