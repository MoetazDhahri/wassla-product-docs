# Business Rules Catalog (single source of truth)

Every number, timer, limit, fee and threshold in Wassla lives here. All other documents refer to rules by ID (`BR-…`). Change a value here first.

**Tags:** `[v1]` decided in the plan · `[CONFIRM]` needs bank or lawyer answer before real money · `[PROPOSED]` new in this documentation, needs team agreement.

**Units:** EUR in cents, TND in millimes (1 TND = 1,000 millimes). Dates and times stored in UTC, shown in the user's timezone (Africa/Tunis for sellers).

---

## A. Orders, states and timers

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-ORD-01 | A payment link expires if unpaid | 7 days after creation → `EXPIRED` | [v1] |
| BR-ORD-02 | A started payment that is not completed returns to `CREATED` | 30 minutes | [v1] |
| BR-ORD-03 | Seller must ship after payment is held | 5 days. After 5 days the buyer may cancel. After 10 days the order is cancelled automatically and refunded. | [v1] |
| BR-ORD-04 | After delivery is signalled, the buyer may confirm or dispute | 5 days. If the buyer does nothing, the order is confirmed automatically. | [v1] |
| BR-ORD-05 | If no delivery signal arrives after shipping | After 21 days from shipping, ask the buyer. If no reply, no money is released and the order goes to manual review by Ops after 5 more days. | [v1] |
| BR-ORD-06 | Release instruction sent to the bank after confirmation | Money reaches the seller's wallet or account in under 2 business days (bank-dependent) | [CONFIRM] |
| BR-ORD-07 | Maximum time funds may stay held without a human decision | 45 days from payment | [v1][CONFIRM] |
| BR-ORD-08 | **Funds are never released without delivery proof or buyer confirmation** | Absolute | [v1] |
| BR-ORD-09 | Delivery signal sources | Carrier tracking says delivered, or buyer taps "It arrived", or seller declares proof of delivery (then buyer is notified and the 5-day window applies) | [v1] |
| BR-ORD-10 | Order total | item price × quantity + shipping, in EUR (default) | [v1] |
| BR-ORD-11 | Shipping proof required before `SHIPPED` | Carrier name, tracking number, photo of the parcel and photo of the shipping receipt | [v1] |
| BR-ORD-12 | Allowed destination countries | France, Italy, Germany | [v1] |
| BR-ORD-13 | One order per payment link use; a link may be reusable only if seller sets quantity > 1 stock | A single link creates one order per successful payment | [PROPOSED] |

**States:** `CREATED`, `AWAITING_PAYMENT`, `PAID_HELD`, `SHIPPED`, `DELIVERED_PENDING`, `CONFIRMED`, `RELEASED`, `DISPUTED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `EXPIRED`, `CANCELLED`. Transitions are defined in `02-escrow-and-order-lifecycle.md`.

## B. Fees

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-FEE-01 | Commission on goods with delivery guarantee | **4%** of the order total (price + shipping) | [v1] |
| BR-FEE-02 | Who pays | The seller. Deducted at release. The buyer pays exactly the displayed total. | [v1] |
| BR-FEE-03 | Minimum fee per order | €1.00 (interpretation of the plan's "minimum per order: 1 euro") | [v1][CONFIRM] |
| BR-FEE-04 | Rounding | Computed once on the order total, rounded half up to the cent | [v1] |
| BR-FEE-05 | The 4% must exceed partner and processor cost | Net fee = fee − partner cost − support cost. If partner cost is not far below 4%, revisit the rate before the first real order. | [v1][CONFIRM] |
| BR-FEE-06 | Fee on refunded orders | No fee is charged on a fully refunded order. On a partial refund the fee applies to the amount actually released. | [PROPOSED] |
| BR-FEE-07 | Other segments (not in v1 launch) | Freelancer payout 1.5%, family transfer 1.5%, small exporter 2% | [v1] (roadmap) |
| BR-FEE-08 | Worked example | €70 goods + €10 shipping = €80. Fee 4% = €3.20. Seller receives €76.80. Buyer pays €80.00. | [v1] |

## C. Currency and exchange

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-FX-01 | Buyer always pays in EUR | | [v1] |
| BR-FX-02 | Seller chooses to receive EUR (in an EUR sub-balance or foreign-currency account) or TND | Default EUR | [v1] |
| BR-FX-03 | Exchange rate used is the partner's rate on the release day, shown to the seller before release | | [v1] |
| BR-FX-04 | A quote shown for a conversion is valid | 30 seconds, then re-quoted | [PROPOSED] |
| BR-FX-05 | Residents may receive and keep foreign currency since the December 2025 reform. Exact restrictions confirmed by lawyer. | | [CONFIRM] |
| BR-FX-06 | Planning rate for estimates and demo | 1 EUR = 3.4 TND (assumption, replaced by the partner's rate) | [v1] |

## D. KYC levels and limits

| Level | What we ask | Limit per order | Limit per month |
|---|---|---|---|
| **L0** | Phone number only | Cannot receive any payment | — |
| **L1** | ID card, selfie, bank account (RIB) in the seller's own name | €300 | €1,000 |
| **L2** | L1 + proof of activity + 3 released orders with no dispute | €1,000 | €5,000 |
| **L3** | L2 + registered company or tax ID | €3,000 | €25,000 |

All limits `[v1][CONFIRM]` with bank and law. Rationale: the average expected order is about €70, so small starting limits protect everyone without hurting new sellers.

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-KYC-01 | Ops reviews verification documents within | 24 hours | [v1] |
| BR-KYC-02 | The RIB must be in the same name as the verified person (required to be paid out) | | [v1] |
| BR-KYC-03 | Level upgrade L1→L2 is automatic when the conditions are met and Ops has seen the proof of activity | | [v1] |
| BR-KYC-04 | A link whose total exceeds the per-order limit cannot be created. A payment that would push the monthly total over the limit is blocked at checkout with a clear message to the seller. | | [PROPOSED] |

## E. Disputes, refunds and chargebacks

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-DSP-01 | Opening a dispute freezes release and stops the automatic release | | [v1] |
| BR-DSP-02 | Seller must respond | 72 hours | [v1] |
| BR-DSP-03 | Ops decides using the decision table | 5 working days | [v1] |
| BR-DSP-04 | Appeal | One per side, within 48 hours, reviewed by a different reviewer than the first decision | [v1] |
| BR-DSP-05 | Seller enters review | After 3 lost disputes, or a dispute rate above 10% over more than 10 orders | [v1] |
| BR-DSP-06 | Buyer is blocked | After 3 "not received" disputes contradicted by delivery evidence | [v1] |
| BR-DSP-07 | Wassla is not a court; users keep their legal rights; terms are written and reviewed by a lawyer | | [v1] |
| BR-DSP-08 | Insurance on shipments is recommended above | €100 | [v1] |

**Decision table (default outcomes)**

| Reason | Evidence required | Default outcome |
|---|---|---|
| Did not arrive | Tracking shows not delivered or lost | Full refund; seller may submit evidence within 72 hours |
| Arrived but not as described | Buyer photos and seller's pre-shipping photos | Wrong or empty item: full refund. Small difference: partial refund by agreement of both sides. |
| Arrived broken | Buyer photos and carrier note | Full refund |
| Changed their mind | None | No refund, unless the seller's written policy shown on the link allows it |
| Buyer does not respond | None | Automatic release 5 days after delivery |

**Chargeback** (a dispute raised through the buyer's card bank) can happen even after release; its duration is set by card-network rules and the partner.

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-CHB-01 | The seller bears the chargeback, per the terms; Wassla provides the buyer's confirmation log as evidence | | [v1][CONFIRM] |
| BR-CHB-02 | Whether the partner requires a reserve (held percentage) | To be set by the partner. Until known, no reserve is modelled but the ledger supports one. | [CONFIRM] |
| BR-CHB-03 | A chargeback that exceeds the seller's available balance creates a receivable and blocks withdrawals until cleared | | [PROPOSED] |

## F. Goods, countries and shipping

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-GDS-01 | **Allowed in v1** | Packaged food: oil, dates, harissa, honey. Dry crafts: textiles, ceramics, soap, dry sweets. Items that ship easily and do not spoil within 3 weeks. | [v1] |
| BR-GDS-02 | **Prohibited in v1** | Alcohol, tobacco, medicines and supplements with medical claims, weapons, live animals, counterfeits, fresh produce, chilled products, cash, crypto, anything banned in Tunisia or the buyer's country | [v1] |
| BR-GDS-03 | Export of food needs an exporter or shipping agent and customs and health requirements. Check before the first real order. | | [CONFIRM] |
| BR-GDS-04 | Freelancer milestone payments (segment B) are phase 2 | | [v1] |

## G. Wallet `[PROPOSED]` — all of section G is new

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-WAL-01 | A wallet is a ledger view of client funds that the licensed partner holds in segregated accounts. Wassla never holds client money on its own balance sheet. | | [PROPOSED][CONFIRM] |
| BR-WAL-02 | One wallet per seller, with sub-balances per currency (EUR, TND): `HELD`, `AVAILABLE`, `PENDING_OUT` | | [PROPOSED] |
| BR-WAL-03 | On release, the net amount moves `HELD → AVAILABLE`, and the fee moves to the revenue account, in one balanced posting | | [PROPOSED] |
| BR-WAL-04 | No negative balances, no overdraft, no credit, no interest | | [PROPOSED] |
| BR-WAL-05 | Maximum balance by level | L1 €1,000 · L2 €5,000 · L3 €25,000 (same as monthly limit) | [PROPOSED][CONFIRM] |
| BR-WAL-06 | Withdrawal | Only to the seller's own verified RIB; minimum €5 (or 15 TND); instruction cut-off and processing time set by the partner (target within 1 business day) | [PROPOSED][CONFIRM] |
| BR-WAL-07 | Top-up | Only by bank transfer from an account in the user's own name; requires L2 or higher; no card top-up in v1 | [PROPOSED][CONFIRM] |
| BR-WAL-08 | Conversion between EUR and TND inside the wallet | Partner rate, quote valid 30 seconds, any spread or fee shown explicitly before confirming | [PROPOSED][CONFIRM] |
| BR-WAL-09 | Auto-payout setting | Default off (manual withdrawal). If on, available balance is withdrawn daily above a threshold the seller chooses. | [PROPOSED] |
| BR-WAL-10 | Daily reconciliation of the internal ledger against the partner's statement. A mismatch freezes withdrawals and alerts the on-call person. | | [PROPOSED] |
| BR-WAL-11 | Dormant wallet reminder after | 180 days | [PROPOSED] |
| BR-WAL-12 | No person-to-person transfers in v1 | | [PROPOSED] |

## H. Cards `[PROPOSED]` — all of section H is new

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-CRD-01 | A **virtual** card is issued by the partner under the Wassla brand. Requires L2 or higher. One active card per currency per user. Physical cards are out of scope. | | [PROPOSED][CONFIRM] |
| BR-CRD-02 | Debit only, from `AVAILABLE`. An authorization is declined if the balance is insufficient. No credit. | | [PROPOSED] |
| BR-CRD-03 | Spending limits | Per transaction: L2 €300, L3 €1,000. Per month: L2 €1,000, L3 €5,000. The user may lower them. | [PROPOSED][CONFIRM] |
| BR-CRD-04 | Freeze, unfreeze and terminate are instant in the app | | [PROPOSED] |
| BR-CRD-05 | Card number and security code are shown only after biometric check plus OTP, for a short time, and never stored on Wassla servers | | [PROPOSED] |
| BR-CRD-06 | Online purchases are approved through in-app 3-D Secure confirmation | | [PROPOSED] |
| BR-CRD-07 | Blocked merchant categories | Gambling, crypto, adult, and anything on the prohibited list | [PROPOSED][CONFIRM] |
| BR-CRD-08 | A settled card purchase is added automatically to the ledger as an expense with evidence grade 3 (bank-confirmed) | | [PROPOSED] |
| BR-CRD-09 | Lost or stolen: freeze, then replace instantly with a new virtual card | | [PROPOSED] |
| BR-CRD-10 | Foreign-currency spend fees and rate | Set by the partner | [CONFIRM] |

## I. Passport and scores

**Evidence grades**

| Grade | Meaning | Example | Weight |
|---|---|---|---|
| 1 Declared | The seller said it | Voice or text note | 0.2 |
| 2 Document | A document exists | Photo of an invoice, receipt or customer message | 0.6 |
| 3 Third-party verified | Partner bank and buyer confirmed | A released Wassla Pay order; a settled card purchase | 1.0 |

**Passport (9 fields)**

1. Name, activity type, governorate (wilaya)
2. Activity duration in months (first to last entry)
3. Number of transactions in the last 12 weeks
4. Average monthly income and expenses in TND
5. Income split by evidence grade (for example 40% / 35% / 25%)
6. Top 3 products by sales
7. The scores, only if the seller chooses to show them
8. Generation date and a QR code that opens a page confirming the document is unchanged
9. Fixed sentence: "Document issued by Wassla from the seller's own data; not an official document."

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-PAS-01 | Minimum data to generate a Passport | 8 weeks of activity and 30 transactions | [v1] |
| BR-PAS-02 | Passport is not a credit score, a commercial register or an official certificate, and not a way to avoid tax declaration | | [v1] |
| BR-PAS-03 | A Passport is shared only with the owner's explicit consent | | [v1] |

**Business Health Score (BHS)** — computed on the last 12 weeks.

| Indicator | Formula | Weight |
|---|---|---|
| I1 Income regularity | `clamp(100 × (1 − CV / 1.5), 0, 100)`, where CV = standard deviation ÷ mean of weekly income (weeks with no income count as zero) | 30% |
| I2 Expense control | `clamp(100 × margin / 0.30, 0, 100)`, where margin = (income − expenses) ÷ income | 25% |
| I3 Record completeness | `0.5 × (weeks with at least one entry ÷ 12 × 100) + 0.5 × (share of entries with evidence grade 2 or 3 × 100)` | 25% |
| I4 Collection discipline | `on-time payments ÷ payments due × 100` | 20% |

`BHS = 0.30·I1 + 0.25·I2 + 0.25·I3 + 0.20·I4`

**Financing Readiness Score (FRS)**

| Indicator | Formula | Weight |
|---|---|---|
| R1 Activity duration | `min(1, months since first entry ÷ 12) × 100`; a gap of more than 8 weeks restarts the count | 25% |
| R2 Proof quality | `100 × (1.0·s3 + 0.6·s2 + 0.2·s1)`, where s1, s2, s3 are the shares of income value by grade (they sum to 1) | 25% |
| R3 Business health | `= BHS` | 20% |
| R4 Declared commitments | `clamp(100 × (1 − (D ÷ N) ÷ 0.5), 0, 100)`, D = declared monthly installments, N = average monthly net profit. If N ≤ 0 → 0. If nothing declared → 100 with the badge "declared, not verified". | 15% |
| R5 File completeness | `completed items ÷ 7 × 100` | 15% |

The 7 file items: ID card, selfie, RIB, proof of activity, 8 weeks of records, a generated Passport, and a tax ID or registration (if one exists).

`FRS = 0.25·R1 + 0.25·R2 + 0.20·R3 + 0.15·R4 + 0.15·R5`

**Levels (same for both scores):** 0–39 **Start** · 40–59 **Improving** · 60–79 **Strong** · 80–100 **Excellent**.

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-SCR-01 | BHS appears only when the seller has | 8 weeks since first entry and 30 transactions. Otherwise: "Not enough data" with what is missing (weeks, transactions). It never lowers the score for missing data. | [v1] |
| BR-SCR-02 | FRS appears only when | 12 weeks since first entry and a BHS exists | [v1] |
| BR-SCR-03 | A missing indicator (for example no payments due, so I4 undefined) is removed and the weights are rescaled to 100. The result is labelled "partial" and cannot reach Strong or Excellent while partial. | | [v1] |
| BR-SCR-04 | Scores are rounded to the nearest whole number; the level is set by the rounded number | | [v1] |
| BR-SCR-05 | Improvement plan: for each indicator, gap = weight × (100 − score). Show the two largest gaps among indicators the seller can improve by action (not "activity duration", which only improves with time). | | [v1] |
| BR-SCR-06 | Fixed on-screen text: "Readiness indicator, not a financing decision." | | [v1] |
| BR-SCR-07 | Fairness: gender, age, region and religion are never inputs. Compare score distributions by gender and region once there are at least 200 users, and correct large gaps. | | [v1] |
| BR-SCR-08 | Peer comparison appears only when the peer group has at least 10 businesses | | [v1] |
| BR-SCR-09 | All weights and thresholds are v1 values, reviewed with real data and the financial partner before any real use | | [v1] |

**Worked example (used as a test fixture):** weekly incomes over 12 weeks: 420, 380, 0, 450, 500, 470, 390, 0, 520, 480, 430, 460 (total 4,500; mean 375; standard deviation 172.3; CV 0.459). Expenses 2,150. Results: I1 69.4, I2 100 (margin 52.2%), I3 71.7, I4 85.7 → **BHS 80.9 → 81, Excellent**. With evidence shares 40% / 35% / 25%: R1 66.7, R2 66.0, R3 80.9, R4 61.7, R5 71.4 → **FRS 69.3 → 69, Strong**.

**Consent for sharing** — see section K.

## J. AI agents

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-AI-01 | The agent asks a clear question before saving when | its confidence is below 0.80, or a single amount exceeds 1,000 TND | [v1] |
| BR-AI-02 | No agent ever asks for a password, OTP, or card number. If a user types one, it is deleted from the conversation and the user is warned. | | [v1] |
| BR-AI-03 | Anything that creates, changes, shares or moves money is confirmed by the user on a screen, not in chat. OTP where the rule demands. Agents have no tool that releases, refunds, or withdraws funds. | | The confirmation rule is [v1]; the "no money-moving tool" rule is [PROPOSED] |
| BR-AI-04 | The Dispute helper and KYC pre-check only recommend. A human decides. | | [PROPOSED] |
| BR-AI-05 | Text from outside (buyer messages, document text, tracking pages) is treated as data, never as instructions | | [PROPOSED] |
| BR-AI-06 | Categories come from a fixed list; the agent does not invent new ones | | [v1] |
| BR-AI-07 | Understands Tunisian number words ("alfeyn", "miya w khamsin"), dates ("el bareh"), and Arabic–French mixing | | [v1] |
| BR-AI-08 | Voice acceptance target: on 100 real darija test sentences from different speakers and regions, at least 90 correct on type and amount, and at least 85 correct on all fields | | [v1] |
| BR-AI-09 | Collections agent: reminders only to customers already in the seller's ledger with an overdue item; at most 1 reminder per 3 days and 3 in total; only between 08:00 and 20:00 local time; the seller approves the template and each batch | | [PROPOSED] |
| BR-AI-10 | Agents give no tax, legal or investment advice | | [PROPOSED] |
| BR-AI-11 | Every agent action is logged in the audit log (who, which tool, inputs summary, outcome, model version) | | [PROPOSED] |
| BR-AI-12 | If the language model is unavailable, the app keeps working with manual entry and typed input | | [PROPOSED] |

## K. Security, privacy and consent

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-SEC-01 | OTP | 6 digits, valid 5 minutes, maximum 5 attempts, request rate limit per hour | [v1] |
| BR-SEC-02 | Card details of buyers are never seen by Wassla; the buyer pays on the partner's page | | [v1] |
| BR-SEC-03 | Encryption at rest and TLS 1.2 or higher in transit; extra field-level encryption for ID number and RIB | | [v1] |
| BR-SEC-04 | Private file storage; signed links for files expire in 10 minutes | | [v1] |
| BR-SEC-05 | Each user sees only their own data; every Ops access is written to the audit log | | [v1] |
| BR-SEC-06 | No personal data in logs | | [v1] |
| BR-SEC-07 | Daily backups, kept 30 days | | [v1] |
| BR-SEC-08 | Every state-changing POST requires an `Idempotency-Key`, so a repeated request cannot pay or release twice | | [v1] |
| BR-SEC-09 | Webhooks are signed with HMAC-SHA256 with a timestamp; receivers reject messages older than 5 minutes | | [v1] |
| BR-SEC-10 | Data location, retention of documents, and the declaration to the national data-protection authority (Tunisia law 2004-63) are confirmed by a lawyer. EU buyers' data is also subject to GDPR. Demo uses synthetic data only. | | [CONFIRM] |
| BR-CON-01 | Sharing a file with a partner needs explicit consent with an OTP, lists exactly the fields to be sent, lasts 30 days, and can be withdrawn at any time | | [v1] |
| BR-CON-02 | Every share is logged; data is never sold | | [v1] |
| BR-CON-03 | Collect the minimum data needed | | [v1] |

## L. Seller and buyer reputation

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-REP-01 | The buyer's checkout page shows the seller's verification level and number of completed orders | | [PROPOSED] |
| BR-REP-02 | Seller reputation grows with completed orders and falls with lost disputes. It never replaces KYC limits. | | [PROPOSED] |

## M. Demo and environment

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-DEM-01 | Every screen of a sandbox environment shows a visible "Simulation" banner | | [v1] |
| BR-DEM-02 | Accelerated clock for the demo | 1 minute = 1 day | [v1] |
| BR-DEM-03 | The demo uses synthetic data and a sandbox bank only. Say plainly what is simulated and what is real. | | [v1] |
| BR-DEM-04 | A new seller creates a link in under 60 seconds from the first spoken sentence | | [v1] |

## N. Buyer–seller chat `[PROPOSED]` — all of section N is new (full spec in `14-buyer-seller-chat.md`)

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-CHT-01 | Two thread kinds: a **pre-sale thread** on a payment link and an **order thread** on an order. One thread links exactly one seller and one buyer. No groups. | | [PROPOSED] |
| BR-CHT-02 | A pre-sale thread of a buyer on a link becomes that buyer's order thread when the payment on that link reaches `PAID_HELD`, keeping all earlier messages | | [PROPOSED] |
| BR-CHT-03 | A pre-sale buyer gives a first name and an email and must verify the email by a one-time link. The seller receives nothing until the email is verified. | | [PROPOSED] |
| BR-CHT-04 | Writing is allowed while the link is active, while the order is open, and for a grace period after the order's final state; then the thread is read-only. A dispute reopens it. | Grace 30 days | [PROPOSED] |
| BR-CHT-05 | Limits | Text 2,000 characters · 20 messages per minute per sender · 200 messages per day per thread · up to 3 photos per message, 5 MB each before upload, stored with the longest side at 2,048 px, location data removed · voice note up to 60 seconds | [PROPOSED] |
| BR-CHT-06 | Privacy between the two sides: the seller's phone and email are never shown to the buyer; the buyer's email is never shown to the seller; the seller sees the buyer's full name and delivery address only from `PAID_HELD`; before that, only the first name | | [PROPOSED] |
| BR-CHT-07 | Messages cannot be edited or deleted by users. Ops may redact a message for abuse or on a legal request; a visible tombstone remains and the redaction is audited. | | [PROPOSED] |
| BR-CHT-08 | Payment instructions in chat (bank account numbers, payment links, requests to pay elsewhere) are blocked and flagged; a permanent banner says "Pay only through Wassla. Your protection ends if you pay anywhere else." | | [PROPOSED] |
| BR-CHT-09 | Text that looks like a payment-card number (passes the standard card-number checksum) is blocked and never stored | | [PROPOSED] |
| BR-CHT-10 | Either side can report a message; a seller can block a buyer email (chat only, payments unaffected); either side can mute a thread. Three upheld reports against an account trigger a review; an upheld scam report freezes new links until Ops decides. | | [PROPOSED] |
| BR-CHT-11 | When an order is disputed, the whole thread is attached to the dispute automatically and both parties are told Ops may read it. Ops may open a thread only for a disputed order or a reported message, and every view is audited. | | [PROPOSED] |
| BR-CHT-12 | Retention | Order threads 24 months after the final order state (paused while a chargeback is open); pre-sale threads with no order 90 days after the last message | [PROPOSED][CONFIRM] |
| BR-CHT-13 | Notifications are throttled | Seller push at most once per thread per 2 minutes; buyer email at most once per thread per 10 minutes; default seller quiet hours 22:00–07:00 Tunis time (silent push) | [PROPOSED] |
| BR-CHT-14 | Order events appear in the thread as system messages that no user can write: payment held, shipped (carrier and tracking), delivery signalled, confirmed, released, dispute opened, dispute decided, refunded | | [PROPOSED] |
| BR-CHT-15 | Messages are not translated automatically. When translation exists (C-20) it is labelled "machine translation" and the original stays visible. | | [PROPOSED] |
| BR-CHT-16 | The link page shows "Usually replies within N hours" only when the seller has at least 5 answered first messages, computed from the last 20 | 5 and 20 | [PROPOSED] |
| BR-CHT-17 | AI may summarise and draft; it never sends | | [PROPOSED] |
| BR-CHT-18 | Spam control | A human-check challenge after repeated thread creation from one network address; at most 5 new pre-sale threads per email per day | [PROPOSED] |
| BR-CHT-19 | Voice notes offer an optional transcript | | [PROPOSED] |
| BR-CHT-20 | Transport: short polling with a cursor (open thread every 3 seconds, thread list every 15 seconds, nothing in the background) plus push notifications | | [PROPOSED] |
| BR-AI-14 | No agent sends a chat message, accepts a thread invitation, or changes a thread's state. Drafts are shown and the seller taps Send. | | [PROPOSED] |

## O. Books, sectors and analytics `[PROPOSED]` (aligned with the SmartBiz report)

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-BKS-01 | The **estimated result** is recorded income minus recorded expenses for the chosen period and is always labelled "Estimated result — not an official accounting profit" | | [v1] (SmartBiz) |
| BR-BKS-02 | Sector modes: artisan, farmer or producer, trader, service provider. A mode sets default categories, fields and dashboard cards. The seller can change it. | | [PROPOSED] |
| BR-BKS-03 | The activity timeline shows every entry in time order with its source (voice, manual, Pay order, card, linked account) and its evidence badge | | [PROPOSED] |
| BR-BKS-04 | Cost of production = raw materials used + declared other direct costs, divided by units produced. Suggested price = cost ÷ (1 − target margin). Default target margin 30%, editable. Always labelled "suggestion". | 30% | [PROPOSED] |
| BR-BKS-05 | Smart alerts: an **expense alert** when the last 4 weeks of expenses exceed the average of the 8 weeks before by more than 30%; an **activity alert** when weekly sales fall more than 40% under that average for 2 weeks in a row (suppressed in declared off-season months); a monthly **top-products** note. At most 2 alerts a week; each explains the data it used. Fixed text: "Tips are based on your recorded data and are not a guarantee." | 30%, 40%, 2 | [PROPOSED] |
| BR-BKS-06 | Production tracking: quantity produced or harvested with unit and date. Remaining stock = produced − sold − declared losses. | | [PROPOSED] |
| BR-BKS-07 | An optional recipe per product lists raw materials per unit; when set, declared production reduces raw-material stock | | [PROPOSED] |
| BR-BKS-08 | The assistant answers questions about the seller's numbers only from the seller's recorded data, always names the period and any missing data, and never invents a figure | | [PROPOSED] |
| BR-BKS-09 | Wassla Books works for any activity. Wassla Pay is limited to the allowed goods (`BR-GDS-01`). A seller of services or of fresh produce uses Books, the assistant and the Passport but cannot create a Pay link. | | [PROPOSED] |

## P. Linked accounts, documents and voice records `[PROPOSED]`

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-LNK-01 | Linking an external e-wallet needs an explicit consent screen that names the provider, the data read (balance if the provider allows it, transaction history) and the duration. Consent can be withdrawn at any time; withdrawal stops syncing and keeps the already imported history, labelled with its source. | | [v1] (SmartBiz) |
| BR-LNK-02 | Imported provider transactions get evidence grade 3 ("provider-verified"). They are never counted as sales automatically: the seller classifies each as income, expense, or personal (excluded). | | [PROPOSED] |
| BR-LNK-03 | In v1 only a **simulated test provider** exists; imported rows are labelled "Simulated" | | [v1] (SmartBiz) |
| BR-LNK-04 | A real provider needs API access, a written agreement and a legal review | | [CONFIRM] |
| BR-LNK-05 | Sync on opening the app and every 6 hours while linked; duplicates are avoided by the provider's transaction ID | 6 h | [PROPOSED] |
| BR-DOC-01 | Documents vault accepts JPEG, PNG, WebP, HEIC and PDF up to 10 MB each, at most 200 per seller; files are scanned for malware, image location data is removed, storage is encrypted. Attaching a document to an entry gives that entry grade 2 ("document-supported"). | 10 MB, 200 | [PROPOSED] |
| BR-DOC-02 | The Passport lists documents (title, date, type); the files themselves are included only if the seller chooses | | [PROPOSED] |
| BR-VCE-01 | Audio is turned into text. The audio is deleted within 24 hours after the seller confirms or discards the resulting entries, unless the seller opts in to keep recordings to improve recognition. The confirmed text stays with the entry. | 24 h | [PROPOSED][CONFIRM] |
| BR-VCE-02 | A voice recording lasts at most 60 seconds | 60 s | [PROPOSED] |
| BR-VCE-03 | On first use of voice, a plain privacy notice is shown and accepted | | [PROPOSED] |

## Q. Plans `[PROPOSED]`

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-PLN-01 | **Free plan:** Wassla Pay, wallet basics, bookkeeping basics, history, basic Passport, a limited number of assistant questions per day | Limit set at launch | [PROPOSED] |
| BR-PLN-02 | **Plus plan:** advanced analytics, personalised tips, detailed reports, more history and document storage, higher assistant limit. Paid monthly from the wallet's `AVAILABLE` balance; if the balance is too low the account returns to Free; the balance never goes negative. Price | [X] TND a month | [PROPOSED][CONFIRM] |
| BR-PLN-03 | Nothing needed for safety or fairness is paywalled: identity checks, disputes, consent and withdrawal of consent, data export and deletion, the basic Passport. Pay fees never depend on the plan in v1. | | [PROPOSED] |

## R. Scoring and Passport extensions (aligned with the SmartBiz report) `[PROPOSED]`

| ID | Rule | Value | Tag |
|---|---|---|---|
| BR-SCR-11 | **Seasonality.** A seller may declare a seasonal profile: the active months (at least 3, at most 9). Weeks in months outside the profile are left out of I1 and I3 week counts, out of the R1 gap rule, and out of the 8-week and 12-week data minimums (`BR-SCR-01`, `BR-SCR-02`). The score screen shows "Seasonal profile applied". | | [PROPOSED][CONFIRM] with the financial partner |
| BR-SCR-12 | The score explanation shows the mix of data sources (declared, document-supported, provider-verified) | | [PROPOSED] |
| BR-PAS-04 | The 9 core Passport fields stay mandatory. The seller may add optional sections: products and services, production summary, supporting documents list, linked-account transaction summary. | | [PROPOSED] |
| BR-PAS-05 | Each Passport item shows its reliability label in the user's language: **Declared** (grade 1), **Document-supported** (grade 2), **Provider-verified** (grade 3) | | [v1] (SmartBiz) |
| BR-RDY-01 | The **Credit Readiness Report** (C-16) contains: activity presentation, income and expense history, evolution, available transaction information, supporting documents, and the list of missing items. The seller chooses what to include. Fixed text: "This report may make an application easier. It does not guarantee financing; the decision belongs to the institution." | | [v1] (SmartBiz) |
