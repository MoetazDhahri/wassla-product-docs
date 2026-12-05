# ADR-016: Business Health and Financing Readiness are separate scores and never a credit decision

Purpose: record how the two scores are defined, kept apart, labelled and limited.
Owner: P4
Related: [Passport and scores](../01-business-logic/08-passport-and-scores.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [KYC, risk and fraud](../01-business-logic/07-kyc-risk-and-fraud.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

The plan gives sellers two indicators. The **Business Health Score** (BHS) measures how well the business is run: income regularity, expense control, record completeness, collection discipline. The **Financing Readiness Score** (FRS) measures how ready the seller's file is to show to a lender: activity duration, proof quality, health, declared commitments, file completeness. The FRS uses the BHS as one input (20%). A single combined number, or a number that looks like a bank credit score, would mislead sellers and could create legal exposure. Wassla gives no loans and takes no credit decisions (non-negotiable 8).

## Decision

1. **Two scores, two names, two screens.** BHS and FRS are computed separately, explained separately and never merged into one number (`BR-SCR-01` to `BR-SCR-05`).
2. **Never a credit decision.** The fixed sentence "Readiness indicator, not a financing decision." is shown wherever the FRS appears (`BR-SCR-06`). The Passport states that it is not a credit score or official document (`BR-PAS-02`).
3. **No internal decision use.** Scores are not inputs to KYC levels, limits, fraud rules, dispute outcomes or fees. Those rules use their own criteria (`BR-KYC-*`, `BR-REP-02`).
4. **Explainable.** Each score shows its indicators, the weights, the gaps and two actions the seller can take (`BR-SCR-05`). Insufficient data shows "Not enough data" and what is missing, never a low score (`BR-SCR-01`). Partial scores are labelled and capped (`BR-SCR-03`).
5. **Fair.** Gender, age, region and religion are never inputs. Distributions are compared by gender and region once there are at least 200 users, and large gaps are corrected (`BR-SCR-07`).
6. **Seller-controlled.** Scores are visible to the seller. Sharing with a bank or lender needs explicit consent (`BR-CON-01`) and only the chosen fields travel.
7. **Weights are v1.** All weights and thresholds are reviewed with real data and a financial partner before any real use (`BR-SCR-09`).
8. Scores are Could features (C-07, C-08); the Passport is a Should (S-13). The scores are built only after the Shoulds are green (`ADR-019`).

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Two separate indicators with strict labelling** (chosen) | Honest about two different questions; each can be improved by different actions; clearer legal position | Two things to explain; FRS depends on BHS |
| One combined "trust score" | Simple message | Mixes business quality with file readiness; looks like a rating of the person |
| Credit-style score used by lenders | Strong commercial story | Could be treated as credit scoring `[CONFIRM]`; fairness and liability issues; outside the plan |
| No scores, Passport only | Lowest risk | Loses the coaching and the financing-readiness differentiator |

## Consequences

**Good**
- Sellers get a clear improvement plan without being rated as people.
- The legal and reputation risk of "credit scoring" is reduced by design and by wording.

**Bad**
- Sellers may still read the numbers as a bank rating. Copy and the fixed sentence must be strong.
- Small samples make scores noisy for new sellers; the data thresholds delay display.

**Risks**
- A regulator or a partner treats FRS as credit scoring (`RSK-36`). Mitigation: lawyer review of the wording and the sharing flow `[CONFIRM]`.
- Bias in indicators, for example regional differences in payment habits. Mitigation: fairness reviews and the exclusion list.
- A lender starts relying on the number alone. Mitigation: sharing shows indicators and evidence grades, not only the total.

## Related rules, features and ADRs

- Rules: BR-SCR-01 to BR-SCR-09, BR-PAS-01 to BR-PAS-03, BR-CON-01, BR-REP-02.
- Features: C-07, C-08, C-12, C-06, S-13, C-14.
- ADRs: [ADR-010](ADR-010-ai-agent-guardrails.md) (the coach gives no advice beyond explanation), [ADR-019](ADR-019-scope-and-cut-line.md).

## Review trigger

- Legal advice on the status of readiness indicators `[CONFIRM]`.
- A financial partner wants to use the FRS, or asks for changes to weights.
- A fairness check shows a large gap between groups.
- The pilot shows sellers misunderstand the scores as loan eligibility.

## Open questions

- Is the Passport priority tied to the scores or separate (see the decision log: open decision on grouping)?
- What does the improvement plan say when the largest gap is not actionable?
- What does a lender see by default when a seller shares the file?
