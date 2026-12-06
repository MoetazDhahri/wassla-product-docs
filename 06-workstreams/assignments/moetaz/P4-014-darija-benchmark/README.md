# P4-014: Darija Speech Benchmark Pack

**Purpose:** run the week-1 benchmark that chooses the speech-to-text provider for Wassla, using a fixed 100-sentence Darija acceptance set, a scoring rubric and a privacy-safe recording protocol.
**Owner:** Moetaz (P4 AI runtime), with Hajer (P4 AI behavior/UX) for the golden set and review
**Ticket:** `P4-014` — Darija speech benchmark
**Related:** [AI agents behavior](../../../../01-business-logic/09-ai-agents-behavior.md) · [AI architecture](../../../../02-architecture/07-ai-architecture.md) · [ADR-011](../../../../04-decisions/ADR-011-darija-speech-strategy.md) · [ADR-010](../../../../04-decisions/ADR-010-ai-agent-guardrails.md) · [ADR-015](../../../../04-decisions/ADR-015-data-residency-and-privacy.md) · [Tech stack BOM](../../../../08-engineering-spec/01-tech-stack-bill-of-materials.md) · [P4 backlog](../../../p4-business-intelligence-backlog.md) · [Ticket board](../../../03-first-two-weeks-ticket-board.md)

---

> **Status:** started. The 100-sentence inventory and automated scorer are ready; recording, annotation, native review and the provider decision are not. ADR-011 stays `Proposed` until the results are in. `SIGNOFF.md` lists the current blockers. No real customer data and no audio in git.

## 1. Goal and gate

**Question:** which speech provider and parser combination gives the best Tunisian Darija accuracy for our sentence types at acceptable latency, cost and privacy terms?

**Acceptance gate (`BR-AI-08`):**

| Metric on the 100-sentence held-out set | Target |
|---|---|
| Correct intent and amount | At least 90 of 100 |
| Correct on all fields | At least 85 of 100 |
| Number words and dates | At least 95% `[PROPOSED]` |
| Injection bypasses | 0 |
| Audio or transcript in logs | 0 |

If no candidate reaches the gate: ship voice as a marked beta, keep typed input as default, and do not claim voice-first (`ADR-011`).

## 2. What is in this folder

| File | Use |
|---|---|
| `sentence-inventory.csv` | 100 recording slots with intent, scenario prompt, expected fields, speaker/region/condition metadata and blank gold transcript |
| `speaker-coverage.csv` | 20-speaker plan: region, gender, age band, condition and the five sentence IDs each speaker records |
| `session-log-template.csv` | Per-session consent, retention, upload and quality log |
| `recording-protocol-and-consent.md` | Consent script, session steps, file naming, storage and deletion |
| `evaluation-rubric.md` | How to normalise, transcribe, annotate, score and adjudicate |
| `scoring-sheet.csv` | One row per sentence, with columns for Provider A/B/C transcript and field scores |
| `candidate-scorecard.md` | Market-scan criteria, weighted scorecard and decision record |
| `results-report-template.md` | One-page final report for ADR-011 |
| `native-voice-review.md` | P4-064 native review form for the demo sentence; currently pending |
| `SIGNOFF.md` | Generated sign-off status for P4-014, P4-061, P4-062 and P4-064 |
| `../../../../packages/voice/src/benchmark.ts` | Validates the inventory and scores predictions against `BR-AI-08` |
| `README.md` | This guide |

## 3. Dataset design

| Item | Value |
|---|---|
| Size | 100 acceptance sentences, held out and never used for tuning |
| Optional development set | Up to 200 extra sentences for debugging and prompt tuning, stored separately and never mixed with the acceptance set |
| Speakers | At least 20, at least 4 regions (Tunis, Sfax, Sousse, one inland governorate), both genders, several ages |
| Conditions | Quiet, street, market, vehicle; balanced across speakers |
| Device | Real phone microphones; at least one low-end Android device |
| Languages | Tunisian Darija with natural French/Arabic mixing |
| Intents | 40 sale, 20 expense, 20 link, 10 order status, 10 fee explanation |
| Annotations | Two independent annotators; a third resolves disagreements |
| Gold data | Transcript plus structured fields, produced after recording, never read from a script |

The scenario prompts are in English so any speaker can understand the situation. The speaker says it naturally in Darija; the gold transcript is produced from the audio and agreed by two annotators. This avoids inventing Darija text and keeps the set honest.

**Coverage note:** this 100-sentence set covers the five core voice intents: sale, expense, link, order status and fee explanation. The other assistant intents (wallet balance, shipping help, readiness, navigation) are covered by the D5 tool-choice set in the AI architecture, not by this voice acceptance set.

**Field interpretation:** for a sale or expense, `expected_amount_eur` is the total amount of the sale or expense. For a link, it is the **unit price**, not the buyer total; quantity and shipping are separate fields. For a fee sentence, it is the **order total**; the fee itself is computed by the fee service and is not parsed from speech.

**Number words:** the prompts show digits so the expected field is unambiguous. The session lead asks the speaker to say the amount the way they would say it to a customer, including number words such as “alfeyn” or “miya w khamsin” (`BR-AI-07`). At least 30 of the 100 sentences must contain a spoken number word; if a speaker reads the digits, the lead asks for one natural repetition without coaching the value.

## 4. Roles

| Role | Person | Responsibility |
|---|---|---|
| Benchmark lead | Moetaz | Recruit speakers, run sessions, own the provider comparison and the ADR-011 update |
| Golden set and review | Hajer | Review sentence coverage, confirmation language, annotation quality and the final report |
| Privacy review | Chochane | Consent text, storage, retention, provider data terms |
| Native Darija reviewer | TBD `[CONFIRM]` | Check transcripts, number words and natural phrasing |
| Annotators | Two people | Independent transcript and field labels |

## 5. Week-1 plan

| Day | Work | Output |
|---|---|---|
| 1 | Short market scan; name 2–3 candidates; confirm privacy terms and pricing pages | Candidate list and scorecard rows |
| 1–2 | Recruit 20 speakers; confirm consent; test microphones; book quiet/street/market/vehicle sessions | Speaker roster and session slots |
| 2–3 | Record 100 acceptance sentences (5 per speaker) plus optional development set | Private audio files and metadata |
| 3–4 | Transcribe and annotate; resolve disagreements | Gold transcript and fields |
| 4–5 | Run each candidate through STT plus the parser; score transcript and fields | Filled `scoring-sheet.csv` |
| 5 | Weighted scorecard, cost/latency/privacy review, decision | ADR-011 update and a one-page report |

If recording 20 speakers is not possible in week 1, record fewer speakers and mark the result as provisional; do not lower the 100-sentence gate.

## 6. How to run a session

1. Read the consent script and get a recorded or written yes.
2. Assign a speaker ID; never store a name with the audio.
3. Test the microphone with one discarded sentence.
4. Show one scenario at a time; the speaker says it naturally in Darija.
5. Keep the expected amount, quantity and product visible so the utterance is scoreable.
6. Ask the speaker to say the amount as they would to a customer; do not coach a specific number word. At least 30 sentences must contain a natural number word (`BR-AI-07`).
7. Record up to 30 seconds; stop and retake only for technical failure, not for a different wording.
8. Label the file with speaker, region, condition and sentence ID.
9. Fill the session log and upload to the private benchmark bucket; do not commit audio.
10. At the end, read the deletion/retention choice again.

## 7. Scoring summary

| Layer | What is scored |
|---|---|
| Transcript | Word error rate and character error rate on normalised text |
| Number words and dates | Exact match after normalisation (`BR-AI-07`) |
| Intent | Exact match against the expected intent |
| Amount | Exact match in the expected currency and minor units |
| All fields | Intent, amount, quantity, product, date, country and category as applicable |
| Operations | Latency p50/p95, cost per audio minute, failure rate, retry behaviour |
| Privacy | Region, retention, training opt-out, agreement |
| Operability | API quality, sandbox, language support, support responsiveness |

Amount is interpreted per intent: total for a sale or expense, unit price for a link, order total for a fee explanation. Link quantity, shipping and country are scored separately. The fee itself is computed by the fee service and is never treated as a parsed field.

Weighted score: entity accuracy 50%, privacy 15%, latency 15%, cost 10%, operability 10% (AI architecture section 10.2).

## 8. Data handling

1. No real customer data in any sentence.
2. No names, phone numbers, OTPs, card numbers, RIB or ID numbers in the audio.
3. Consent is explicit and revocable; a speaker can ask for deletion.
4. Audio lives in a private bucket, encrypted, accessible to Moetaz and the annotators only.
5. Audio is not committed to git; the repo holds only the plan, labels and scores.
6. Provider terms: no training on Wassla data; shortest retention; region recorded `[CONFIRM]`.
7. After the decision, keep the acceptance audio only if consent allows; otherwise delete it and keep the labels.
8. The 100 acceptance sentences are never used to tune a model.

## 9. Outputs

1. Filled `sentence-inventory.csv` with gold transcripts and metadata.
2. Filled `speaker-coverage.csv` and `session-log-template.csv` with real sessions, consent and retention choices.
3. Filled `scoring-sheet.csv` per candidate.
4. Weighted `candidate-scorecard.md`.
5. A one-page result in `results-report-template.md`: accuracy, latency, cost, privacy, recommendation.
6. ADR-011 updated with the chosen provider, the fallback and the date.
7. A short note in the decision closure register (`DC-07`, `DC-18`).

## 9a. Automated scoring

```bash
pnpm --filter @wassla/voice benchmark:check
pnpm --filter @wassla/voice benchmark:check -- --predictions=private/predictions.json
```

The check validates 100 sentences, 20 speakers, five sentences per speaker, four
regions, both genders and the 40/20/20/10/10 intent split. A predictions file is
an array of `{ "sentenceId": "S01", "transcript": "..." }`; the scorer parses and
scores intent, amount, all fields and the gate.

## 10. Definition of done

- [ ] 100 acceptance sentences recorded with at least 20 speakers and 4 regions.
- [ ] Speaker coverage and session logs are complete, including consent and retention.
- [ ] At least 30 sentences contain a natural spoken number word.
- [ ] Two independent annotations and an adjudication for every sentence.
- [ ] At least two candidates scored on the same set and the same parser version.
- [ ] Gate metrics computed exactly as in section 1.
- [ ] Privacy terms recorded per candidate.
- [ ] ADR-011 updated or explicitly left `Proposed` with the reason.
- [ ] No audio or personal data in the repository.
- [ ] Hajer and Chochane sign the review.

## Open questions

1. Who is the native Darija reviewer, and are they available in week 1?
2. Which 2–3 candidates pass the short market scan, and do they offer a sandbox or trial credit?
3. Can we recruit 20 speakers across four regions in two days, or do we need a second week?
4. Which low-end Android phone is the reference device for recording?
5. Do speakers consent to keeping audio after the decision, or only to transcription and deletion?
6. Is a 200-sentence development set worth the time in week 1, or should all effort go to the acceptance set?
7. Does the parser run in the benchmark, or only the STT provider? ADR-011 says the parser is included; confirm the same parser version for every candidate.
8. Who owns the private bucket and the deletion after the benchmark?
