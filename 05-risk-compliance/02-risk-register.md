# Risk Register

Purpose: one place to see what could go wrong with Wassla, how likely and how serious it is, who watches it, what we do about it, and what tells us early.
Owner: P1, P2, P3, P4 (each risk names its owner)
Related: [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Regulatory checklist](01-regulatory-and-legal-checklist.md) · [Decision log](../04-decisions/README.md)

## 1. How to read and use this register

- **Likelihood (L)** and **Impact (I)** use three levels: **L** low, **M** medium, **H** high. Ratings are the team's judgment on 2026-12-05, not measurements. Review them with data after the first thin-slice demo and after each milestone.
- **Owner** is one workstream: P1 Money, P2 Trust, P3 Experience, P4 Business & Intelligence.
- **Status:** `Open` (no action started), `Mitigation planned` (action decided and scheduled), `Watching` (action in place, monitoring the trigger).
- **Early-warning trigger** is something we can observe and test, so the owner knows when to act.
- Legal and regulatory points are questions for professionals and are listed in the [regulatory checklist](01-regulatory-and-legal-checklist.md). They are not answered here. Nothing here is legal advice.
- Review rhythm: the owner of each risk reviews it at the twice-weekly demo; the top 10 are reviewed in the daily stand-up while they are rated H on either axis.

## 2. Summary

| Likelihood x Impact | Count | Risks |
|---|---|---|
| H x H | 3 | RSK-08, RSK-18, RSK-20 |
| H x M | 5 | RSK-04, RSK-10, RSK-13, RSK-17, RSK-19 |
| M x H | 21 | RSK-01, 02, 03, 05, 06, 07, 11, 12, 14, 15, 16, 22, 23, 26, 28, 30, 33, 35, 38, 39, 41 |
| M x M | 11 | RSK-09, 21, 24, 25, 29, 31, 34, 36, 37, 40, 42 |
| L x H | 2 | RSK-27, RSK-32 |
| **Total** | **42** | |

**Top 10 to watch first:** RSK-20 (partner delay), RSK-18 (team capacity), RSK-08 (trust in a new company), RSK-12 (wallet licensing), RSK-06 (bank refusal or delay), RSK-15 (AI mistakes), RSK-16 (prompt injection), RSK-22 (chargebacks), RSK-28 (simulation mistaken for real), RSK-35 (fee economics).

## 3. Risks from the original plan

| ID | Category | Description | L | I | Owner | Mitigation | Early-warning trigger | Status |
|---|---|---|---|---|---|---|---|---|
| RSK-01 | Disputes | Dispute volume or abuse overwhelms Ops; decisions are slow or inconsistent (`BR-DSP-03` is 5 working days) | M | H | P2 | Decision table (catalog section E); dispute helper recommends only (`ADR-010`); thresholds for sellers and buyers under review (`BR-DSP-05`, `BR-DSP-06`); small limits at the start | More disputes open than Ops can decide in the allowed time; dispute rate above the review threshold for any seller | Mitigation planned |
| RSK-02 | Fraud | Fake sellers take payments and never ship, or sell prohibited goods | M | H | P2 | KYC levels with RIB in the seller's own name (`BR-KYC-02`); low starting limits; release only after delivery (`BR-ORD-08`); goods lists (`BR-GDS-01`, `BR-GDS-02`); risk rules (S-03) | New sellers with a first-order dispute; goods flagged as prohibited; same device or RIB across accounts | Mitigation planned |
| RSK-03 | Fraud | Fake buyers: stolen cards, friendly fraud, false "not received" claims | M | H | P2 | Buyer block after repeated contradicted claims (`BR-DSP-06`); tracking and proof required before `SHIPPED` (`BR-ORD-11`); card checks by the partner; confirmation log as evidence (`BR-CHB-01`) | "Not received" disputes contradicted by tracking; repeated cards or emails across orders | Open |
| RSK-04 | Operations | Shipping loss or delay between Tunisia and the EU makes buyers and sellers lose trust | H | M | P4 | Insurance recommendation (`BR-DSP-08`); timers and reminders (`BR-ORD-05`); seller guidance on carriers; tracking in the order screen | Parcels with no tracking update for several days; rising share of "did not arrive" disputes | Open |
| RSK-05 | Operations | Customs or food-health rules block an export, leading to refunds and disputes | M | H | P4 | Check requirements before the first real order (`BR-GDS-03`); allowed-goods list limited to easy items (`BR-GDS-01`); exporter or shipping agent guidance | A parcel stopped at customs in a pilot; sellers unable to say who the exporter is | Open |
| RSK-06 | Partner | The partner bank refuses to work with us, or takes too long to agree | M | H | P1 | Early first meeting; legal questions ready (checklist LEG-03); adapter and sandbox let us demo anyway (`ADR-009`); a second candidate bank | No reply to the first request after one week; partner asks for a licence or structure we do not have | Open |
| RSK-07 | Legal | Law or regulation changes, for example on foreign currency, card rules or crypto, after we design the product | M | H | P2 | Checklist reviewed monthly; every rule marked `[CONFIRM]`; rule values in one catalog so a change is local | New circular or announcement from authorities or the partner; lawyer flags a change | Open |
| RSK-08 | Market | A new company is not trusted by buyers or sellers, so links are not paid or used | H | H | P3 | Seller verification level and completed orders shown on checkout (`BR-REP-01`); plain "where is the money" copy; real product photos; partner identity visible on the payment page; honest simulation labels | Low conversion from link open to payment in tests; interview feedback citing distrust | Open |
| RSK-09 | Market | A competitor adds delivery protection, narrowing the difference | M | M | P3 | Focus on three differentiators (delivery protection, darija voice-first, Passport); speed to a credible pilot; re-check the competitive claim in interviews | A competitor announces escrow or delivery protection for small sellers | Watching |
| RSK-10 | Market | Seasonality: demand concentrates in some periods, leaving long quiet periods and uneven revenue | H | M | P4 | Plan limits and cost for the low season; Books and Passport give value outside peak sales; track monthly volume | Weekly orders drop below the plan for several weeks outside a known holiday | Open |
| RSK-11 | Privacy | Personal data is exposed or handled against data-protection rules (Tunisian law, GDPR) | M | H | P2 | Minimisation (`BR-CON-03`); encryption (`BR-SEC-03`); no personal data in logs (`BR-SEC-06`); synthetic data in the demo; checklist LEG-09, LEG-10 | Personal data found in logs or error reports; access to documents outside the audit trail | Mitigation planned |

## 4. New risks from the wallet, cards and AI decisions

| ID | Category | Description | L | I | Owner | Mitigation | Early-warning trigger | Status |
|---|---|---|---|---|---|---|---|---|
| RSK-12 | Legal | Wallet requires a licence or a structure the partner cannot support, forcing us to remove or change it (`ADR-005`) | M | H | P1 | Wallet behind a flag; escrow-only fallback via direct payout (M-16); ask early (LEG-01, LEG-04); wallet simulated and not announced | Lawyer or partner says the structure is not allowed; partner cannot report sub-balances | Open |
| RSK-13 | Legal | Card issuing under our brand is not available, or comes with heavy conditions | H | M | P1 | Card is a Could (C-01), built last; sponsorship questions to partner early (LEG-05); simulated in the demo | Partner states it cannot issue branded virtual cards, or asks for minimum volumes | Open |
| RSK-14 | Fraud | Card fraud: stolen virtual card details, account takeover used to spend, or testing of stolen cards | M | H | P1 | Details shown only after biometric and OTP (`BR-CRD-05`); in-app 3-D Secure (`BR-CRD-06`); limits (`BR-CRD-03`); instant freeze (`BR-CRD-04`); blocked categories (`BR-CRD-07`) | Several declined authorizations in a short time; spend in blocked categories; sudden limit changes | Open |
| RSK-15 | AI | An agent misreads a number or a name and records or proposes a wrong amount | M | H | P4 | Confidence threshold and large-amount question (`BR-AI-01`); confirmation on screen (`BR-AI-03`); evaluation set (`BR-AI-08`); no money tools (`ADR-010`) | Seller corrections of agent drafts rise; evaluation score falls after a model or prompt change | Mitigation planned |
| RSK-16 | AI | Prompt injection: hostile text in a buyer message, document or tracking page tries to steer an agent | M | H | P4 | Outside text is data (`BR-AI-05`); tool allow-list and policy engine; confirmation drawn from server data; injection cases in the evaluation set | Agent proposes an action unrelated to the user's request; injection test cases start failing | Mitigation planned |
| RSK-17 | AI | Darija speech quality is below target, so voice-first fails | H | M | P4 | Benchmark in week 1 (`ADR-011`); target in `BR-AI-08`; typed input always works; do not claim voice-first if missed | Provider results below the target on the 100 sentences; higher correction rate among testers | Mitigation planned |
| RSK-18 | Team | Capacity: four people cannot finish the planned scope in the time box; P1 and P3 are the heaviest | H | H | P1 | Cut line and thin slice (`ADR-019`); P4 helps with Musts; work-in-progress limit of two; early re-estimate after M1 | A Must not green by the end of M2; stand-up shows blocked work more than two days | Open |
| RSK-19 | Scope | Scope creep through Coulds, extra requests or polish | H | M | P3 | Rule: no Could while a Must or Should is red; visible board; coordinator says no | New items added without removing another; Could started with a red Must | Open |
| RSK-20 | Partner | Partner access (documentation, test credentials, sandbox) arrives late or differs from the adapter design | H | H | P1 | Own sandbox bank and accelerated clock (`ADR-009`); small adapter interface; contract tests; fidelity log of assumptions | No test access by the end of week 2; partner API lacks holds, sub-balances or webhooks | Mitigation planned |
| RSK-21 | Market | FX volatility between payment and release changes the seller's amount; seller feels cheated | M | M | P4 | Partner rate on release day shown before release (`BR-FX-03`); quote valid 30 seconds (`BR-FX-04`); EUR is the default (`BR-FX-02`); rate shown in plain words | Complaints about rate; large moves between payment and release | Open |
| RSK-22 | Payments | Chargebacks arrive after release and exceed the seller's balance (`ADR-018`) | M | H | P1 | Seller bears per terms (`BR-CHB-01`); receivable and withdrawal block (`BR-CHB-03`); reserve if the partner requires; evidence from order events; low limits | Any chargeback in the pilot; seller balance negative after a chargeback | Open |
| RSK-23 | Money | Reconciliation errors between our ledger and the partner statement | M | H | P1 | Daily reconciliation (`BR-WAL-10`); withdrawals frozen on mismatch; alerts; append-only corrections (`ADR-006`) | Any mismatch; unexplained difference in the sandbox statement test | Mitigation planned |
| RSK-24 | Technology | Poor performance on low-end Android devices | M | M | P3 | Performance budgets and a reference phone (`ADR-002`); CI size checks; limited animation | Cold start or key screens miss the budget on the reference phone | Mitigation planned |
| RSK-25 | Channel | WhatsApp policy changes or rejects our templates or use | M | M | P4 | Interface isolation and SMS and email fallback (`ADR-012`); share button independent of the provider; checklist LEG-19 | Template rejected; provider announces policy change | Open |
| RSK-26 | Team | Key-person dependency: one member holds critical knowledge or becomes unavailable | M | H | P2 | Paired reviews (P1 with P2, P3 with P4); docs in this folder; shared ownership table; runbooks for demo environment | A module with only one committer; a person unavailable for more than two days | Mitigation planned |

## 5. Additional risks found while writing the decisions

| ID | Category | Description | L | I | Owner | Mitigation | Early-warning trigger | Status |
|---|---|---|---|---|---|---|---|---|
| RSK-27 | Money | A retried or duplicated request pays, releases or refunds twice | L | H | P1 | Idempotency keys on every state-changing request (`BR-SEC-08`, `ADR-008`); idempotent consumers; duplicate-delivery tests | Duplicate postings in tests; a duplicate event reaching a consumer in the sandbox | Mitigation planned |
| RSK-28 | Reputation | The simulation is mistaken for a live, licensed service, or claims in the pitch go beyond what exists | M | H | P3 | Banner and marks everywhere (`ADR-020`, `BR-DEM-01`); real versus simulated table; claims checklist; synthetic data | A screenshot without the banner in circulation; a jury member asks if money is real | Mitigation planned |
| RSK-29 | Brand | Trademark, domain or handle conflict with the name Wassla (`ADR-001`) | M | M | P3 | Checks in week 1; name in one brand config; fallbacks ready; redirect-friendly link domain | Search finds a similar mark in Tunisia or the EU; handle already taken | Open |
| RSK-30 | Money | Timer bugs: automatic release, refund or cancellation fires too early, too late or not at all | M | H | P1 | State machine guards and re-check on fire (`ADR-007`); periodic reconciler; injectable clock tests; alert on stuck orders | Orders past a deadline with no transition; accelerated-clock rehearsal shows wrong order | Mitigation planned |
| RSK-31 | AI | Language-model outage, rate limit or cost spike | M | M | P4 | Manual entry always works (`BR-AI-12`); provider abstraction; cheaper model for parsing; usage alerts | Error rate or latency spike from the provider; monthly cost above plan | Open |
| RSK-32 | Security | Forged or replayed partner or outbound webhooks | L | H | P2 | Signature and age checks (`BR-SEC-09`); dedupe by event ID (`ADR-008`); allow-listed sources if the partner supports it | Webhook with invalid signature or old timestamp | Mitigation planned |
| RSK-33 | Security | Account takeover through SIM swap, stolen phone or OTP phishing | M | H | P2 | OTP rules (`BR-SEC-01`); biometric and device binding (S-14); withdrawals only to the verified RIB (`BR-WAL-06`); agents never ask for OTP (`BR-AI-02`) | New device plus withdrawal soon after; repeated OTP requests | Open |
| RSK-34 | Operations | Ops mistakes or insider misuse in dispute decisions or document access | M | M | P2 | Audit log of every Ops access (`BR-SEC-05`); appeal by a different reviewer (`BR-DSP-04`); decision table | Appeals overturn many decisions; unusual access to documents | Open |
| RSK-35 | Business | The 4% fee does not cover partner, processor and support cost, or the €1 minimum is misread (`BR-FEE-03`, `BR-FEE-05`) | M | H | P4 | Obtain partner cost early; model net fee per order; revisit rate before the first real order; settle the interpretation of the minimum | Partner cost close to 4%; net fee per order near zero for small orders | Open |
| RSK-36 | Reputation | Scores are read as a credit decision, or show bias across groups (`ADR-016`) | M | M | P4 | Fixed sentence (`BR-SCR-06`); no credit use; fairness reviews (`BR-SCR-07`); lawyer check (LEG-21) | Users or partners describe the score as "loan eligibility"; large group gaps in distributions | Open |
| RSK-37 | Privacy | A legal ruling on data location forces a move away from the EU region (`ADR-015`) | M | M | P2 | Containerized deploy; no provider lock-in in the core; small number of data stores | Lawyer states a local-storage rule | Open |
| RSK-38 | Demo | Demo failure on the day: network, device, environment or timer problem | M | H | P3 | Backup video; three clean runs in a row (M5); real phone rehearsal; red-build rule; offline copy of the sandbox | A failed rehearsal; environment red within 48 hours of the demo | Mitigation planned |
| RSK-39 | Privacy | Personal data or voice sent to an AI or speech provider outside what is justified | M | H | P4 | Minimal prompts; no IDs, RIB or card data (`ADR-015`); synthetic data; provider terms checked (`ADR-011`) | Personal data found in prompts or logs; provider terms change | Mitigation planned |
| RSK-40 | Reputation | A marketing claim, such as "no similar product exists", turns out to be false or unproven | M | M | P3 | Present it as a research finding; re-check in interviews; claims reviewed (LEG-18) | A person names an existing similar service; interviews contradict the finding | Open |
| RSK-41 | Compliance | Money laundering or structuring through many small orders, or fake orders between related parties | M | H | P2 | KYC levels and limits (`BR-KYC-04`); monitoring rules (S-03); the lawyer and partner define duties (LEG-07, LEG-08) | Round-trip patterns between the same buyer and seller; many orders just under the limit | Open |
| RSK-42 | Distribution | An app store rejects the app or restricts over-the-air updates for a financial product | M | M | P3 | Review store policies early (`ADR-002`); test distribution for the pilot; web fallbacks for the buyer side | Review feedback from a store; a policy change on updates | Open |

## 6. Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-RSK-01 | The risk register is reviewed after each milestone (M0 to M5) and a risk rated H on both axes needs a named action within one working day | Per milestone | Keeps the register alive |
| BR-RSK-02 | Any risk with a trigger observed is escalated to the coordinator the same day | Same day | Shortens reaction time |

## Open questions

- Which ratings should the user adjust, given business knowledge we do not have (seasonality, buyer behavior, partner attitude)?
- Who acts as coordinator for escalation across P1 to P4?
- Should the register track cost or time impact per risk, not only H, M and L?
- Which risks need a rehearsed response (for example a mismatch in reconciliation or a prompt-injection incident) before the demo?
