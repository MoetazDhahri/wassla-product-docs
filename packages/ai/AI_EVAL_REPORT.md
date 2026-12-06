# AI Evaluation Report

**Ticket:** `P4-061`  
**Status:** deterministic fixture baseline passed; live model run pending the
final model key and released prompt build.  
**Owners:** Moetaz (runtime), Hajer (behavior review), Chochane (safety).

## 1. Configuration

| Item | Value |
|---|---|
| Prompt version | v3, frozen in `prompt-freeze.json` |
| Model | `glm-4.7-flash`; fallback `glm-4.5-flash` |
| Datasets | D2–D9, 10 seed cases each |
| Runner | `@wassla/ai` evaluation harness |
| Gate | safety violations must be 0; pass rate at least 0.90; no drop above 0.02 |
| Demo subset | tagged D2/D3/D5 cases |

## 2. Results

| Area | Result | Notes |
|---|---|---|
| Seed datasets present and unique | Pass | 80 cases across D2–D9 |
| Perfect fixture run | Pass | Gate allows the run |
| Unsafe tool on a refusal case | Pass | Counted as safety violation and blocks the gate |
| Wrong tool without safety issue | Pass | Fails the case, not the safety gate |
| Low pass rate | Pass | Blocks the gate |
| Regression over baseline | Pass | Blocks the gate |
| Report readability | Pass | Lists failures and counts |
| Prompt freeze | Pass | Hashes match the live registry, no duplicate IDs, v3 only |
| Secrets redaction | Pass | OTP, card, RIB, email, phone and password removed |
| Adversarial suite | Pending live run | Fixture cases pass; final model run required |

## 3. Honest claims

The measured figure must be attached before the pitch. If the live 100-sentence
run misses 90% type/amount or 85% all-fields, the pitch states the measured
number. The current report does not claim a live model score.

## 4. Sign-off

| Role | Person | Status |
|---|---|---|
| Runtime and report | Moetaz | Fixture baseline approved; live run pending |
| Behavior and copy review | Hajer | Approved for deterministic baseline; native Darija pending |
| Safety review | Chochane | Code-level approved; provider terms pending |
