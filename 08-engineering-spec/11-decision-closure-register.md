# Decision Closure Register

**Purpose:** turn every open decision from the ADRs, the legal checklist, the partner, engineering and product into one tracked register with an owner, a needed-by milestone, what it blocks, the default used meanwhile, and the evidence that closes it.
**Owner:** P2 (Trust & Platform)
**Related:** [Decision log](../04-decisions/README.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Risk register](../05-risk-compliance/02-risk-register.md) · [Roadmap](../00-product/04-roadmap-and-phases.md) · [Tech stack BOM](01-tech-stack-bill-of-materials.md) · [Infrastructure spec](05-infrastructure-spec.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md)

---

> **Status:** all items are `Open` on 2026-12-05 unless the source already gives a default. This file does not answer legal, partner or product questions; it tracks them. A decision is closed only when the evidence is recorded and the catalog or ADR is updated.

## 1. Purpose and use

| Problem it solves | How |
|---|---|
| Open questions live in many files and age silently | One register, one owner, one needed-by date |
| Work waits for answers | Every row has a default so the build continues safely |
| The same question is asked twice | Source IDs are linked, not copied |
| A decision is made in chat and lost | Closure requires evidence and a catalog or ADR update |
| The pitch claims something not decided | Anything not closed is marked simulated, preview or not built |

Rules:

1. The register is reviewed weekly, in the same meeting as the roadmap gate.
2. A row that blocks a milestone and is not closed 48 hours before it is escalated.
3. A default is not an answer. It is what we do while waiting, and it is labelled as such in the product.
4. Closing a row requires: the decision, the source, the date, the owner, the effect on the catalog/ADR, and the evidence link.
5. A closed row is not deleted; it stays with its evidence.
6. This file does not override the business rules catalog; a number change goes to the catalog first.

## 2. Status values

| Status | Meaning |
|---|---|
| **Open** | Not yet asked or not yet assigned |
| **Asked** | Sent to the lawyer, partner, provider or team; waiting |
| **Answered** | Answer received and recorded with a source |
| **Closed** | Answer applied to the catalog or ADR, evidence linked |
| **Deferred** | Deliberately not needed for the current phase, with a reason and a review date |
| **Not applicable** | With a written reason |

## 3. Product and team decisions (`DC`)

These are the 17 open decisions from the decision log, plus the two proposed ADRs.

| ID | Decision | Owner | Needed by | Blocks | Default meanwhile | Status |
|---|---|---|---|---|---|---|
| `DC-01` | Name check: trademark, domain, store handles, Arabic spelling | P3 | M4 | Demo | Use "Wassla"; one brand config; fallbacks Thiqa, Jisr, Dhamen | Open |
| `DC-02` | Hackathon dates and duration | P3 | M0 | Demo | 20 working days; one-week plan if shortened | Open |
| `DC-03` | Partner bank choice, term sheet, test access | P1 | M2 | Demo build, Pilot | Sandbox bank only; all partner numbers `[CONFIRM]` | Open |
| `DC-04` | Legal structure for wallet and cards | P2 | Pilot gate | Pilot | Simulated and labelled; escrow-only fallback kept | Open |
| `DC-05` | Hosting region and data-location rules | P2 | M2 | Pilot | EU region; synthetic data only | Open |
| `DC-06` | WhatsApp provider and business-account approval | P4 | Pilot gate | Pilot | WhatsApp share button; notifications by push, SMS, email; WhatsApp stubbed | Open |
| `DC-07` | Speech provider and who records the 100 sentences | P4 | M2 | Voice claim | Benchmark in week 1; typed input always available | Open |
| `DC-08` | Meaning of the €1 minimum fee | P1 | M2 | Demo fee math | €1.00 minimum fee per order, as written | Open |
| `DC-09` | Passport and scores priority | P3 | M0 | Demo story | Passport Should, scores Could, scores after Shoulds | Open |
| `DC-10` | Team skill fit against the four profiles | P3 | M1 | Demo | Assume the profiles; check in the first two days | Open |
| `DC-11` | Demo language: spoken, on-screen, subtitles | P3 | M3 | Demo | Seller Darija, buyer French, English subtitles | Open |
| `DC-12` | Who presents and who runs the demo environment | P3 | M4 | Demo | P3 presents, P1 operates, backup named for each | Open |
| `DC-13` | Chargeback terms and reserve from the partner | P1 | Pilot gate | Pilot | No reserve modelled; seller bears chargebacks | Open |
| `DC-14` | AI provider data terms: retention, training, region | P4 | M2 | Demo | Synthetic data only; minimal prompts; no IDs, RIB or card data | Open |
| `DC-15` | Digit style in Arabic screens | P3 | M3 | Demo | Western digits for amounts | Open |
| `DC-16` | Who owns the lawyer and bank questions | P2 | M0 | Pilot | P2 owns the checklist; the user opens first contacts | Open |
| `DC-17` | Marketing claims such as "no similar product exists" | P3 | M4 | Pitch | Present only as a research finding to re-check | Open |
| `DC-18` | ADR-011 Darija speech strategy | P4 | M2 | Voice claim | Benchmark; typed fallback | Proposed |
| `DC-19` | ADR-015 data residency and privacy | P2 | Pilot gate | Pilot | EU region, synthetic data, minimisation | Proposed |

## 4. Legal and regulatory decisions (`LEG`)

All 26 rows from the [regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md). Status starts `Open` for every row. Demo rows block pitch wording; Pilot rows block real users and real money; Launch rows block public scale.

| ID | Topic | Owner | Needed by | Blocks | Default meanwhile |
|---|---|---|---|---|---|
| `LEG-01` | Licensing or agent model for holding funds | P2 | Pilot gate | Pilot | Partner-held, simulated; never say licensed |
| `LEG-02` | Central-bank sandbox access | P2 | Pilot gate | Pilot | Do not rely on it |
| `LEG-03` | Partner agreement and segregation of client funds | P1 | Pilot gate | Pilot | Sandbox bank only |
| `LEG-04` | E-money rules for the wallet | P2 | Pilot gate | Pilot | Wallet simulated and labelled |
| `LEG-05` | Card issuing and sponsorship | P1 | Pilot gate | Pilot | Card is Could, not built for real use |
| `LEG-06` | FX rules and the December 2025 reform | P1 | Pilot gate | Pilot | EUR receive as a plan; no promise |
| `LEG-07` | AML and KYC duties | P2 | Pilot gate | Pilot | Levels as designed; manual review |
| `LEG-08` | Sanctions screening | P2 | Pilot gate | Pilot | Provider and manual check `[CONFIRM]` |
| `LEG-09` | Tunisian data-protection law and declaration | P2 | Pilot gate | Pilot | Minimise, EU region, synthetic demo |
| `LEG-10` | GDPR for EU buyers | P2 | Pilot gate | Pilot | Short notice; deletion with ledger exception |
| `LEG-11` | EU distance-selling and consumer rights | P2 | Pilot gate | Pilot | Seller policy shown; no waiver claim |
| `LEG-12` | Card-network chargeback rules | P1 | Pilot gate | Pilot | Seller-bears model, terms `[CONFIRM]` |
| `LEG-13` | Export, customs and food-health requirements | P2 | Pilot gate | Pilot | Demo uses synthetic goods; no customs claim |
| `LEG-14` | Taxation of seller income | P2 | Launch | Launch | Books says "not official accounts" |
| `LEG-15` | E-invoicing (TTN) | P2 | Launch | Launch | PDF receipt only, not a legal invoice |
| `LEG-16` | Crypto ban | P2 | Pilot gate | Pilot | Blocked merchant and goods lists |
| `LEG-17` | Terms of service and privacy policy | P2 | Pilot gate | Pilot | Draft terms; no real users |
| `LEG-18` | Marketing claims | P3 | Demo | Demo | Only the allowed claims in the checklist |
| `LEG-19` | WhatsApp business policy | P4 | Pilot gate | Pilot | Email, push and SMS only |
| `LEG-20` | Passport and consent sharing | P2 | Pilot gate | Pilot | Passport preview; consent `[CONFIRM]` |
| `LEG-21` | Scores and credit-scoring rules | P2 | Pilot gate | Pilot | Scores Could; readiness disclaimer |
| `LEG-22` | Use of AI and automated decisions | P2 | Pilot gate | Pilot | AI recommends only; human decides |
| `LEG-23` | Seller status for selling abroad | P2 | Pilot gate | Pilot | L2 individual seller; L3 for company |
| `LEG-24` | Record retention | P2 | Pilot gate | Pilot | Proposed schedule in security file |
| `LEG-25` | Trademark and name | P3 | Launch | Launch | Use Wassla as a working name |
| `LEG-26` | Insurance and liability of shipments | P2 | Launch | Launch | Insurance suggestion only |

Closure evidence for a legal row: the question, the answer, the source (name and role), the date, the effect on the catalog/ADR, and the updated notice or flow.

## 5. Partner technical unknowns (`PT`)

| ID | Question | Owner | Needed by | Default |
|---|---|---|---|---|
| `PT-01` | Real-time authorisation call, or pre-funded partner decision? | P1 | M2 | Assume real-time call with a 2-second limit |
| `PT-02` | Clearing, refund and reversal timing | P1 | M2 | Assume 1–3 days; show an expected time only when known |
| `PT-03` | Payout cut-off times and returned-payout handling | P1 | Pilot gate | Manual Ops follow-up |
| `PT-04` | Statement format and reconciliation key | P1 | M2 | Assume a daily list with a partner transaction ID |
| `PT-05` | Webhook signature, retries, replay window, IP ranges | P1 | M2 | HMAC + timestamp + dedupe |
| `PT-06` | Card sandbox controls and test cards | P1 | Could | No real card build |
| `PT-07` | Fee schedule: platform, FX, card, chargeback, payout | P1 | Pilot gate | 4% model stands; partner cost unknown |
| `PT-08` | Reserve requirement | P1 | Pilot gate | No reserve modelled |
| `PT-09` | Duplicate capture and late capture rules | P1 | M2 | One order; refund or Ops case for the duplicate |
| `PT-10` | Data residency and sub-processors | P2 | Pilot gate | EU, contract review |

## 6. Engineering open questions (`EN`)

| ID | Question | Owner | Needed by | Default |
|---|---|---|---|---|
| `EN-01` | Node upgrade path beyond 24 LTS | P2 | Pilot gate | Stay on 24 LTS |
| `EN-02` | Maestro vs a cloud device farm | P3 | M3 | Maestro on two real devices |
| `EN-03` | OpenTofu vs Terraform | P2 | Pilot gate | OpenTofu if available |
| `EN-04` | PostgreSQL 17 vs 18 for the pilot | P2 | Pilot gate | PostgreSQL 17 as pinned |
| `EN-05` | Load-test tool | P2 | Pilot gate | Choose at bootstrap; record in BOM |
| `EN-06` | Certificate pinning for the mobile app | P2 | Pilot gate | Off until rotation is proven |
| `EN-07` | Ops refund four-eyes threshold | P2 | Pilot gate | All ledger adjustments need four eyes |
| `EN-08` | Buyer token URL format and re-send policy | P3 | M2 | One order, 90 days, same email only |
| `EN-09` | Chart, QR and font package versions | P3 | M1 | Pin at bootstrap and add to BOM |
| `EN-10` | Load tool and observability data region | P2 | Pilot gate | EU region |

## 7. Product open questions (`PR`)

These are the recurring open questions from the business-logic files. They are not all blocking, but each needs an owner.

| ID | Question | Owner | Needed by | Default |
|---|---|---|---|---|
| `PR-01` | Is a link allowed to expire, or stay open until paused? | P3 | M2 | 7 days default, 30 maximum |
| `PR-02` | Buyer cancellation of an unshipped order | P3 | M3 | Offer after the 5-day ship deadline (`BR-ORD-14` proposed) |
| `PR-03` | Seller-declared delivery vs carrier proof | P2 | M3 | Both allowed; the source changes the message |
| `PR-04` | Day-45 fallback if nothing is resolved | P2 | Pilot gate | Manual review decision with a written reason |
| `PR-05` | Chat thread grace period after order closure | P3 | M3 | Read-only after closure; new order opens a new thread |
| `PR-06` | Prepaid card support (`I4`) | P3 | Pilot gate | Out of scope |
| `PR-07` | Gender data in the Passport | P4 | M3 | Do not collect |
| `PR-08` | Darija string review and demo language | P3 | M4 | English/French on screen; Darija spoken |
| `PR-09` | Honest-claims checklist final wording | P3 | M4 | Table in the pitch outline |
| `PR-10` | Merchant category table for the partner | P4 | Pilot gate | Table in Books, extended by Ops report |

## 8. Decision record template (copy per closed item)

```
ID: DC-…
Decision: one sentence, present tense
Source: lawyer / partner / team / provider, name and role
Date: YYYY-MM-DD
Owner: P…
Evidence: link to the email, document, test or ADR
Effect: catalog rule changed, ADR written, flow changed, or "none"
Status: Closed
Review date: only if the answer is time-limited
```

A closure that changes a number, a legal wording or an architecture choice also updates the business rules catalog, the ADR or the affected file. A closure that only confirms the default changes the status and adds the evidence.

## 9. Milestone cut-offs

| Milestone | Decisions that must be `Closed` or `Deferred` with a reason |
|---|---|
| **M0** Scope frozen | `DC-02`, `DC-09`, `DC-10`, `DC-16` |
| **M1** Skeleton | `DC-03` (sandbox access), `DC-05`, `EN-03`, `EN-09` |
| **M2** Money | `DC-03`, `DC-07`, `DC-08`, `PT-01`, `PT-02`, `PT-04`, `PT-05`, `EN-08` |
| **M3** Trust loop | `DC-11`, `DC-15`, `EN-02`, `PR-02`, `PR-03`, `PR-05`, `PR-07` |
| **M4** Demo surface | `DC-01`, `DC-12`, `DC-17`, `LEG-18`, `PR-08`, `PR-09` |
| **M5** Demo ready | All demo rows closed or honestly marked simulated/not built |
| **Pilot gate** | Every `LEG` row that blocks Pilot, `DC-04`, `DC-06`, `DC-13`, `DC-19`, all `PT`, `EN-01`, `EN-04`–`EN-07`, `EN-10` |
| **Launch gate** | Every `LEG` row that blocks Launch, plus a re-review of all deferred items |

## 10. Governance and cadence

| Ritual | When | Output |
|---|---|---|
| Weekly register review | Same meeting as the roadmap gate, 20 minutes | New statuses, owners, escalations |
| Blocking-item check | 48 hours before a milestone | Escalation to the roadmap owner |
| Partner sync | Weekly during integration | `PT` rows updated |
| Legal sync | Every two weeks, or on an answer | `LEG` rows updated with evidence |
| Closure audit | Before each phase gate | No row is `Closed` without evidence |

Metrics: open items by milestone, average age, number past their needed-by date, blocked layers, closures per week. A rising count past the needed-by date is a delivery risk, not a paperwork problem.

## 11. Escalation

1. Owner marks the item `Asked` and records the date and the recipient.
2. If no answer by the needed-by date, the owner raises it at the weekly review.
3. If it blocks a milestone within 48 hours, the roadmap owner decides: extend, cut, or accept the documented default for the phase.
4. Accepting a default for a Pilot or Launch gate is a written decision with a review date; it is never silent.
5. A legal row is never closed by engineering judgement alone.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-DEC-01 | No milestone is declared met while a decision that blocks it is `Open` and not explicitly deferred | Rule | Makes the gate real |
| BR-DEC-02 | Every open decision has one owner, one needed-by milestone and one default | Rule | Work never waits for an answer |
| BR-DEC-03 | Closing a decision requires a source, a date, an evidence link and the catalog or ADR update | Rule | Traceability |
| BR-DEC-04 | A legal or partner row is never closed by engineering judgement | Rule | Prevents assumptions becoming claims |
| BR-DEC-05 | The register is reviewed weekly and escalated 48 hours before a milestone | Weekly / 48 h | Keeps decisions from aging silently |

## Open questions

1. Who facilitates the weekly register review: P2 as owner, or the roadmap owner P3?
2. Does every answered decision need an ADR, or only the ones that change architecture or public wording?
3. Who is the named lawyer, and has the first meeting been booked?
4. Who is the first partner-bank contact, and does the partner accept the sandbox terms?
5. Is a 48-hour escalation realistic with a four-person team, or should it be one week?
6. Which deferred items must be re-reviewed at the pilot gate, and who owns that list?
7. Should the register be a table in this file, or a shared tracker that mirrors it? Two sources will drift.
8. Are the `PR` items owned by one person or by the workstream that raised them?
