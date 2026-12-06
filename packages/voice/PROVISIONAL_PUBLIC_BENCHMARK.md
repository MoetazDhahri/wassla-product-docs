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

## 3. Result

| Metric | Value |
|---|---|
| Word error rate | **71.75%** |
| Character error rate | **34.87%** |
| Latency | ~12–20 s per clip on CPU |
| Acceptance gate | **Fail** (needs at least 90/100 intent+amount and 85/100 all fields on the private set) |

## 4. What this means

The free local model transcribes short clean sentences reasonably but is not
close to the acceptance gate on spontaneous code-switched speech. It is useful
for development and for a fallback demo, not for the voice-first claim.

The result does not compare directly with the 100-sentence `P4-014` set because
TunSwitch is a different domain, includes long spontaneous segments, and the
model is non-commercial. It does show that "free local Whisper" alone is not a
shortcut to sign-off.

## 5. Next free step

Use the Azure Speech F0 tier (5 audio hours/month free, `ar-TN`) or Google Cloud
Speech-to-Text V2 free credits as the commercial candidate. Both need an account
key, but the benchmark itself costs almost nothing.

## 6. Reproduce

```bash
python -m pip install torch transformers soundfile jiwer numpy
python packages/voice/scripts/provisional-public-benchmark.py \
  --model path/to/whisper-tunisian-dialect \
  --data path/to/TunSwitchCS \
  --limit 20
```
