# Recording Protocol and Consent

**Purpose:** run the Darija benchmark sessions consistently, lawfully and without personal data, so the 100-sentence acceptance set is comparable across speakers and candidates.
**Owner:** Moetaz, with Chochane for privacy review
**Related:** [P4-014 README](README.md) · [Evaluation rubric](evaluation-rubric.md) · [ADR-011](../../../../04-decisions/ADR-011-darija-speech-strategy.md) · [ADR-015](../../../../04-decisions/ADR-015-data-residency-and-privacy.md) · [Security and privacy](../../../../02-architecture/08-security-and-privacy.md) · [Content and microcopy](../../../../03-design/07-content-and-microcopy.md)

---

> **Status:** `[PROPOSED]` protocol. The consent wording needs a native Darija version and a legal check before real recordings outside the team.

## 1. What is collected

| Item | Collected | Stored with audio | Notes |
|---|---|---|---|
| Speaker ID | Yes | Yes | `SPK-01`; no name |
| Region | Yes | Yes | Tunis, Sfax, Sousse, inland |
| Gender | Yes, self-declared | Yes | Aggregate only; no inference |
| Age band | Yes, optional | Yes | 18–24, 25–34, 35–44, 45–54, 55+ |
| Recording condition | Yes | Yes | Quiet, street, market, vehicle |
| Device model | Yes | Yes | Needed for microphone quality |
| Audio | Yes | Private bucket | Never in git |
| Gold transcript | Yes | Labels file | Produced after recording |
| Contact | Optional | No | Kept separately only if the speaker wants deletion updates |

No names, phone numbers, email, OTP, card number, RIB, ID number or customer data in the audio. If a speaker says one by mistake, stop, delete the take and record again.

## 2. Consent script (English)

Read this before recording. Give the speaker a copy.

> “We are testing speech recognition for Tunisian Arabic for a payment app. We will record you saying 5 short sentences about selling products. The recordings are used only to test which speech service understands Darija best. We do not need your name, phone number or any customer information. The audio is stored privately and is not published. You can stop at any time. After the test, we will [keep the audio for 30 days / delete the audio and keep only the text labels]. Do you agree to take part?”

Record the consent answer (yes/no) separately from the sentence audio, or keep a written consent note with the speaker ID. Do not store the consent in git.

## 3. Consent script (French draft)

> « Nous testons la reconnaissance vocale en arabe tunisien pour une application de paiement. Nous allons vous enregistrer en train de dire 5 phrases courtes sur la vente de produits. Les enregistrements servent uniquement à comparer des services de reconnaissance vocale. Nous n’avons pas besoin de votre nom, de votre numéro de téléphone ni d’informations sur des clients. L’audio est stocké en privé et ne sera pas publié. Vous pouvez arrêter à tout moment. Après le test, nous allons [garder l’audio 30 jours / supprimer l’audio et garder seulement les annotations]. Acceptez-vous de participer ? »

## 4. Consent script (Darija)

`[CONFIRM]` — translate the French script into natural Tunisian Darija and have a native speaker review it before use. Do not improvise the consent on the day.

## 5. Session steps

1. Greet the speaker; confirm they are 18 or older.
2. Read the consent script; record the yes/no separately.
3. Assign the next speaker ID from `speaker-coverage.csv` and fill the session log.
4. Test the microphone with a discarded sentence.
5. Open the `sentence-inventory.csv` rows assigned to this speaker.
6. Read the English scenario prompt once; the speaker answers naturally in Darija.
7. Keep the expected amount, quantity and product visible.
8. Ask the speaker to say the amount the way they would say it to a customer. Do not coach a specific number word; at least 30 of the 100 sentences must contain a natural number word (`BR-AI-07`).
9. Record up to 30 seconds; stop after the natural sentence.
10. Retake only for technical failure (no audio, clipping, background drowns the voice).
11. Save and label each file immediately.
12. Fill the session log’s consent, retention, file count and upload status.
13. At the end, reconfirm the retention choice and give the contact route.

## 6. File naming and metadata

```
spk-<id>_<region>_<condition>_<sentence-id>.m4a
```

Example: `spk-07_sfax_street_sale-012.m4a`

| Field | Values |
|---|---|
| `speaker_id` | `SPK-01` to `SPK-20` |
| `region` | `tunis`, `sfax`, `sousse`, `inland` |
| `condition` | `quiet`, `street`, `market`, `vehicle` |
| `sentence_id` | `S01`–`S40`, `E01`–`E20`, `L01`–`L20`, `Q01`–`Q10`, `F01`–`F10` |

Store the mapping of speaker ID to consent in a separate private file, not with the audio labels.

## 7. Audio quality checklist

- [ ] Voice is clear and not clipped.
- [ ] The full sentence is captured.
- [ ] Background noise is real but does not drown the voice.
- [ ] The phone is held naturally, not placed on a table for every take.
- [ ] No personal data was spoken.
- [ ] The file opens and its duration is under 30 seconds.
- [ ] The metadata row is filled.

## 8. Transcription and annotation

1. Use a strong commercial STT or a human transcription pass to produce the first draft; the gold transcript is the human-reviewed version, not the tool output.
2. Two annotators independently produce the transcript and the structured fields.
3. Normalise per the rubric: number words to digits, dates to a standard form, Arabic/French script as spoken.
4. Compare the two annotations; disagreements go to a third adjudicator.
5. Store only the gold transcript, the two annotation statuses and the adjudication outcome.
6. The 100 acceptance sentences are frozen after adjudication; later changes create a new version.

## 9. Storage and retention

| Data | Storage | Access | Retention |
|---|---|---|---|
| Raw audio | Private encrypted bucket | Moetaz, annotators, Chochane | 30 days after the decision if consent allows; otherwise delete after transcription |
| Transcripts and labels | Private repository or database export | Moetaz, Hajer, annotators | Keep for the benchmark report and regression set |
| Consent records | Separate private store | Chochane | Per the consent and legal advice `[CONFIRM]` |
| Scores | Repository | Team | Keep with the report |

Deletion: remove the audio object and its versions; keep the sentence ID, labels and scores. Record the deletion date and who performed it.

## 10. Provider data terms checklist

For each candidate, record:

- [ ] Where audio is processed (region/country).
- [ ] Retention period and whether the provider stores audio.
- [ ] Training on customer data: off or contractual opt-out.
- [ ] Sub-processors named.
- [ ] DPA or equivalent available.
- [ ] Deletion route and confirmation.
- [ ] Sandbox or trial available.
- [ ] Price per audio minute and any minimum.
- [ ] Latency from the provider's status or a live test.
- [ ] Support and incident contact.

A candidate that cannot meet the privacy terms is excluded before accuracy scoring, not after.

## 11. Failure and incident rules

| Situation | Action |
|---|---|
| Speaker withdraws consent | Stop, delete audio, keep no transcript unless they agree |
| Personal data spoken | Delete the take, record again, note the incident without the data |
| Audio upload fails | Keep the local file encrypted; retry; do not email it |
| Provider terms unclear | Mark the candidate `[CONFIRM]`; do not send real audio |
| Annotators disagree on a field | Third adjudicator; if still unclear, mark the sentence `excluded` and replace it |
| More than 10 sentences excluded | Pause scoring; fix the inventory or recording quality |

## Open questions

1. Is written consent enough, or does the team want a recorded verbal consent for every speaker?
2. What retention choice is offered to speakers: 30 days or delete after transcription?
3. Who is the data controller for the recordings: Wassla or the team member running the session?
4. Is a DPA needed with the transcription tool used for the first draft?
5. Where is the private bucket hosted, and who has deletion rights?
6. Does the native reviewer approve the Darija consent script before the first session?
7. Are speakers paid, and does that change the consent or the record?
