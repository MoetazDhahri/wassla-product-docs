# Benchmark Results Report Template

**Purpose:** the one-page final report for `P4-014`, filled after the 100-sentence run and used to update ADR-011.
**Owner:** Moetaz, with Hajer and Chochane
**Related:** [P4-014 README](README.md) · [Evaluation rubric](evaluation-rubric.md) · [Candidate scorecard](candidate-scorecard.md) · [ADR-011](../../../../04-decisions/ADR-011-darija-speech-strategy.md) · [AI architecture](../../../../02-architecture/07-ai-architecture.md) · [Decision closure register](../../../../08-engineering-spec/11-decision-closure-register.md)

---

> **Status:** template. Replace every `TBD` with evidence and link the source. Do not delete a failed gate; explain it.

## 1. Run summary

| Field | Value |
|---|---|
| Run date | TBD |
| Benchmark lead | Moetaz |
| Acceptance set version | TBD |
| Parser version | TBD |
| Candidates evaluated | TBD |
| Sentences scored | TBD |
| Speakers | TBD |
| Regions | TBD |
| Conditions | TBD |
| Audio retained? | TBD (consent reference) |

## 2. Dataset coverage

| Intent | Planned | Recorded | Valid |
|---|---|---|---|
| Sale | 40 | TBD | TBD |
| Expense | 20 | TBD | TBD |
| Link | 20 | TBD | TBD |
| Order status | 10 | TBD | TBD |
| Fee explanation | 10 | TBD | TBD |
| **Total** | **100** | **TBD** | **TBD** |

| Coverage | Planned | Actual |
|---|---|---|
| Speakers | 20 | TBD |
| Regions | 4 | TBD |
| Genders | balanced | TBD |
| Age bands | spread | TBD |
| Quiet / street / market / vehicle | balanced | TBD |
| Sentences with a spoken number word | at least 30 | TBD |
| Sentences with Arabic-French mixing | at least 20 `[PROPOSED]` | TBD |

## 3. Gate results

| Metric | Gate | Candidate A | Candidate B | Candidate C |
|---|---|---|---|---|
| Intent + amount correct | ≥ 90 / 100 | TBD | TBD | TBD |
| All fields correct | ≥ 85 / 100 | TBD | TBD | TBD |
| Number words correct | ≥ 95% `[PROPOSED]` | TBD | TBD | TBD |
| Dates correct | ≥ 95% `[PROPOSED]` | TBD | TBD | TBD |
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
| **Total** | 100% | TBD | TBD | TBD |

## 5. Privacy and cost

| Item | Candidate A | Candidate B | Candidate C |
|---|---|---|---|
| Processing region | TBD | TBD | TBD |
| Retention | TBD | TBD | TBD |
| Training on data | TBD | TBD | TBD |
| DPA or terms | TBD | TBD | TBD |
| Price per minute | TBD | TBD | TBD |
| Estimated monthly cost at pilot volume | TBD | TBD | TBD |

## 6. Recommendation

| Field | Value |
|---|---|
| Recommendation | TBD |
| Why | TBD |
| Runner-up | TBD |
| Gate met? | TBD |
| Conditions or caveats | TBD |
| Fallback | Second provider / typed input / marked beta |
| Confidence | TBD |

## 7. ADR-011 update

| Field | Value |
|---|---|
| New status | Proposed / Accepted |
| Provider and model | TBD |
| Date | TBD |
| Evidence link | TBD |
| Review trigger | Provider model, price or terms change |
| Decision register | `DC-07`, `DC-18` updated |

## 8. Sign-off

| Role | Person | Date | Signature or note |
|---|---|---|---|
| Benchmark lead | Moetaz | TBD | TBD |
| Golden set and UX | Hajer | TBD | TBD |
| Privacy | Chochane | TBD | TBD |
| Native Darija review | TBD | TBD | TBD |

## Open questions

1. Does the report need a separate appendix with the per-sentence scores, or is the CSV link enough?
2. Who publishes the report to the team, and where?
3. If the gate is missed, who decides between a beta, guided voice and typed-only?
4. Is the provider decision reversible without changing the parser or the UX?
5. What is the next review date after the pilot starts?
