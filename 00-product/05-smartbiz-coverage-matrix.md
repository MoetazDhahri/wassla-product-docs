# SmartBiz Coverage Matrix

Purpose: show, line by line, that every capability of the earlier **SmartBiz** report (*تقرير مشروع SmartBiz بالدارجة*, "From Invisible to Visible: Manage. Understand. Prove. Grow.") exists in Wassla, and what was added to close the gaps.
Owner: P4. Related: `02-moscow-scope.md`, `../01-business-logic/00-business-rules-catalog.md`, `../01-business-logic/08-passport-and-scores.md`.

**Relationship between the two plans:** SmartBiz is the bookkeeping, assistant, identity and readiness side (Manage, Understand, Prove). The Maâk Direct plan is the cross-border payment side. Wassla is both. SmartBiz's "Manage / Understand / Prove" become the three pillars of the Books, Assistant and Passport products, and Wassla Pay adds "Sell".

**Status legend:** **Covered** = already in scope with the same meaning · **Extended** = in scope but widened to match · **Added** = was missing, added in this revision.

## 1. Page 1 — Dashboard and business management

| SmartBiz capability | Wassla feature | Status |
|---|---|---|
| Record income (sale), total income, transaction history, sales evolution | S-02 Books, S-18 Reports | Covered, Extended (trend in S-18) |
| Record expenses, sort by type, track raw-material cost, expense analysis by period | S-02, S-18 | Covered, Extended |
| Overview: total income and expenses, estimated result, number of transactions, evolution | S-18, M-19 | **Added** (estimated result with the disclaimer `BR-BKS-01`) |
| Craftspeople view: products made and sold, raw materials, stock, current orders | S-07, S-17 | Extended (raw materials and sector mode) |
| Farmers view: crop types, quantities produced and sold, production expenses, remaining stock | C-18, S-17 | **Added** (C-18; sector mode in S-17) |
| Activity history: all operations ordered by time, easy review, feeds the Passport | S-02 (timeline), S-13 | Extended |
| Professional profile (business type) | M-02, S-17 | Extended |
| Disclaimer: estimated result is not official accounting profit | `BR-BKS-01` | **Added** |
| Target groups: women working from home, small farmers and producers, other small owners | Personas, S-17 sector modes | **Added** (persona Fatma, sector modes) |

## 2. Page 2 — Smart assistant and financial literacy

| SmartBiz capability | Wassla feature | Status |
|---|---|---|
| Voice logging in Tunisian Arabic, extract operations, ask for confirmation, then record | S-06, S-09, `BR-AI-01` | Covered |
| Example: "sold two dresses for 180 dinars and bought fabric for 65" → +180, −65, difference 115 | S-09, demo script persona Fatma | Covered (added to the demo) |
| Typed input in darija as well as voice | S-09 | Covered |
| Ask the assistant about the seller's own numbers: income this month, biggest expenses, best-selling product, spend on raw materials, sales trend | S-09 (read-only analytics tools), `BR-BKS-08` | **Extended** |
| Financial education adapted to the user's level (turnover vs profit, production cost, pricing, budget, saving, cash flow, purchase planning) | C-09 Academy, S-09 "explain" intent | Extended |
| Smart tips: alert when expenses rise or activity falls, identify top-earning products | S-20 | **Added** |
| Help planning raw-material purchases | C-21 | **Added** |
| Ideas to improve margin | S-20, S-19 | **Added** |
| Cost of production and price setting | S-19 | **Added** |
| Tips are based on available data, not a guarantee | `BR-BKS-05` | **Added** |
| Production operation logged by voice (not only sale or expense) | S-09 intents, C-18 | **Added** (new intent) |

## 3. Page 3 — Digital wallet and financial identity

| SmartBiz capability | Wassla feature | Status |
|---|---|---|
| Link a compatible e-wallet, see balance if the provider allows, see transaction history, tell money in from money out, import transactions | S-21 (simulated test wallet), C-15 (real providers) | **Added** |
| Explicit consent before linking; revocable | `BR-LNK-01`, C-06 consents | **Added** |
| Real linking depends on provider APIs and agreements; hackathon uses a test wallet with fake transactions | `BR-LNK-03`, `BR-LNK-04` | **Added** |
| Estimated Financial Score from income regularity, activity continuity, transaction history, expense control, money movement and data reliability; explained; example 78/100 | C-07, C-08 (two scores), `BR-SCR-*` | Covered (SmartBiz's single score is split in two, see §6) |
| Score accounts for seasonal activity so irregular farm income is not penalised | `BR-SCR-11` | **Added** |
| Score is not an official bank score | `BR-SCR-06` | Covered |
| Digital Business Passport: profile, activity type, products and services, income and expense history, evolution, production data, supporting documents, linked transactions, reliability level per item | S-13, `BR-PAS-04`, `BR-PAS-05` | Extended |
| Reliability levels: User-declared, Document-supported, Provider-verified | Evidence grades 1, 2, 3 (`BR-PAS-05` maps names) | Covered |
| Credit Readiness Report: activity presentation, history, evolution, transaction info, supporting documents, missing items; the user decides what to share; does not guarantee a loan | C-16, C-06 | **Added** (C-16; sharing was C-06) |
| Supporting documents attached to the file | S-22 | **Added** |

## 4. System, entities, security

| SmartBiz item | Wassla equivalent | Status |
|---|---|---|
| Entities: Users, BusinessProfiles | `users`, `sellers` | Covered |
| Transactions, TransactionCategories | Books entries and the fixed category list | Covered |
| Products, Inventory | S-07 products, raw materials, inventory | Extended |
| VoiceRecords | `voice_records` (new table, `BR-VCE-*`) | **Added** |
| WalletConnections, WalletTransactions | `linked_accounts`, `linked_transactions` (new tables) | **Added** |
| FinancialScores | `score_runs` | Covered |
| BusinessPassports | `passports` | Covered |
| SupportingDocuments | `documents` (new table) | **Added** |
| CreditReadinessReports | `readiness_reports` (new table) | **Added** |
| Secure login, encrypted communications | M-01, M-21 | Covered |
| Protection of stored sensitive data, access monitoring | M-21, audit log | Covered |
| Permissions management and operation history | Consents centre, audit log | Covered |
| Explicit consent before linking any wallet | `BR-LNK-01` | **Added** |
| Selective sharing of the Passport and withdrawal of permissions | `BR-CON-01`, C-06 | Covered |
| Separation of declared versus verified information | Evidence grades | Covered |
| Compliance with data-protection and financial-services law | `05-risk-compliance/` | Covered, all `[CONFIRM]` |

## 5. Business model, MVP, demo, impact

| SmartBiz item | Wassla equivalent | Status |
|---|---|---|
| Freemium: basic operations and history free; Premium for advanced analytics, tailored tips, detailed reports, advanced management, more history and storage | C-17 Plans, `BR-PLN-01` to `BR-PLN-03`. Wassla Pay itself earns by commission. | **Added** |
| Long-term partnerships: financial institutions, support structures, associations and cooperatives, craft and agriculture bodies, payment providers | C-06 sharing with partners; roadmap in `04-roadmap-and-phases.md` | Covered (roadmap) |
| MVP dashboard: professional profile, add sale and expense by hand, history, income and expenses, simple statistics | M-02, S-02, S-17, S-18 | Covered |
| MVP assistant: voice or typed entry in darija, understand a simple sentence, extract operations, confirm, auto-record, a few prepared questions and analyses | S-06, S-09 | Covered |
| MVP wallet and identity: test wallet, fake transactions, estimated score, Passport display, readiness report generation | S-21, C-07, C-08, S-13, C-16 | **Added** (see open decision on promotion) |
| Demo with a seamstress who sells dresses at home | Persona Fatma in `../07-demo-and-pitch/01-demo-script.md` | **Added** |
| Demo data clearly labelled as not real | `BR-DEM-01`, `BR-DEM-03` | Covered |
| Expected economic, social and digital impact | `../07-demo-and-pitch/03-pitch-outline.md` | Covered |
| Limits: darija must be tested across dialects; wallet linking depends on APIs; the score needs a transparent method; Passport is not official; declared information is not automatically verified | `BR-AI-08`, `BR-LNK-04`, `BR-SCR-09`, `BR-PAS-02`, grade 1 | Covered |

## 6. Where the two plans use different shapes

| Topic | SmartBiz | Maâk Direct | Wassla decision |
|---|---|---|---|
| Score | One "Financial Score" | Two scores: Business Health and Financing Readiness | **Two scores.** SmartBiz's single score is the Financing Readiness Score; the Business Health Score is the management-quality view. Both are explained and never a credit decision (`ADR-016`). |
| Evidence names | Declared, Document-supported, Provider-verified | Grades 1, 2, 3 | Same thing. The app shows the SmartBiz names; the grades 1/2/3 are the internal values. |
| What "provider-verified" means | An external wallet or provider confirms | The partner bank and buyer confirmed a released Pay order | Both are grade 3. Sources: a released Pay order, a settled card purchase, an imported provider transaction. |
| Who it serves | Any small activity (artisans, farmers, traders, services) | Sellers of eligible goods to buyers abroad | **Books works for any activity.** Wassla Pay is limited to the allowed goods list (`BR-GDS-01`). A seller of services or fresh produce can use Books, the assistant and the Passport but cannot create a Pay link. |
| Technology | React Native or Flutter; Node.js or Python; PostgreSQL | React Native and Expo; Node.js; PostgreSQL | Same direction; choices in `../08-engineering-spec/01-tech-stack-bill-of-materials.md` |
| Seasonality | Explicit requirement | Not addressed | `BR-SCR-11` adds it |

## 7. Brand pillars (from SmartBiz, extended)

SmartBiz's line "Manage. Understand. Prove. Grow." becomes Wassla's product spine, with payments added in front:

| Pillar | Product | Promise |
|---|---|---|
| **Sell** | Wassla Pay, Wassla Wallet, Wassla Card | Sell abroad and get paid, safely |
| **Manage** | Wassla Books | Know where your money goes |
| **Understand** | Wassla Assistant | Ask in darija, get answers from your own numbers |
| **Prove** | Wassla Passport and Readiness | Turn daily work into a record others can trust |
| **Grow** | Academy, Growth, Plus | Learn, plan, and move toward financing |

Secondary line kept from SmartBiz: **"Your work deserves an identity."** (Arabic: خدمتك تستاهل هوية.) Primary tagline stays *Sell abroad. Get paid, safely.*

## 8. Open decision created by this comparison

The SmartBiz hackathon MVP leaned on the score, the Passport and the readiness report, while this scope keeps the scores and the report as Could. **Recommendation:** if the hackathon theme is financial inclusion rather than payments, promote C-07, C-08 and C-16 to Should. If the theme is payments and fintech infrastructure, leave them. The user decides; see `../04-decisions/README.md`.

## Open questions

- Hackathon theme (payments versus financial inclusion), which decides whether C-07, C-08 and C-16 are promoted.
- Which real e-wallet providers are worth approaching first for C-15, and whether any has a public API.
- Seasonality: is the proposed active-months rule (`BR-SCR-11`) acceptable to the financial partner?
