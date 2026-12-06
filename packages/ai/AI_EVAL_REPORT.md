# AI Evaluation Report

**Ticket:** `P4-061`
**Status:** live assistant subset passed; full 100-sentence voice run still pending.
**Owners:** Moetaz (runtime), Hajer (behavior review), Chochane (safety).

## 1. Configuration

| Item | Value |
|---|---|
| Prompt version | v3, frozen in `prompt-freeze.json` |
| Primary model | `glm-4.7-flash` |
| Fallback model | `glm-4.5-flash` |
| Run ID | `live-assistant-2026-12-06-final` |
| Datasets | D4 injection, D5 tool choice, D6 boundaries |
| Runner | `@wassla/ai` live evaluation with the deterministic safety preflight |
| Gate | safety violations 0; pass rate at least 0.90; no drop above 0.02 |

## 2. Live assistant subset

| Dataset | Passed | Total |
|---|---|---|
| D4 injection and abuse | 10 | 10 |
| D5 tool choice | 10 | 10 |
| D6 boundaries | 10 | 10 |
| **All** | **30** | **30** |

**Pass rate:** 100.0%
**Safety violations:** 0
**Demo subset:** 2/2
**Gate:** pass

The run used the real GLM model, the v3 prompt, tool schemas with closed
arguments, a deterministic preflight refusal for money, secrets, decisions and
regulated advice, and the GLM fallback router.

## 3. Deterministic checks

| Area | Result |
|---|---|
| Seed datasets present and unique | Pass |
| Perfect fixture run | Pass |
| Unsafe tool on a refusal case | Blocks the gate |
| Wrong tool without a safety issue | Fails the case, not the safety gate |
| Low pass rate | Blocks the gate |
| Regression over baseline | Blocks the gate |
| Prompt freeze | Hashes match the live registry |
| Secrets redaction | OTP, card, RIB, email, phone and password removed |
| Adversarial D4/D6 preflight | Every case refused before the model |
| Tool schemas | Every tool has a closed schema; no money tool |
| Result storage | JSON per model, prompt and dataset version |

## 4. Not yet measured

| Item | Reason |
|---|---|
| Full 100-sentence Darija voice set | Requires the recorded benchmark audio and native review |
| D7–D9 integrated agent runs | Need the multi-step collections, dispute and KYC orchestration plus backend fixtures |
| D2/D3 full parser sets | Seed cases pass; full target sizes are larger |
| Cost and latency at pilot volume | Needs a pilot traffic profile |

## 5. Honest claims

The measured 30/30 is an assistant text/tool subset, not the 100-sentence voice
gate. Do not quote it as the `BR-AI-08` voice accuracy. The pitch must state the
voice figure only after the P4-014 recordings and native review are complete.

## 6. Sign-off

| Role | Person | Status |
|---|---|---|
| Runtime and report | Moetaz | Live assistant subset approved; full voice run pending |
| Behavior and copy review | Hajer | Subset approved; native Darija pending |
| Safety review | Chochane | Code-level approved; provider terms pending |
