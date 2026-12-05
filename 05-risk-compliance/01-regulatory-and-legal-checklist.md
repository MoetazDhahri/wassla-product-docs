# Regulatory and Legal Checklist

Purpose: list every legal, regulatory and bank question that must be answered by a professional before real money or real users, so nobody mistakes our assumptions for answers.
Owner: P2
Related: [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [ADR-005 partner-held funds](../04-decisions/ADR-005-partner-held-funds-wallet-and-cards.md) · [ADR-015 data residency](../04-decisions/ADR-015-data-residency-and-privacy.md) · [ADR-018 chargeback liability](../04-decisions/ADR-018-chargeback-liability.md) · [ADR-020 simulation transparency](../04-decisions/ADR-020-simulation-transparency.md) · [Risk register](02-risk-register.md) · [Decision log](../04-decisions/README.md)

> **This is not legal advice.** Everything in this file is a **question**, not an answer. We do not state what the law, the central bank, the card networks or any partner require. Every item is `[CONFIRM]`. Nothing in the product that touches real money, real identity documents or public marketing goes live until the matching item here is marked Answered, with the answer and the source (lawyer, bank, authority) recorded.

## 1. How to use this file

1. P2 owns the file. Each row has a question, why it matters, who can answer, and what it blocks.
2. **Blocks** uses three levels: **Demo** (cannot show it to a jury as stated), **Pilot** (cannot take real users or real money), **Launch** (cannot go public or scale).
3. **Status values:** `Open` (not yet asked), `Asked` (sent, waiting), `Answered` (answer and source recorded), `Not applicable` (with reason). All rows start as `Open` today (2026-12-05).
4. Answers are recorded in this file with the date, the source and the effect on the catalog or an ADR. A changed number goes into the business rules catalog first.
5. The hackathon demo runs on a sandbox with synthetic data and honest labelling (`ADR-020`), so only a few rows block the demo itself.

## 2. Checklist

| ID | Topic | Questions for the lawyer or bank (not answers) | Why it matters | Who answers | Blocks | Status |
|---|---|---|---|---|---|---|
| LEG-01 | Licensing or agent model for holding funds | (1) Under which legal model can Wassla operate when a licensed partner holds the money: agent, technical provider, or something else? (2) Does any part of what we do (instructing releases, keeping a wallet ledger, charging a fee) need our own licence? (3) What can we say publicly about this structure? | The whole product structure rests on the partner-held model (`ADR-005`); a wrong answer changes the product | Lawyer, then partner bank | Pilot | Open |
| LEG-02 | Central-bank sandbox access | (1) Does the central bank (Banque Centrale de Tunisie) run a sandbox or an innovation programme we can apply to? (2) What are the conditions, timeline and documents? (3) Does participation change the licensing answer in LEG-01? | Could give a legal path for testing with real flows | Lawyer, central bank | Pilot | Open |
| LEG-03 | Partner bank agreement and segregation of client funds | (1) Will the bank hold client money in segregated accounts, one pool per currency or one per seller? (2) What happens to client funds if the bank or Wassla fails? (3) Which sub-balances can the bank report? (4) What does the agreement require from us (reports, controls, audit access)? (5) What does the bank charge, and is it far below 4% (`BR-FEE-05`)? | `BR-WAL-01` and the hold promise (`BR-ORD-08`) depend on it | Partner bank, lawyer | Pilot | Open |
| LEG-04 | E-money rules for the wallet | (1) Is our wallet, as a ledger view of partner-held funds, treated as e-money or as something else? (2) Are the maximum balances by level (`BR-WAL-05`) acceptable? (3) Are there limits on top-up (`BR-WAL-07`), withdrawal (`BR-WAL-06`), dormant accounts (`BR-WAL-11`)? (4) Is the ban on person-to-person transfers (`BR-WAL-12`) enough to avoid extra duties? | S-08 cannot go live without it | Lawyer, partner bank | Pilot | Open |
| LEG-05 | Card issuing and sponsorship | (1) Can the partner issue virtual cards under the Wassla brand, and who is the issuer of record? (2) What are the rules for debit-only, limits (`BR-CRD-03`) and blocked categories (`BR-CRD-07`)? (3) What does the card network require for branding, 3-D Secure (`BR-CRD-06`) and the secure display of card details (`BR-CRD-05`)? (4) Foreign-currency spend fees (`BR-CRD-10`) | C-01 cannot go live without it | Partner bank, card issuer through the partner | Pilot | Open |
| LEG-06 | Foreign-exchange rules and the December 2025 reform | (1) The plan states a reform in December 2025 lets residents receive and keep foreign currency (`BR-FX-05`). What exactly is allowed, with which limits, accounts and declarations? (2) May a seller keep an EUR sub-balance in a wallet and not only a foreign-currency bank account? (3) Are conversions at the partner's rate on release day (`BR-FX-03`) allowed as designed? (4) Are repatriation or declaration duties attached? | Decides the EUR or TND choice for sellers (`BR-FX-02`) and the wallet's currency design | Lawyer, partner bank, central bank | Pilot | Open |
| LEG-07 | Anti-money-laundering and know-your-customer duties | (1) Which duties apply to us and which to the partner? (2) Are KYC levels L0 to L3 and their documents enough (`M-03`)? (3) What monitoring, reporting of suspicious activity and record keeping is required, and for how long? (4) Who is the responsible officer? (5) Are the per-level limits in section D of the catalog acceptable? | Core compliance duty for any money flow | Lawyer, partner bank | Pilot | Open |
| LEG-08 | Sanctions screening | (1) Which lists must be screened, for sellers, buyers and counterparties? (2) At which moments (onboarding, each order, each payout)? (3) Does the partner screen for us? | A missed hit is a serious breach | Partner bank, lawyer | Pilot | Open |
| LEG-09 | Tunisian data-protection law and declaration | (1) What must we declare to the national data-protection authority under law 2004-63 (`BR-SEC-10`), and when? (2) Are there rules on transferring identity and banking data abroad? (3) What retention periods apply to identity documents and transaction records? (4) What rights must users have (access, correction, deletion)? | Blocks real personal data and the hosting region (`ADR-015`) | Lawyer | Pilot | Open |
| LEG-10 | GDPR for EU buyers | (1) Does GDPR apply to buyer data we hold? (2) What is our legal basis and what must the checkout page say? (3) Do we need an EU representative? (4) How do deletion requests work with an immutable ledger (`ADR-006`)? (5) Rules for sending buyer data to an AI or speech provider | EU buyers are the other side of every order | Lawyer | Pilot | Open |
| LEG-11 | EU distance-selling and consumer rights | (1) Which consumer rules apply when a buyer in France, Italy or Germany buys from a Tunisian seller through our link? (2) Do the buyer's withdrawal and return rights apply, and who handles them? (3) What information must the checkout show? (4) How does our dispute process (`BR-DSP-*`) relate to those rights (`BR-DSP-07`)? | Affects the decision table and the "changed their mind" outcome | Lawyer | Pilot | Open |
| LEG-12 | Card-network chargeback rules | (1) Chargeback reasons, time limits and evidence rules that apply through the partner. (2) Is the seller-bears model (`BR-CHB-01`) allowed and enforceable in the terms? (3) Does the partner require a reserve, and how much (`BR-CHB-02`)? (4) Are our confirmation logs acceptable evidence? | Decides seller terms and our bad-debt exposure (`ADR-018`) | Partner bank, lawyer | Pilot | Open |
| LEG-13 | Export, customs and food-health requirements | (1) What is required to export packaged food (oil, dates, harissa, honey) to France, Italy and Germany (`BR-GDS-03`)? (2) Who must be the exporter of record: the seller, or a shipping agent? (3) Labelling, health certificates and customs declarations? (4) Does the shipping carrier handle any of it? (5) Are the "dry crafts" subject to other rules? | A first real order can be stopped at customs, creating disputes | Customs broker or shipping agent, lawyer | Pilot | Open |
| LEG-14 | Taxation of seller income | (1) How is income from selling abroad taxed for an individual or a small business? (2) Do we have any reporting or withholding duty? (3) May our records (books, Passport) be used for tax, and what wording avoids implying tax advice (`BR-AI-10`, `BR-PAS-02`)? | Sellers need to know; we must not mislead | Tax adviser | Launch | Open |
| LEG-15 | E-invoicing (TTN) integration | (1) What are the rules for legal e-invoicing through TTN and which parties must use it? (2) Can our PDF invoice (S-01) coexist without being mistaken for a legal invoice? (3) What is needed to connect later through an approved provider? | Legal e-invoicing is Won't for now; the wording of S-01 must not conflict | Tax adviser, lawyer | Launch | Open |
| LEG-16 | Crypto ban | (1) What exactly is prohibited for the public and for businesses? (2) Does the blocked-merchant list (`BR-CRD-07`) and the prohibited-goods list (`BR-GDS-02`) cover it? (3) Do we need to screen payments for crypto-related activity? | Plan states crypto is banned; we need the precise wording | Lawyer | Pilot | Open |
| LEG-17 | Terms of service and privacy policy | (1) Reviewed terms in Arabic, French and English: roles, fees, release rules, dispute rules (`BR-DSP-07`), chargeback liability, limits, suspension. (2) Privacy policy matching what we really do. (3) Which governing law and court apply? | Without terms, no rule in the catalog is enforceable | Lawyer | Pilot | Open |
| LEG-18 | Marketing claims such as "no similar product exists" | (1) Is the claim true, and can we prove it? (2) Which claims about safety, "licensed", "guaranteed" or "protected" are allowed? (3) Rules on advertising financial services and on using the partner's name | The claim is a research finding from the plan, not a verified fact (vision file); wrong claims create legal exposure | Lawyer, plus our own interviews | Demo (pitch wording) | Open |
| LEG-19 | WhatsApp business policy | (1) May we send transactional messages and receipts on WhatsApp, and under which template and opt-in rules? (2) May a financial service use it, and in which countries? (3) Provider choice and approval time | Notification design depends on it (`ADR-012`) | WhatsApp provider, lawyer | Pilot | Open |
| LEG-20 | Passport and consent sharing | (1) Can a Passport be shared with banks without being mistaken for an official certificate (`BR-PAS-02`)? (2) Is consent by OTP, 30 days and withdrawable (`BR-CON-01`) enough? (3) Are we a data processor or a controller for shared files? | C-06 and S-13 | Lawyer | Pilot | Open |
| LEG-21 | Scores and credit-scoring rules | (1) Could the Financing Readiness Score be regarded as credit scoring or a regulated service? (2) Does the fixed sentence (`BR-SCR-06`) suffice? (3) Fairness duties (`BR-SCR-07`) | `ADR-016` depends on it | Lawyer | Pilot | Open |
| LEG-22 | Use of AI and automated decisions | (1) Any rule on using AI to talk to customers about money? (2) Any rule on automated decisions about customers (dispute and KYC helpers only recommend, `BR-AI-04`)? (3) Notice duties when users speak to an AI | Agents handle sensitive flows (`ADR-010`) | Lawyer | Pilot | Open |
| LEG-23 | Seller status for selling abroad | (1) Can an individual with no registered business sell goods abroad regularly? (2) At which level do we require a tax ID or company registration (`L3`)? (3) Are there activity rules for food producers? | Defines who may be a seller | Lawyer, tax adviser | Pilot | Open |
| LEG-24 | Record retention | (1) How long must we keep ledger postings, KYC files, order events and agent audit logs? (2) How does that interact with deletion requests (LEG-09, LEG-10)? | Drives the retention schedule and storage | Lawyer | Pilot | Open |
| LEG-25 | Trademark and name | (1) Trademark search in Tunisia and the EU. (2) Domain and handle availability. (3) Arabic spelling and connotations (`ADR-001`) | A conflict forces a rename | Lawyer or trademark agent; native speaker | Launch | Open |
| LEG-26 | Insurance and liability of shipments | (1) Is the recommendation to insure higher-value shipments (`BR-DSP-08`) enough? (2) Do we need any disclosure about carriers? (3) Our own liability cover | Disputes about lost parcels are the common case | Lawyer, insurer through partner | Launch | Open |

## 3. Question packs by recipient

**For the lawyer (first meeting):** LEG-01, LEG-04, LEG-06, LEG-09, LEG-10, LEG-11, LEG-17, LEG-18, LEG-21, LEG-22. Ask first about LEG-01 and LEG-06, because they decide what we may build and say.

**For the partner bank (first meeting):** LEG-03, LEG-05, LEG-07, LEG-08, LEG-12, and fee, payout time and settlement-time questions behind `BR-ORD-06`, `BR-FEE-05` and `BR-WAL-06`.

**For a customs broker or shipping agent:** LEG-13.

**For a tax adviser:** LEG-14, LEG-15, LEG-23.

**For the central bank:** LEG-02 (through the lawyer).

## 4. What the demo may and may not claim today

| Allowed in the demo | Not allowed until the matching item is Answered |
|---|---|
| "This is a simulation on a sandbox bank with synthetic data" (`ADR-020`) | "Licensed", "regulated", "your money is insured" (LEG-01, LEG-03) |
| The flow of link, hold, delivery confirmation and release as a design | "The wallet and the card are live" (LEG-04, LEG-05) |
| The fee and exchange examples from the catalog, labelled as plans | "Residents can receive and keep EUR in Wassla" (LEG-06) |
| "Our research did not find a Tunisian service combining these features; we are verifying it" | "No similar product exists" as a fact (LEG-18) |

## 5. Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-LEG-01 | No production environment and no real money until every row marked Pilot is Answered and recorded | Absolute | Makes the checklist a gate, not a reading list |
| BR-LEG-02 | Any public claim about licensing, protection, uniqueness or regulatory status is reviewed against this checklist before publication | Every release of marketing text | Avoids unverified claims (LEG-18) |
| BR-LEG-03 | Every answer from a lawyer or bank is recorded here with date and source before a catalog number is changed | Every change | Keeps `[CONFIRM]` tags traceable |

## Open questions

- Who is the lawyer, and who is the first contact at the partner bank?
- Which law firm or adviser covers financial services, data protection and customs, or do we need several?
- What is the budget and the time we can spend on professional advice before the demo?
- Which rows must be answered before a jury-facing pitch (suggested: LEG-18 only) and which before a pilot?
