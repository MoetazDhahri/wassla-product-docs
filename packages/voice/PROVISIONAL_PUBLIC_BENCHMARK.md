# Provisional public-data ASR benchmark

**Status:** provisional, **not** P4-014 or `BR-AI-08` acceptance.
**Date:** 2026-12-06
**Owner:** Moetaz

## 1. Purpose

Check whether a free, local, open Tunisian ASR model is good enough before
asking for a provider account or recording the 100-sentence acceptance set.

## 2. Setup

| Item | Value |
|---|---|
| Model | [TuniSpeech-AI/whisper-tunisian-dialect](https://huggingface.co/TuniSpeech-AI/whisper-tunisian-dialect) |
| Model license | CC BY-NC 4.0, research/non-commercial |
| Data | [TunSwitch](https://zenodo.org/records/8342762) test split |
| Sample | First 20 rows of `test.csv` |
| Audio | Code-switched Tunisian Arabic + French/English, spontaneous speech |
| Runtime | CPU only, Windows, Python 3.15, 34 GB RAM |
| Script | `scripts/provisional-public-benchmark.py` |
| ElevenLabs evidence | `data/provisional-elevenlabs.json` (20 public clips) |

## 3. Result

| Metric | TuniSpeech local | ElevenLabs Scribe v3 Free |
|---|---|---|
| Word error rate (raw) | **71.75%** | **65.43%** |
| Character error rate (raw) | **34.87%** | **26.38%** |
| Word error rate (normalised) | — | **57.41%** |
| Character error rate (normalised) | — | **22.29%** |
| Latency | ~12–20 s per clip on CPU | **~991 ms** average |
| Cost | free, local | free credits, logging enabled |
| Acceptance gate | **Fail** | **Fail** |

The ElevenLabs row uses the free account with `enable_logging=true` on the same
20 public clips. No seller audio was sent. The normalised score removes RTL
marks, diacritics, punctuation and common Arabic letter variants.

## 4. What this means

The free local model is not close to the acceptance gate on spontaneous
code-switched speech. ElevenLabs Scribe v3 on the free account is better and
much faster, but still far from the gate on this public set. Both are useful for
development and a fallback demo, not for the voice-first claim.

The result does not compare directly with the 100-sentence `P4-014` set because
TunSwitch is a different domain, includes long spontaneous segments, and the
model is non-commercial. It does show that "free local Whisper" alone is not a
shortcut to sign-off.

## 5. Next free step

Azure F0 is not available to this team. The remaining no-cost option is
ElevenLabs STT with logging enabled, restricted to public or synthetic audio.
It is not acceptable for seller audio until Enterprise zero-retention is
available. The full 100-sentence run still requires the consenting recordings and
native review; the STT credits themselves are not the blocker.

## 6. Reproduce

```bash
python -m pip install torch transformers soundfile jiwer numpy
python packages/voice/scripts/provisional-public-benchmark.py \
  --model path/to/whisper-tunisian-dialect \
  --data path/to/TunSwitchCS \
  --limit 20
```
