# Decision Log and Open Decisions

Purpose: list every architecture decision record (ADR), and every decision that still needs an answer from the user or an outside party, with the default we use meanwhile.
Owner: P1 to P4 (each ADR names its own owner; the coordinator keeps this log)
Related: [Root README](../README.md) · [Documentation guide](../00-product/00-documentation-guide.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Risk register](../05-risk-compliance/02-risk-register.md)

## 1. How ADRs work here

- One file per decision, numbered `ADR-nnn`. Every ADR has: status, date, context, decision, options considered, consequences (good, bad, risks), related rules, features and ADRs, and a review trigger.
- **Status values:** `Accepted for hackathon` (we build with it and revisit against real data or advice) or `Proposed` (needs an answer or a test before it is final).
- All current ADRs are dated 2026-12-05.
- A decision is changed by writing a new ADR that supersedes the old one; the old file keeps its text and gets a status line pointing to the new one.
- Numbers live in the business rules catalog. ADRs refer to rule IDs.

## 2. Decision log

| ID | Title | Status | Date | Owner | Link |
|---|---|---|---|---|---|
| ADR-001 | Product name is Wassla (working name) | Accepted for hackathon | 2026-12-05 | P3 | [ADR-001](ADR-001-product-name-wassla.md) |
| ADR-002 | Mobile stack: React Native with Expo and TypeScript | Accepted for hackathon | 2026-12-05 | P3 | [ADR-002](ADR-002-mobile-stack-react-native-expo.md) |
| ADR-003 | Buyer pays on a mobile web checkout, no install, no account | Accepted for hackathon | 2026-12-05 | P3 | [ADR-003](ADR-003-buyer-web-checkout-no-install.md) |
| ADR-004 | Modular monolith, not microservices | Accepted for hackathon | 2026-12-05 | P2 | [ADR-004](ADR-004-modular-monolith.md) |
| ADR-005 | Partner-held funds: wallet as ledger view, partner-issued cards | Accepted for hackathon (legal structure `[CONFIRM]`) | 2026-12-05 | P1 | [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md) |
| ADR-006 | Double-entry append-only ledger and integer minor-unit money | Accepted for hackathon | 2026-12-05 | P1 | [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md) |
| ADR-007 | Order state machine and immutable event log | Accepted for hackathon | 2026-12-05 | P1 | [ADR-007](ADR-007-order-state-machine-and-event-log.md) |
| ADR-008 | Idempotency keys and transactional outbox | Accepted for hackathon | 2026-12-05 | P1 | [ADR-008](ADR-008-idempotency-and-outbox.md) |
| ADR-009 | Partner adapter pattern with sandbox bank and accelerated clock | Accepted for hackathon | 2026-12-05 | P1 | [ADR-009](ADR-009-partner-adapter-and-sandbox.md) |
| ADR-010 | AI agent guardrails | Accepted for hackathon | 2026-12-05 | P4 | [ADR-010](ADR-010-ai-agent-guardrails.md) |
| ADR-011 | Darija speech strategy | Proposed (pending benchmark) | 2026-12-05 | P4 | [ADR-011](ADR-011-darija-speech-strategy.md) |
| ADR-012 | Notification channels | Accepted for hackathon (provider open) | 2026-12-05 | P4 | [ADR-012](ADR-012-notification-channels.md) |
| ADR-013 | Offline-first scope | Accepted for hackathon | 2026-12-05 | P3 | [ADR-013](ADR-013-offline-first-scope.md) |
| ADR-014 | i18n and right-to-left first-class | Accepted for hackathon | 2026-12-05 | P3 | [ADR-014](ADR-014-i18n-and-rtl-first-class.md) |
| ADR-015 | Data residency and privacy | Proposed (pending legal advice) | 2026-12-05 | P2 | [ADR-015](ADR-015-data-residency-and-privacy.md) |
| ADR-016 | Scores separate and never a credit decision | Accepted for hackathon | 2026-12-05 | P4 | [ADR-016](ADR-016-scores-separate-and-not-credit-decisions.md) |
| ADR-017 | Monorepo and contracts-first | Accepted for hackathon | 2026-12-05 | P2 | [ADR-017](ADR-017-monorepo-and-contracts-first.md) |
| ADR-018 | Chargeback liability with the seller | Accepted for hackathon (terms `[CONFIRM]`) | 2026-12-05 | P1 | [ADR-018](ADR-018-chargeback-liability.md) |
| ADR-019 | Scope strategy: MoSCoW, cut line | Accepted for hackathon | 2026-12-05 | P3 | [ADR-019](ADR-019-scope-and-cut-line.md) |
| ADR-020 | Simulation transparency | Accepted for hackathon | 2026-12-05 | P3 | [ADR-020](ADR-020-simulation-transparency.md) |
| ADR-021 | Chat is built in-house on PostgreSQL, with cursor polling and push | Accepted for hackathon | 2026-12-05 | P4 | [ADR-021](ADR-021-chat-transport-and-build-in-house.md) |
| ADR-022 | Autonomous AI actions and bill payments | Proposed (simulation only; real money `[CONFIRM]`) | 2026-12-05 | P4 | [ADR-022](ADR-022-autonomous-ai-actions-and-bill-payments.md) |
| ADR-023 | Voice-first virtual assistant persona and humor boundaries | Accepted for hackathon | 2026-12-05 | P4/P3 | [ADR-023](ADR-023-voice-first-virtual-assistant-persona.md) |
| ADR-024 | GLM 4.7 Flash, ElevenLabs voice, memory and on-topic assistant | Accepted for hackathon (real money `[CONFIRM]`) | 2026-12-05 | P4 | [ADR-024](ADR-024-glm-elevenlabs-memory-and-on-topic-assistant.md) |

## 3. Open decisions that need the user

Each item needs an answer from the user, the team, the partner or a lawyer. Until it is answered, the team uses the default shown, so no work waits.

| # | Decision needed | Why it matters | Default we use meanwhile | Related |
|---|---|---|---|---|
| 1 | **Name check:** trademark (Tunisia, EU), domain, app-store handles, native review of the Arabic spelling | A conflict late in the project costs brand work and breaks shared links | Use Wassla; keep the name in one brand config; fallbacks Thiqa, Jisr, Dhamen | ADR-001, RSK-29 |
| 2 | **Hackathon dates and duration** | All day numbers in the team file and milestones assume 20 working days | 20 working days; if one week, follow the "only 1 week" plan in the team file | ADR-019, RSK-18 |
| 3 | **Partner bank choice** and timeline for a term sheet and test access | Decides the adapter shape, holds, sub-balances, cards, payout times, chargeback terms, fee cost (`BR-FEE-05`) | Sandbox bank only; all partner-dependent numbers stay `[CONFIRM]` | ADR-009, RSK-06, RSK-20 |
| 4 | **Legal structure for wallet and cards** (agent model, licence, who is issuer) | Decides if S-08 and C-01 can ever go live and how we may describe them | Wallet and cards simulated and labelled; not announced to real users; escrow-only fallback kept working | ADR-005, RSK-12, RSK-13 |
| 5 | **Hosting region** and data-location rules | Changing region later is a migration; personal data rules may restrict location | EU region, synthetic data only, containers, no provider lock-in in the core | ADR-015, RSK-37 |
| 6 | **WhatsApp provider** and business-account approval | Share button works without it, but notifications and templates depend on it; policy may limit content | Share via the WhatsApp share button; notifications by push, SMS and email; WhatsApp behind the same interface and stubbed | ADR-012, RSK-25 |
| 7 | **Speech provider** (2 to 3 candidates) and who records the 100 sentences | Voice acceptance (`BR-AI-08`) and the "voice-first" claim depend on it | Benchmark in week 1; typed input always available; no voice claim if the target is not met | ADR-011, RSK-17 |
| 8 | **Interpretation of the €1 minimum fee** (`BR-FEE-03`): minimum fee per order, or something else (such as a minimum order value) | Changes fee on small orders and the economics (`BR-FEE-05`) | A minimum fee of €1.00 per order, as written in the catalog | ADR-018, RSK-35 |
| 9 | **Grouping of Passport and scores in priority** (Passport is S-13 Should; scores are C-07 and C-08 Could; the vision lists Passport as a differentiator) | Decides if the "financial identity" story is complete in the demo | Keep the scope file as is: Passport Should, scores Could, scores only after Shoulds are green | ADR-016, ADR-019 |
| 10 | **Team skill fit** against the four profiles (P1 to P4) | A wrong fit makes P1 or P3 the bottleneck | Assume the profiles in the team file; check in the first two days; P4 helps on Musts | ADR-019, RSK-18, RSK-26 |
| 11 | **Demo language** (spoken language, on-screen language, subtitles) | The pitch must show darija, French and English honestly and fit the jury | Seller flows in darija, buyer checkout in French, English subtitles; the three languages are shown in the app | ADR-014 |
| 12 | **Who presents** and who runs the demo environment | Presenter and operator must rehearse; key-person dependency | P3 presents (owns the script), P1 runs data and environment; a backup person named for each | ADR-020, RSK-38 |
| 13 | **Chargeback terms and reserve** from the partner | Decides seller terms, bad-debt exposure and the ledger configuration | No reserve modelled; ledger supports one; seller bears chargebacks per plan | ADR-018, RSK-22 |
| 14 | **AI provider data terms** (retention, training, region) for language and speech models | Personal data and voice must not go where we cannot justify it | Synthetic data only; minimal prompts; no IDs, RIB or card data in prompts | ADR-010, ADR-015, RSK-39 |
| 15 | **Digit style in Arabic screens** (Western or Arabic-Indic) | Affects every amount and date display | Western digits for amounts until design review decides | ADR-014 |
| 16 | **Who owns the lawyer and bank questions** and who contacts them | The checklist only works if someone sends the questions | P2 owns the checklist; the user opens the first contacts | ADR-005, ADR-015 |
| 17 | **Marketing claims** such as "no similar product exists" | An unverified claim can mislead and create legal exposure | Present it only as a research finding to be re-checked in interviews | ADR-020, RSK-40 |
| 18 | **Partner authority for autonomous bill payments** (ADR-022): may the agent initiate bill payments and own-bank transfers from `AVAILABLE`, and what mandate wording is enforceable? | Full autonomy A4 depends on it; the bank and lawyer must answer | Simulation only; no real-money A4; the demo labels it simulated | ADR-022, LEG-01, LEG-03, LEG-07, LEG-12 |

## 4. Proposed catalog additions

These are not in the business rules catalog yet. The coordinator decides whether to merge them. All are `[PROPOSED]`.

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-DEM-05 | Exports (PDF invoice, receipt, Passport), notification templates and shared-link previews produced in a sandbox environment carry a visible "Simulation" mark | Every export and template | Extends `BR-DEM-01` beyond screens (`ADR-020`) |
| BR-NOT-01 | Critical events use a channel fallback chain (push, WhatsApp where allowed, SMS); buyer receipts go by email | Fallback delay to be set | Notification reliability (`ADR-012`) |
| BR-OFF-01 | Only bookkeeping entries, voice drafts and read caches work offline; link creation and all money, card, dispute and KYC actions need a connection | As listed | Money safety (`ADR-013`) |
| BR-PRV-01 | Default hosting is an EU region until a lawyer states otherwise; the sandbox and staging hold synthetic data only | EU, synthetic | Data residency (`ADR-015`) |
| BR-SCR-10 | Scores are never an input to KYC levels, limits, fraud rules, dispute outcomes or fees | Absolute | Keeps scores from becoming a credit decision (`ADR-016`) |
| BR-AI-13 | Confirmation screens are rendered from server-held parameters, not from model text | Absolute | Prevents a misleading confirmation (`ADR-010`) |

## 5. Conflicts and tensions noticed in the foundation files

| Where | Observation | Proposed handling |
|---|---|---|
| README and vision, "licensed partner holds the money" | Wording says the partner holds the money, while the wallet and cards add a Wassla-run ledger and instruction role (`ADR-005`). The old claim "we never touch the money" is no longer true in the strict sense. | Reword public texts as in `ADR-005`, after legal review `[CONFIRM]` |
| `BR-AI-03` | Tagged both `[v1]` and `[PROPOSED]` | Coordinator to choose one tag |
| Scope: S-08 wallet is a Should, but `BR-ORD-06` and the release flow mention the wallet in the Must slice | The ledger accounts must exist from M-27, even if the wallet screens come later | Keep `HELD` and `AVAILABLE` ledger accounts in Must; wallet screens and withdrawal in Should |
| Vision lists Passport as a differentiator; scores are Could | Story gap if scores are cut | Open decision 9 |
| M-20 (Must) includes WhatsApp, but the provider and policy are unknown | The Must cannot be fully met without a provider | Default in open decision 6 |
| `BR-FEE-03` | "Minimum per order: 1 euro" can be read in more than one way | Open decision 8 |

## Open questions

- Who confirms each open decision above, and by which milestone?
- Do the "Proposed catalog additions" go into the catalog now, or after the first review?
- Should each open decision get an ADR when it is answered, or only the ones that change the architecture?
