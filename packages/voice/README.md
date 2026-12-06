# @wassla/voice

**Purpose:** the non-UI voice backend foundation for the virtual assistant: a speech-provider port, a Tunisian Darija number and date normalizer, an intent parser, a fallback router and typed fallback signals.
**Owner:** Moetaz (AI runtime), with Hajer (AI UX and Darija review)
**Tickets:** `P4-014` benchmark scoring · `P4-031` speech-to-text service · `P4-033` intent, amount and date parsing · `P4-064` demo sentence and typed fallback
**Related:** [AI architecture](../../02-architecture/07-ai-architecture.md) · [Provider and voice decision](../../04-decisions/ADR-024-glm-elevenlabs-memory-and-on-topic-assistant.md) · [AI agents behavior](../../01-business-logic/09-ai-agents-behavior.md) · [AI conversation style and voice persona](../../03-design/09-ai-conversation-style.md) · [Darija speech ADR](../../04-decisions/ADR-011-darija-speech-strategy.md) · [Voice persona ADR](../../04-decisions/ADR-023-voice-first-virtual-assistant-persona.md) · [P4 backlog](../../06-workstreams/p4-business-intelligence-backlog.md) · [AI module](../ai/README.md) · [Darija benchmark](../../06-workstreams/assignments/moetaz/P4-014-darija-benchmark/README.md)

---

> **Status:** `[PROPOSED]` foundation. ElevenLabs Scribe speech-to-text and ElevenLabs Flash text-to-speech sit behind ports; the benchmark still chooses the speech provider. No audio is stored and no screen is built. `BR-AI-08` acceptance comes from the `P4-014` recordings and native review.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Speech port | `src/provider.ts` | `SpeechProvider` interface, disabled provider, fake provider, fallback router |
| ElevenLabs STT | `src/elevenLabsProvider.ts` | Scribe v3 via `/v1/speech-to-text`; zero-logging is the default and requires an enterprise plan, `ELEVENLABS_STT_ENABLE_LOGGING=true` is local-smoke only; fails closed |
| Azure STT | `src/azureProvider.ts` | Azure Speech REST with `ar-TN`, WAV input; F0 gives 5 hours/month free; reads `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` |
| Consensus router | `src/consensusProvider.ts` | Runs Scribe plus other STT candidates and picks the transcript the parser understands best, with a token-agreement bonus |
| Local HTTP STT | `src/httpProvider.ts`, `scripts/tunispeech-server.py` | Plugs the free TuniSpeech Whisper model into the consensus without a cloud key |
| Benchmark scorer | `src/benchmark.ts`, `scripts/score-benchmark.mjs` | Validates the 100-sentence/20-speaker inventory, scores WER/CER, intent, amount and all fields, applies the `BR-AI-08` gate |
| Demo fixture | `data/demo.json` | Spoken Darija and typed fallback parse to the same link draft; audio and native review marked pending |
| Normalizer | `src/normalizer.ts` | Arabic-Indic digits, Tunisian number words, common phrases, minor-unit conversion |
| Parser | `src/parser.ts` | Intent, amount, currency, quantity, unit, product, category, date, country, shipping, order reference, counterparty, missing fields and confidence |
| Pipeline | `src/pipeline.ts` | Transcribe → normalize → parse; safe result when speech is unavailable |
| TTS | `src/tts.ts`, `src/voicePersonas.ts` | ElevenLabs `eleven_flash_v2_5`, Yasmine/Adam, opposite switch, env key |
| Tests | `test/voice.test.ts`, `test/tts.test.ts`, `test/benchmark.test.ts`, `test/elevenlabs.test.ts` | 32 voice, normalizer, parser, benchmark, STT and TTS tests |

## 2. What the parser covers

| Input | Result |
|---|---|
| “record a sale of 150 dinars to Ali el bareh” | `record_sale`, 150,000 TND, Ali, yesterday |
| “record an expense of 40 euros for packaging” | `record_expense`, €40.00, Packaging |
| “create a link for 5 litres of olive oil at 80 euros with 10 euros shipping to France” | `create_link`, €80.00, 5 litres, olive oil, €10.00 shipping, France |
| “where is order W-1042” | `check_order`, W-1042 |
| “explain the fee on an 80 euro order” | `explain_fee`, €80.00 |
| “اعمل رابط لخمسة ليتر زيت زيتون بثمانين أورو” | `create_link`, 5 litres, olive oil, €80.00 |

**Number words:** `alfeyn`, `miya w khamsin`, `thamanin`, `خمسين`, `ثمانين`, `ألفين`, `مية و خمسين` and Arabic-Indic digits. The lexicon is deliberately small; the full list is reviewed with the benchmark.

**Dates:** `el bareh` / `البارح` / yesterday, `el youm` / `اليوم` / today, `ghodwa` / `غدوة` / tomorrow, and `last week`. Dates are returned as ISO `YYYY-MM-DD` relative to a supplied clock.

**Missing fields:** the parser returns `missing` and lower confidence instead of guessing. A missing amount, currency, category, quantity, product, shipping or country blocks an automatic save and becomes a clarifying question.

## 3. Safety and privacy

- No audio is stored by this package. The caller uploads to private storage and deletes after transcription, at most 24 hours on failure.
- No transcripts or personal data are logged.
- The provider port has a disabled implementation for the kill switch.
- The fake provider exists for tests only; it does not call a real service.
- The parser returns structured fields; it never creates a link, entry or payment.
- The confirmation gate and mandate policy remain in `@wassla/ai` and `@wassla/bill-payments-sim`.

## 4. Usage

```ts
import {
  FakeSpeechProvider,
  VoicePipeline
} from "@wassla/voice";

const pipeline = new VoicePipeline(
  new FakeSpeechProvider("fake", [{
    text: "record a sale of 150 dinars to Ali",
    confidence: 0.93,
    provider: "fake"
  }]),
  { now: new Date() }
);

const result = await pipeline.process(audioBytes);
// result.parsed.intent === "record_sale"
// result.parsed.amountMinor === 150000
```

For production, swap the fake provider for the chosen speech provider behind the same port. A typed path can call `parseUtterance(text)` directly.

## 5. Acceptance mapping

### P4-031

| Criterion | Evidence |
|---|---|
| STT sits behind a provider interface | `SpeechProvider`, `SpeechRouter`, `ElevenLabsSpeechProvider` |
| A 10-second sentence is transcribed under 3 seconds | Provider-dependent; measured in the `P4-014` benchmark, not this package |
| Audio is deleted after transcription | Caller responsibility; package does not store audio |
| Service failure offers typed input | `processSafely` returns `unavailable`; typed path calls `parseUtterance` |
| Audio and transcripts are not logged | Request sets `enable_logging=false`; package has no logger and stores no audio |

### P4-033

| Criterion | Evidence |
|---|---|
| Demo set at least 9/10 on type and amount | The demo sentence and typed fallback parse to the same draft; the 10-sentence measured set still needs recordings |
| 100-set at least 90/85 | `BR-AI-08` gate implemented in the benchmark scorer; recordings pending |
| Number words and dates understood | Normalizer and date tests |
| Low confidence asks, not guesses | `missing` and `confidence` fields |

## 7. ElevenLabs voice

The voice output uses ElevenLabs `eleven_flash_v2_5`.

- Key: `ELEVENLABS_API_KEY` from `.env`, which is gitignored.
- Endpoint: `https://api.elevenlabs.io/v1/text-to-speech/{voice_id}`.
- Personas: **Yasmine** (female) and **Adam** (male). The seller can switch to the opposite persona; the assistant identity stays “Wassla assistant”.
- Voice IDs: `ELEVENLABS_VOICE_ID_FEMALE` and `ELEVENLABS_VOICE_ID_MALE`; the public fallback IDs are `[CONFIRM]`.
- No audio is stored; the returned bytes are handed to the caller.
- Tests use a fake fetch and never call the real API or spend credits.

## 8. What is not included

- The benchmark decision and provider cost; the 100-sentence audio and native Darija review.
- Real audio streaming; Scribe batch transcription is implemented behind the port.
- The voice capture/transcript screen (UI — frozen).
- The model-backed parser; this is a deterministic foundation for the demo patterns.
- Audio storage, deletion jobs and the private bucket.

## 9. Commands

```bash
pnpm --filter @wassla/voice test
pnpm --filter @wassla/voice benchmark:check
pnpm --filter @wassla/voice benchmark:check -- --predictions=path/to/predictions.json
pnpm --filter @wassla/voice signoff:check
pnpm --filter @wassla/voice smoke:live
```

`signoff:check` writes `SIGNOFF.md` and exits non-zero while a human recording,
native review, provider term or live-smoke blocker remains. `smoke:live` needs
ElevenLabs credit and enterprise zero-retention for seller audio.

## 10. Scribe plus other models

Use `ConsensusSpeechProvider` when you want Scribe as the primary and one or more
other STT candidates as helpers:

```ts
const provider = new ConsensusSpeechProvider({
  providers: [
    scribe,
    new HttpSpeechProvider({
      endpoint: "http://127.0.0.1:8765/transcribe",
      name: "tunispeech-local"
    })
  ]
});
const pipeline = new VoicePipeline(provider);
```

The consensus runs all providers on the same audio, parses each transcript, and
prefers the one with the highest parser score plus token agreement with the
others. A failed provider does not stop the others. This is deterministic; the
model does not get to rewrite the transcript.

The optional helper is:

```bash
python -m pip install torch transformers soundfile numpy
python packages/voice/scripts/tunispeech-server.py --model path/to/whisper-tunisian-dialect
```

Scribe still needs Enterprise zero-retention for private seller audio. For
public or synthetic audio, the free account with logging enabled is acceptable
for experiments only.

## 11. Provisional public benchmark

[`PROVISIONAL_PUBLIC_BENCHMARK.md`](PROVISIONAL_PUBLIC_BENCHMARK.md) records two
free runs on the public TunSwitch test split. The local TuniSpeech model scored
**71.75% WER / 34.87% CER** at 12–20 s per clip; ElevenLabs Scribe v3 Free scored
**65.43% WER / 26.38% CER** at about 991 ms with logging enabled. Neither is
acceptance data, and neither reaches the voice gate. Azure F0 is not available
to the team, so ElevenLabs is the free public-audio fallback only.

The predictions JSON is an array of `{ "sentenceId", "transcript" }`; the scorer
parses each transcript with the same parser and applies the gate.
- A real ElevenLabs call or credit spend; tests use a fake fetch.
- Approved voice IDs and native voice QA for Darija.
- Enterprise zero-retention for STT. On 2026-12-06 `enable_logging=false` returned
  HTTP 403; `enable_logging=true` transcribed a public sample in 827 ms. Do not
  send seller audio until the plan is fixed.
- A Darija-native Voice Library voice on the Free plan. Those IDs return HTTP 402;
  premade Sarah/Adam work. With **Arabic-script Darija** the free TTS → Scribe →
  parser smoke now matches the expected link draft exactly. Latin transliteration
  still sounds poor, and synthetic audio is not acceptance evidence.
- The confirmation gate and assistant tools; those live in `@wassla/ai`.

## Open questions

1. Which provider wins the `P4-014` benchmark, and does it support streaming?
2. Is Latin-script Darija input first-class, or Arabic script only?
3. How large is the reviewed number-word lexicon, and who owns it?
4. Does the parser stay deterministic, or move to the fast model after the benchmark?
5. What is the exact audio retention window and deletion job?
6. Does the app need partial transcripts for barge-in, or only final transcripts?
7. Which ElevenLabs voice IDs are approved for Darija, French and English?
8. Does `eleven_flash_v2_5` pronounce Darija well enough, or is another model needed?
9. Which voice is the default: Yasmine or Adam?
10. Who approves the voice in a native listening test?
7. Who reviews the Darija examples before the demo?
