# Dependency Map

Purpose: show how the four workstreams and their key tickets depend on each other, the critical path, the integration calendar by milestone, the hand-off checklist, and the shared interfaces with exact artefacts and "ready when" criteria.

Owner: P1, P2, P3, P4 (each owner keeps their own rows current; P3 keeps the calendar because P3 owns the demo script)
Related: [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [P1 backlog](p1-money-backlog.md) · [P2 backlog](p2-trust-backlog.md) · [P3 backlog](p3-experience-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md) · [Demo script](../07-demo-and-pitch/01-demo-script.md) · [Acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md)

## 1. Doc key

Backlog tickets cite documents with these codes. A code with a section sign (for example `TW §3`) points to a section of that file. `ADR-nnn` IDs live in the [decision log](../04-decisions/README.md).

| Code | Document |
|---|---|
| TW | [Team and work split](../00-product/03-team-and-work-split.md) |
| SC | [MoSCoW scope](../00-product/02-moscow-scope.md) |
| BL00 | [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) |
| BL01 | [Domain glossary](../01-business-logic/01-domain-glossary.md) |
| BL02 | [Escrow and order lifecycle](../01-business-logic/02-escrow-and-order-lifecycle.md) |
| BL03 | [Fees, FX and limits](../01-business-logic/03-fees-fx-and-limits.md) |
| BL04 | [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) |
| BL05 | [Cards](../01-business-logic/05-cards.md) |
| BL06 | [Disputes, refunds and chargebacks](../01-business-logic/06-disputes-refunds-and-chargebacks.md) |
| BL07 | [KYC, risk and fraud](../01-business-logic/07-kyc-risk-and-fraud.md) |
| BL08 | [Passport and scores](../01-business-logic/08-passport-and-scores.md) |
| BL09 | [AI agents behavior](../01-business-logic/09-ai-agents-behavior.md) |
| BL10 | [Books, inventory, Academy and Growth](../01-business-logic/10-books-inventory-academy-growth.md) |
| BL11 | [Notifications catalog](../01-business-logic/11-notifications-catalog.md) |
| BL12 | [Payment link and checkout rules](../01-business-logic/12-payment-link-and-checkout-rules.md) |
| BL13 | [Edge cases and failure modes](../01-business-logic/13-edge-cases-and-failure-modes.md) |
| AR01 | [System overview](../02-architecture/01-system-overview.md) |
| AR02 | [Backend architecture](../02-architecture/02-backend-architecture.md) |
| AR03 | [Mobile architecture](../02-architecture/03-mobile-architecture.md) |
| AR04 | [Data model](../02-architecture/04-data-model.md) |
| AR05 | [API and events](../02-architecture/05-api-and-events.md) |
| AR06 | [Partner bank integration](../02-architecture/06-partner-bank-integration.md) |
| AR07 | [AI architecture](../02-architecture/07-ai-architecture.md) |
| AR08 | [Security and privacy](../02-architecture/08-security-and-privacy.md) |
| AR09 | [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) |
| AR10 | [Testing and quality](../02-architecture/10-testing-and-quality.md) |
| DS01 | [Design principles and UX](../03-design/01-design-principles-and-ux.md) |
| DS02 | [Design system](../03-design/02-design-system.md) |
| DS03 | [Information architecture and navigation](../03-design/03-information-architecture-and-navigation.md) |
| DS04 | [Screen catalog](../03-design/04-screen-catalog.md) |
| DS05 | [User flows](../03-design/05-user-flows.md) |
| DS06 | [i18n, RTL, accessibility and voice UX](../03-design/06-i18n-rtl-accessibility-and-voice-ux.md) |
| DS07 | [Content and microcopy](../03-design/07-content-and-microcopy.md) |
| DS08 | [Buyer checkout and ops console design](../03-design/08-buyer-checkout-and-ops-console-design.md) |
| RC1 | [Regulatory and legal checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) |
| RC2 | [Risk register](../05-risk-compliance/02-risk-register.md) |
| DM1 | [Demo script](../07-demo-and-pitch/01-demo-script.md) |
| DM2 | [Acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md) |
| DM3 | [Pitch outline](../07-demo-and-pitch/03-pitch-outline.md) |

Decision records used by the backlogs: [ADR-001](../04-decisions/ADR-001-product-name-wassla.md), [ADR-002](../04-decisions/ADR-002-mobile-stack-react-native-expo.md), [ADR-003](../04-decisions/ADR-003-buyer-web-checkout-no-install.md), [ADR-005](../04-decisions/ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-006](../04-decisions/ADR-006-double-entry-ledger-and-integer-money.md), [ADR-007](../04-decisions/ADR-007-order-state-machine-and-event-log.md), [ADR-008](../04-decisions/ADR-008-idempotency-and-outbox.md), [ADR-009](../04-decisions/ADR-009-partner-adapter-and-sandbox.md), [ADR-010](../04-decisions/ADR-010-ai-agent-guardrails.md), [ADR-011](../04-decisions/ADR-011-darija-speech-strategy.md), [ADR-012](../04-decisions/ADR-012-notification-channels.md), [ADR-013](../04-decisions/ADR-013-offline-first-scope.md), [ADR-014](../04-decisions/ADR-014-i18n-and-rtl-first-class.md), [ADR-015](../04-decisions/ADR-015-data-residency-and-privacy.md), [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md), [ADR-020](../04-decisions/ADR-020-simulation-transparency.md).

## 2. Conventions shared by the four backlogs

| Item | Convention |
|---|---|
| Ticket IDs | `P1-001` to `P1-064`, `P2-001` to `P2-056`, `P3-001` to `P3-065`, `P4-001` to `P4-067`. 252 tickets in total. |
| Sizes | S ≈ 0.5 day, M ≈ 1 day, L ≈ 2.5 days of one person. These are ticket slices of the features in the MoSCoW file and were calibrated so that the Must tickets match the load table in `TW` §2. |
| Reviewers | P1 and P2 review each other. P3 and P4 review each other. AI safety tickets of P4 are also reviewed by P2. Design system and accessibility tickets of P3 are reviewed by P4. |
| Milestones | M0 Foundations (days 1–2), M1 Thin slice (days 3–7), M2 Complete Musts (days 8–12), M3 Should wave (days 13–16), M4 Could and hardening (days 17–18), M5 Demo freeze (days 19–20). All day numbers assume the 20-working-day time box, which is itself unconfirmed `[CONFIRM]`. |
| Dependencies | A ticket may start when every ticket in its "Deps" list has met its acceptance criteria, or when the provider has published a mock of the artefact (section 7). |

## 3. Workstream-level dependency graph

Arrows go from provider to consumer. Labels name the artefact.

```mermaid
flowchart LR
  P1["P1 Money"]
  P2["P2 Trust"]
  P3["P3 Experience"]
  P4["P4 Business and Intelligence"]

  P2 -->|"OpenAPI, mock, client by day 2"| P1
  P2 -->|"OpenAPI, mock, client by day 2"| P3
  P2 -->|"OpenAPI, mock, client by day 2"| P4
  P1 -->|"Order API and events, ledger posting"| P2
  P1 -->|"Order API and events"| P3
  P1 -->|"order.released, card.spend.settled"| P4
  P4 -->|"computeFee, quoteFx"| P1
  P4 -->|"dashboard, transactions, receipts"| P3
  P2 -->|"checkLimits, assessRisk"| P1
  P2 -->|"secrets and provider accounts"| P4
  P4 -->|"AI KYC and dispute recommendations"| P2
  P3 -->|"tokens and components"| P1
  P3 -->|"tokens and components"| P2
  P3 -->|"tokens and components"| P4
```

## 4. Key ticket dependency graph

Only the tickets that other tickets wait for are shown. The thick-outlined nodes are on the critical path (section 5). An arrow means "the target needs the source".

```mermaid
flowchart LR
  subgraph W2["P2 Trust"]
    P2_001["P2-001 Monorepo"]
    P2_003["P2-003 OpenAPI v0"]
    P2_004["P2-004 Mock and client"]
    P2_007["P2-007 DB, Redis, queues"]
    P2_009["P2-009 Phone OTP"]
    P2_015["P2-015 checkLimits v0"]
    P2_019["P2-019 KYC review"]
    P2_020["P2-020 L2 and L3 rules"]
    P2_022["P2-022 Limits on all flows"]
    P2_023["P2-023 Minimal dispute"]
    P2_035["P2-035 Dispute evidence"]
    P2_037["P2-037 Appeal"]
    P2_043["P2-043 Step-up OTP"]
    P2_048["P2-048 Security review"]
  end
  subgraph W1["P1 Money"]
    P1_001["P1-001 Money type"]
    P1_005["P1-005 Order contract"]
    P1_006["P1-006 Ledger"]
    P1_009["P1-009 Orders"]
    P1_010["P1-010 Checkout API"]
    P1_011["P1-011 Hosted payment"]
    P1_012["P1-012 Escrow hold"]
    P1_015["P1-015 Delivery signals"]
    P1_016["P1-016 Release"]
    P1_021["P1-021 Thin slice test"]
    P1_022["P1-022 Shipping timers"]
    P1_025["P1-025 Dispute freeze"]
    P1_029["P1-029 Refusal message"]
    P1_030["P1-030 Limits integration"]
    P1_038["P1-038 Wallet model"]
    P1_039["P1-039 Withdrawal"]
    P1_050["P1-050 Card issuance"]
    P1_055["P1-055 Card spend event"]
    P1_060["P1-060 Demo reset"]
  end
  subgraph W4["P4 Business and Intelligence"]
    P4_001["P4-001 computeFee"]
    P4_002["P4-002 quoteFx"]
    P4_006["P4-006 Contract entries"]
    P4_007["P4-007 Link API"]
    P4_009["P4-009 Shipping proof"]
    P4_012["P4-012 History read model"]
    P4_013["P4-013 Dashboard read model"]
    P4_014["P4-014 Speech benchmark"]
    P4_022["P4-022 AI platform"]
    P4_023["P4-023 Tool registry and gate"]
    P4_028["P4-028 Books backend"]
    P4_030["P4-030 Auto entries"]
    P4_031["P4-031 Speech-to-text"]
    P4_033["P4-033 Parsing"]
    P4_034["P4-034 Assistant agent"]
    P4_035["P4-035 Assistant screens"]
    P4_047["P4-047 Card spend in Books"]
  end
  subgraph W3["P3 Experience"]
    P3_006["P3-006 API client wiring"]
    P3_008["P3-008 Login UI"]
    P3_012["P3-012 Buyer checkout"]
    P3_014["P3-014 Order detail"]
    P3_017["P3-017 Dashboard v0"]
    P3_020["P3-020 Mobile e2e"]
    P3_021["P3-021 KYC screens"]
    P3_028["P3-028 Dispute screens"]
    P3_038["P3-038 Wallet screens"]
    P3_039["P3-039 Withdraw UI"]
    P3_042["P3-042 Full dispute UI"]
    P3_047["P3-047 Navigation slots"]
    P3_050["P3-050 Card screens"]
    P3_062["P3-062 Rehearsals"]
  end

  P2_001 --> P2_003
  P2_003 --> P2_004
  P2_003 --> P1_005
  P2_003 --> P4_006
  P2_004 --> P3_006
  P2_004 --> P3_012
  P2_007 --> P1_006
  P1_001 --> P1_006
  P1_001 --> P4_001
  P1_001 --> P4_002
  P1_006 --> P1_009
  P1_009 --> P1_010
  P4_007 --> P1_010
  P1_010 --> P3_012
  P1_010 --> P1_011
  P1_011 --> P1_012
  P1_006 --> P1_012
  P4_009 --> P1_015
  P1_012 --> P1_015
  P1_015 --> P1_016
  P1_012 --> P1_016
  P4_001 --> P1_016
  P4_002 --> P1_016
  P1_016 --> P1_021
  P1_016 --> P4_012
  P4_012 --> P4_013
  P4_013 --> P3_017
  P1_012 --> P3_014
  P4_012 --> P3_014
  P2_009 --> P3_008
  P3_012 --> P3_020
  P1_021 --> P1_022

  P2_015 --> P1_030
  P2_019 --> P2_020
  P2_020 --> P2_022
  P2_022 --> P1_030
  P2_019 --> P3_021
  P2_023 --> P1_025
  P2_023 --> P3_028
  P1_016 --> P1_029

  P1_016 --> P1_038
  P1_038 --> P1_039
  P2_043 --> P1_039
  P1_038 --> P3_038
  P1_039 --> P3_039
  P2_035 --> P2_037
  P2_037 --> P3_042
  P1_029 --> P4_034
  P4_014 --> P4_031
  P4_031 --> P4_033
  P4_022 --> P4_023
  P4_023 --> P4_034
  P4_033 --> P4_034
  P4_028 --> P4_030
  P1_016 --> P4_030
  P4_034 --> P4_035
  P3_047 --> P4_035

  P1_038 --> P1_050
  P1_050 --> P3_050
  P1_050 --> P1_055
  P1_055 --> P4_047
  P4_030 --> P4_047
  P2_048 --> P1_060
  P1_060 --> P3_062
  P4_035 --> P3_062

  classDef crit stroke-width:4px;
  class P2_003,P2_004,P1_006,P1_009,P1_010,P1_011,P1_012,P1_015,P1_016,P1_021,P1_038,P1_039,P4_034,P4_035,P1_060 crit;
```

## 5. Critical path

The critical path is the chain of tickets with no float: if one slips, the milestone exit slips with it. It is shown as the chain below, followed by a table.

```mermaid
flowchart TD
  A["P2-001 Monorepo and CI"] --> B["P2-003 OpenAPI v0"]
  B --> C["P2-004 Mock and client (end of day 2)"]
  C --> D["P3-012 Buyer checkout page"]
  F["P1-001 Money type"] --> G["P1-006 Ledger schema"]
  G --> H["P1-009 Order creation"]
  H --> I["P1-010 Checkout API"]
  I --> J["P1-011 Hosted payment sandbox"]
  J --> K["P1-012 Escrow hold"]
  K --> L["P1-015 Delivery signals"]
  L --> M["P1-016 Release posting"]
  S["P4-001 and P4-002 Fee and FX"] --> M
  M --> N["P1-021 Thin slice test and P3-020 mobile e2e"]
  D --> N
  N --> O["M1 exit, day 7"]
  O --> Q["P2-019 to P2-022 KYC and limits"]
  O --> R["P1-022 to P1-024 Timers"]
  Q --> T["M2 exit, day 12"]
  R --> T
  T --> U["P1-038 Wallet model"]
  U --> V["P1-039 Withdrawal with P2-043 step-up"]
  V --> W["P3-039 Withdraw UI"]
  T --> X["P4-022 and P4-023 AI foundation"]
  Y["P4-014 Speech benchmark"] --> Z["P4-031 and P4-033 Speech and parsing"]
  X --> AA["P4-034 Assistant"]
  Z --> AA
  AA --> AB["P4-035 Assistant screens"]
  W --> AC["M3 exit, day 16"]
  AB --> AC
  AC --> AD["P1-060 Demo reset and staged orders"]
  AD --> AE["Three clean runs, day 20"]
```

| Segment | Tickets | Why it is critical | If it slips |
|---|---|---|---|
| Contract by day 2 | P2-001, P2-003, P2-004, with P1-005 and P4-006 | P3 builds every screen against the mock; P1 and P4 add their entries first | P3 idles or builds against guesses; contract drift |
| Ledger to release (thin slice) | P1-001, P1-006, P1-009 to P1-012, P1-015, P1-016 | Everything downstream (history, dashboard, Books, wallet, notifications) consumes release events | M1 exit moves; P4 can help with Must overflow (P4-021) |
| Fee and FX functions | P4-001, P4-002 | P1-016 calls them; they are the first P4 deliverable | Release posting cannot be finished; P1 writes a temporary copy, which is forbidden by the money rules |
| Limits and KYC | P2-013, P2-015, P2-019 to P2-022 | P1 and P3 consume the limit checks; M-04 is a Must | AT13 cannot pass; links cannot be limited |
| Timers | P1-013, P1-022 to P1-024 | AT6 and the accelerated-clock demo moment depend on them | Demo cannot show automatic release |
| Wallet and withdrawal | P1-038, P1-039, P2-043, P3-038, P3-039 | The wallet withdrawal is a demo moment; XL feature in the shortest window | Cut line falls back to payout (P1-028) |
| Voice to assistant | P4-014, P4-022, P4-023, P4-031, P4-033 to P4-036, P3-047 | AT1 and AT7 and the darija demo moment | Demo uses typed input and recorded clip (see `DM1` failure playbook) |
| Freeze and rehearsals | P1-060, P1-063, P3-060, P3-062 | Three clean runs on a real phone are the Definition of Done | No demo-ready statement |

## 6. Integration calendar by milestone

Day numbers assume the 20-day time box. "Smoke check" is what the team verifies together at the 10-minute mid-day integration check.

### M0 Foundations (days 1–2)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 1 | Monorepo and CI green | P2 to all (P2-001, P2-002) | Fresh clone builds; a failing test blocks merge |
| 1 | State names agreed | P1 to all (P1-002) | Everyone uses the same 12 state names |
| 1 | Token draft | P3 to all (P3-001) | Colors for held, released, dispute exist |
| 2 | OpenAPI v0 merged with P1 and P4 entries | P2 with P1, P4 (P2-003, P1-005, P4-006) | Linter passes |
| 2 | Mock server and client published | P2 to P3, P4, P1 (P2-004) | P3 app runs on the mock with one command |
| 2 | Sandbox adapter stub and clock | P1 to all (P1-003, P1-004) | Stub answers four operations; clock modes switch |
| 2 | Fee and FX v0 in `packages/domain` | P4 to P1 (P4-001, P4-002) | €80 gives fee €3.20 and net €76.80 |
| **Exit** | Everyone runs the app against the mock; CI is green | | |

### M1 Thin slice (days 3–7)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 3 | Database, queues, migrations | P2 to P1, P4 (P2-007) | A migration runs; a delayed job fires |
| 4 | Login end to end | P2 + P4 + P3 (P2-009, P4-010, P3-008) | SMS OTP arrives; login succeeds on the phone |
| 4 | Link creation | P4 to P3 (P4-007, P3-010) | A link is created from the app |
| 5 | Checkout API and page | P1 to P3 (P1-010, P3-012) | Buyer page loads the link and shows the total |
| 5 | Shipping proof API | P4 to P1, P3 (P4-009, P1-014, P3-015) | Four items required to ship |
| 5 | Simulation flag | P1 to P3 (P1-019, P3-019) | Banner on every surface |
| 6 | Hosted payment and escrow hold | P1 to P3, P4 (P1-011, P1-012, P3-013, P4-011) | Order shows PAID_HELD; seller gets notification |
| 7 | Release and read models | P1 to P4 to P3 (P1-016, P4-012, P4-013, P3-014, P3-017) | Dashboard shows €76.80 released |
| 7 | Thin slice tests | P1, P3 (P1-021, P3-020) | AT2 and AT4 pass automatically |
| **Exit** | One order completes with ledger entries and notifications, no polish; demo 1 | | |

### M2 Complete Musts (days 8–12)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 8 | Use of the P4 buffer decided | P4 to P1, P3 (P4-021) | Named tickets move to P4 |
| 8 | Error code catalogue | P1 to P3 (P1-035) | Every refusal has a message key |
| 9 | Limits contract live | P2 to P1 (P2-015, P1-030) | L0 and L1 limits enforced at link and checkout |
| 9 | Sandbox controls and panel | P1 to P2 (P1-036, P2-025) | Operator advances the clock from the console |
| 9 | Dispute freeze | P2, P1, P3 (P2-023, P1-025, P3-028) | A dispute stops release |
| 10 | KYC end to end | P2 to P3 (P2-019, P3-021) | Document reviewed in console, level changes on phone |
| 10 | Timers on accelerated clock | P1 (P1-022 to P1-024) | AT6 steps fire in order |
| 11 | Payout and refunds | P1 to P3 (P1-026 to P1-028, P3-024, P3-025) | Refund and payout shown correctly |
| 11 | Notifications complete | P4 (P4-017, P4-018) | Every Must state has a message in three languages |
| 12 | Security baseline and Must acceptance | all (P2-032) | All 30 Musts meet their acceptance criteria; demo 2 |
| **Exit** | All 30 Musts pass their acceptance criteria | | |

### M3 Should wave (days 13–16)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 13 | Navigation slots; wallet model | P3, P1 (P3-047, P1-038, P3-038) | P4 module registers a route; wallet shows sub-balances |
| 13 | Books and speech | P4 (P4-028, P4-029, P4-031) | Entry saved; audio transcribed |
| 14 | Withdrawal | P1, P2, P3 (P1-039, P2-043, P3-039) | OTP step-up then withdrawal shown pending |
| 14 | Full disputes | P2 to P3 (P2-035 to P2-037, P3-042) | Seller replies; Ops decides; appeal visible |
| 14 | Parsing | P4 (P4-033) | 9 of 10 demo sentences correct |
| 15 | Assistant and guardrails | P4 + P1 (P4-034 to P4-036, P1-029) | Draft link by voice; the same refusal text everywhere |
| 15 | Chargebacks, biometric, offline, Passport | P1, P2, P3, P4 (P1-046, P1-047, P2-039, P2-041, P3-043, P3-044, P4-039, P4-045) | Each visible in its screen |
| 16 | Demo of voice link creation and wallet withdrawal | all (P3-048) | Run sheet v1 rehearsed once |
| **Exit** | Demo with voice link creation and wallet withdrawal | | |

### M4 Could and hardening (days 17–18)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 17 | Cards, only if M3 is stable | P1 to P3, P4 (P1-050 to P1-055, P3-050, P3-051, P4-047) | Card issued; spend appears in Books at grade 3 |
| 17 | Scores and consent, only if M3 is stable | P4 (P4-050 to P4-053, P4-048, P4-049) | Worked example gives BHS 81 and FRS 69 |
| 17 | Security review | P2 with P1, P4 (P2-048, P1-058, P4-062) | No critical or high finding open |
| 18 | AI evaluations | P4 (P4-061) | Targets of `BR-AI-08` met or stated honestly |
| 18 | Accessibility pass 2; feature freeze at end of day | P3 (P3-057) | AT28 and AT30 pass |
| **Exit** | AI targets met; no open critical issues | | |

### M5 Demo freeze (days 19–20)

| Day | Integration event | Provider to consumer | Smoke check |
|---|---|---|---|
| 19 | Demo data and devices | P1, P2, P4, P3 (P1-060, P2-053, P4-063, P3-060) | One command resets everything; phones show banner |
| 19 | Environment freeze and snapshot | P2, P1 (P2-052, P1-063) | Restore rehearsed |
| 19 | Rehearsals, first full runs | all (P3-062) | Runs finish within 3 minutes |
| 20 | Three clean runs on a real phone; backup video final | all (P1-061, P2-054, P4-066, P1-064) | AT1 to AT12 pass three times in a row |
| **Exit** | Three clean runs on a real phone | | |

## 7. Hand-off checklist

Use this checklist for every hand-off between workstreams. The provider ticks the left column, the consumer ticks the right column, in the stand-up or the mid-day check.

| # | Provider checks | Consumer checks |
|---|---|---|
| 1 | The artefact is in the OpenAPI file (or in `packages/domain` for pure functions) and the file passed the linter | The consumer read the contract and confirmed in writing that it is enough |
| 2 | The mock server returns a documented example for every response, including errors | The consumer built against the mock without asking for a change, or asked for the change in the file |
| 3 | The real endpoint or function runs on the sandbox environment | The consumer ran one end-to-end call on the sandbox |
| 4 | Contract tests pass in CI | The consumer's tests that use it pass in CI |
| 5 | Errors use the shared error codes and message keys (P1-035) | The consumer shows a human message for every code, in three languages |
| 6 | State-changing calls accept and honor the idempotency key (`BR-SEC-08`) | The consumer sends one key per user action and does not retry with a new key |
| 7 | Events have stable names, fields and replay (P1-020) | The consumer handles duplicates and out-of-order delivery |
| 8 | Access control is defined: who may call it, and an audit entry is written where required | The consumer never calls it with broader rights than needed |
| 9 | Money fields are integer minor units with a currency code | The consumer displays amounts without arithmetic on floating point numbers |
| 10 | The provider's documentation file is updated | The consumer records any gap as a proposed catalog addition |
| 11 | The simulation flag is respected and the banner shows | The consumer's screen shows the banner |
| 12 | The paired reviewer approved the pull request | The consumer's paired reviewer approved theirs |

## 8. Shared interfaces: exact artefacts and "ready when" criteria

Rows 1 to 11 expand the table in `TW` §3. Rows 12 to 19 are interfaces found while writing the backlogs and are `[PROPOSED]`.

| # | Provider to consumer | Exact artefacts | Ready when | Needed by | Tickets |
|---|---|---|---|---|---|
| 1 | P2 to everyone | OpenAPI 3.1 file in `packages/api-client` with conventions (error shape, pagination, idempotency header, `/v1` prefix, money as integer minor units); mock server; generated TypeScript client | Linter passes in CI; the mock returns an example for every endpoint listed by P1-005 and P4-006; the client is published; P3 runs the app against the mock with one command | Day 2 | P2-003, P2-004, P1-005, P4-006 |
| 2 | P1 to P2, P3, P4 | Order lifecycle endpoints under `/v1/orders`; status enum identical to the state table; order timeline endpoint; the event set `order.paid`, `order.held`, `order.shipped`, `order.delivered`, `order.confirmed`, `order.released`, `order.refunded`, `order.disputed` in the outbox | A sandbox order goes from CREATED to RELEASED with every event written once; payload schema tests pass; a test subscriber receives and replays events | Day 7 (core), day 12 (timers) | P1-002, P1-009, P1-017, P1-020, P1-022 to P1-024 |
| 3 | P1 to P2, P3, P4 | Ledger posting API (internal) and balance and posting query endpoints | A posting that does not balance is refused by the database; balances equal the sum of postings; owner-only access is tested | Day 7 (posting), day 12 (queries) | P1-006, P1-032 |
| 4 | P4 to P1 | `computeFee` and `quoteFx` as pure functions in `packages/domain` | Fixture tests pass (€80 gives fee €3.20 and net €76.80; fee rounding half up once; minimum €1.00; quote expires after 30 seconds); property tests pass; P1-016 calls them | Day 2 (v0), day 5 (final) | P4-001, P4-002, P4-003 |
| 5 | P4 to P3 | `GET /v1/dashboard` and `GET /v1/transactions`; receipt data | Mock examples on day 2; real endpoints return figures that equal the ledger to the cent; a change shows within 5 seconds | Day 2 (mock), day 7 (real) | P4-006, P4-012, P4-013, P4-019 |
| 6 | P2 to P1 | `checkLimits(user, amount)` and `assessRisk(order)` with frozen signatures and a reason code list | Signatures frozen on day 3; v0 enforces L0 and L1 limits and returns "allow"; table-driven test matches section D of the catalog; full limits by day 10; risk rules by day 14 | Day 3 (shape), day 10 (limits), day 14 (risk) | P2-015, P2-022, P2-033, P1-030, P1-031 |
| 7 | P2 to P4 | Secrets and provider accounts for SMS, WhatsApp, email and push; secret store access for the `notifications` module | Sandbox credentials are in the secret store; one test message per channel is delivered | Day 4 | P2-005, P4-010 |
| 8 | P4 to P2 | AI KYC pre-check and dispute helper outputs as recommendation objects (checks or evidence reviewed, rule applied, recommendation, confidence, model and prompt version) attached to review tickets | The object shape is in the OpenAPI file; the ops panel renders a seeded example labelled "AI-generated"; it never pre-fills a decision | Day 15 | P4-043, P4-044, P2-042 |
| 9 | P3 to all | `packages/design-tokens` and `packages/ui` components | v0 published on day 2 with the component list; both apps consume it; right-to-left tests pass | Day 2 (v0) | P3-001, P3-002 |
| 10 | P1 to P4 | Domain event `order.released` with order ID, seller ID, gross, fee, net, currency, rate, release time and the fact that the evidence is grade 3 | The consumer test creates one Books entry at grade 3 per event; duplicates ignored | Day 7 (payload), day 14 (consumer) | P1-016, P1-020, P4-030 |
| 11 | P1 to P4 | Domain event `card.spend.settled` with card ID, amount, currency, merchant category, settlement time, reversal marker | AT19 passes: the spend appears in Books at grade 3 once | Day 17 | P1-055, P4-047 |
| 12 | P1 to P3 `[PROPOSED]` | Error and refusal code catalogue with message keys, including the single message for held funds | Every refusal path has one code; the held-funds text is identical on every screen | Day 8 | P1-029, P1-035, P3-032 |
| 13 | P2 to P1, P3, P4 `[PROPOSED]` | Step-up OTP service bound to a purpose and amount, used for withdrawal, auto-payout, card reveal and consent | Proof expires after 5 minutes and cannot be reused; used by P1-039, P3-039 and P4-048 | Day 13 | P2-043 |
| 14 | P2 to P1, P3 `[PROPOSED]` | KYC level and limits read service, including wallet cap and card limits by level | A level change on the phone matches the ops decision; values match catalog sections D, G and H | Day 10 | P2-013, P2-020, P2-022 |
| 15 | P2 and P1 `[PROPOSED]` | Dispute interface in both directions: open dispute to freeze order; decision to refund or release | A dispute stops release; a decision starts the right flow and writes the events | Day 9 (open), day 14 (decision) | P2-023, P1-025, P2-036 |
| 16 | P1 to P2 `[PROPOSED]` | Sandbox control endpoints (clock, partner outcome, chargeback, mismatch, reset) and the ops panel | Operator advances the clock, forces outcomes and resets to the seed; all audited | Day 9 | P1-036, P2-025 |
| 17 | P1 to all `[PROPOSED]` | Simulation flag in the API and response headers | Banner shows on every surface; no environment returns false | Day 5 | P1-019, P3-019 |
| 18 | P3 to P4 `[PROPOSED]` | Navigation slots and shared components for the Assistant, Books, Inventory, Passport and score modules | A P4 module is added by registering a route | Day 13 | P3-047 |
| 19 | P4 to P1, P3 `[PROPOSED]` | Shipping proof API (carrier, tracking, two photos) | A ship request without all four items is refused with the item named | Day 5 | P4-009, P1-014, P3-015 |

## 9. Calendar reality check (effort against capacity)

All figures are derived from the ticket sizes in the four backlogs (S 0.5, M 1, L 2.5 person-days). They are estimates, not measurements.

| Milestone | P1 | P2 | P3 | P4 | Team total | Team capacity (4 people × window) | Over capacity |
|---|---|---|---|---|---|---|---|
| M0 Foundations (2 days) | 2.5 | 6.0 | 6.0 | 4.0 | 18.5 | 8 | 10.5 |
| M1 Thin slice (5 days) | 16.5 | 10.0 | 13.5 | 8.5 | 48.5 | 20 | 28.5 |
| M2 Complete Musts (5 days) | 12.5 | 13.5 | 15.5 | 12.0 | 53.5 | 20 | 33.5 |
| M3 Should wave (4 days) | 13.0 | 14.5 | 14.0 | 23.0 | 64.5 | 16 | 48.5 |
| M4 Could and hardening (2 days) | 9.5 | 4.0 | 9.5 | 13.5 | 36.5 | 8 | 28.5 |
| M5 Demo freeze (2 days) | 3.5 | 3.0 | 4.0 | 3.5 | 14.0 | 8 | 6.0 |
| **Total (20 days)** | **57.5** | **51.0** | **62.5** | **64.5** | **235.5** | **80** | **155.5** |

What this says:
- The four backlogs add up to about 235 person-days. The load table in `TW` §2 adds up to 234 (62 + 48 + 56 + 68), so the backlogs agree with the foundation, and the foundation does not fit a 20-day time box.
- With 80 person-days available, 20 days deliver M0 and M1 (67 person-days) plus about 13 days of M2. That is the first row of the cut line (thin slice) and part of the Musts.
- All Musts (M0 to M2 tickets, about 120 person-days including the P4 buffer and AI groundwork) need about 6 weeks for four people. The full scope needs about 12 weeks (59 working days each).
- A one-week plan is already described in `TW` §6; it matches the first row of the cut line.

## Open questions

1. **Time box:** is the real calendar 20 working days, or longer? The backlogs and the load table need about 59 working days for everything and about 30 for the Musts. The decision sets which cut-line row is the target.
2. **Who owns the integration calendar day to day?** Proposed: P3, because P3 owns the demo script. Needs a team decision.
3. **Mock first or real first for P4 read models?** The calendar assumes the real endpoints by day 7. If P1's release slips, P4 can build from seeded events; confirm this fallback.
4. **Partner sandbox capabilities:** which of cards, tokenization, chargeback simulation and statements the partner sandbox supports decides whether P1-050 to P1-057 are built on the partner or on Wassla's own simulator `[CONFIRM]`.
5. **Shared interfaces 12 to 19:** these are proposals found while writing the backlogs. They need acceptance by the owners before they are treated as contracts.
