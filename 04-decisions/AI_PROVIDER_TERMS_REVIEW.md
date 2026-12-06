# AI provider terms review

**Purpose:** record the data terms for the GLM and ElevenLabs providers before real seller data or real audio reaches them.
**Owner:** Chochane (safety and privacy), with Moetaz and Hajer
**Status:** **Pending** legal/privacy sign-off
**Date:** 2026-12-06

## 1. Providers in use

| Provider | Service | Model | API key |
|---|---|---|---|
| Z.ai / JINGSHENG HENGXING TECHNOLOGY PTE.LTD | GLM chat completions | `glm-4.7-flash`; fallback `glm-4.5-flash` | `GLM_API_KEY` |
| ElevenLabs | Speech to text | `scribe_v3` | `ELEVENLABS_API_KEY` |
| ElevenLabs | Text to speech | `eleven_flash_v2_5` | `ELEVENLABS_API_KEY` |

## 2. Official documents

| Provider | Document | Link | Last updated |
|---|---|---|---|
| ElevenLabs | Privacy policy | https://elevenlabs.io/privacy-policy | 4 December 2026 |
| ElevenLabs | Data processing addendum | https://elevenlabs.io/dpa | 8 April 2026 |
| ElevenLabs | Terms of service (non-EEA) | https://elevenlabs.io/terms | 9 October 2026 |
| ElevenLabs | Terms of service (EEA) | https://elevenlabs.io/terms-of-use-eu | 9 October 2026 |
| Z.ai | Privacy policy and API DPA | https://docs.z.ai/legal-agreement/privacy-policy | 29 September 2025 |
| Z.ai | Terms of use | https://docs.z.ai/legal-agreement/terms-of-use | 14 April 2026 |

## 3. Findings

| Area | Finding | Impact | Action |
|---|---|---|---|
| ElevenLabs retention | On 2026-12-06 Scribe v3 with `enable_logging=false` returned HTTP 403. The same public sample transcribed in 827 ms with `enable_logging=true`. | Zero-retention is not enabled on the current account; seller audio would be logged. | Upgrade to the plan that supports zero retention or stop sending seller audio. |
| ElevenLabs free TTS voices | The Free API returned HTTP 402 for the configured Voice Library IDs. Premade voices Sarah (`EXAVITQu4vr4xnSDxMaL`) and Adam (`pNInz6obpgDQGcFmaJgB`) worked. With **Arabic-script Darija** the free TTS → Scribe → parser round trip matched the expected link draft exactly (70 EUR, 5 litres, 10 EUR shipping, France). Latin transliteration still sounds poor. | The free plan is enough for a credible Arabic-script demo, but not for a Voice Library/Darija-native voice or zero-retention seller audio. | Use Arabic-script Darija for the demo; keep the typed fallback; get Enterprise or a Darija-native provider for production. |
| ElevenLabs training | The terms and DPA govern whether customer content may be used for model improvement. | Audio or transcripts could be used for research without an enterprise term. | Get written no-training confirmation; sign the DPA. |
| ElevenLabs region | The DPA lists subprocessors and transfer mechanisms; the review has not confirmed the processing region. | Tunisia/EU residency expectation may not be met. | Record the processing region and retention window. |
| Z.ai training | The API terms say content is not used to develop or improve services unless the customer agrees, but the published sentence is bracketed like a draft placeholder. | Ambiguous training language. | Get written no-training confirmation for the API account. |
| Z.ai retention | The API DPA says customer and end-user content is processed in real time and not saved; other customer data is retained for the term. | No seller content should be stored, but account data remains. | Keep prompts free of secrets and seller identifiers. |
| Z.ai region | Processing is generally in Singapore. | Cross-border transfer needs a recorded basis. | Legal/privacy sign-off with the data residency ADR. |
| Account status | On 2026-12-06 the free account had 25/10,000 characters used. The Arabic-script TTS → STT → parser smoke passed at 412 ms TTS and 938 ms STT. STT still works only with logging enabled; zero-retention returns 403. | The free API can produce the demo audio and public benchmarks. It cannot process private seller audio. | Use the 10k characters for the Arabic-script demo; use Enterprise zero-retention or a private provider for seller audio. |

## 4. Controls already in code

- Keys live only in the gitignored `.env`.
- The STAR request asks for `enable_logging=false`.
- The package stores no audio and has no transcript logger.
- The typed path stays available when speech is unavailable.
- Models and prompts are pinned in `packages/ai/prompt-freeze.json` and `RELEASE_NOTES.md`.
- The deterministic safety preflight refuses money, secrets, decisions and regulated advice.

## 5. Sign-off

| Role | Person | Status |
|---|---|---|
| Safety and privacy | Chochane | Pending |
| Legal / data protection | TBD | Pending |
| AI runtime | Moetaz | Code controls reviewed |
| AI behavior | Hajer | Prompt and voice review pending native test |

A critical or high finding blocks real seller audio and real seller data. A
medium finding needs an owner and a date.
