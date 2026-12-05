# Books, Inventory, Academy and Growth

**Purpose:** define how Wassla Books records sales and expenses, how evidence is graded, how inventory, customers and suppliers are tracked, how reports, alerts, Academy lessons and peer Growth are produced, and the fixed category and merchant-category mapping that other modules rely on.
**Owner:** P4 (Business & Intelligence)
**Features:** S-02 (bookkeeping), S-07 (stock and customers), S-15 (offline queue), C-09 (Academy), C-10 (Growth)
**Related:** [Rules catalog](./00-business-rules-catalog.md) · [Domain glossary](./01-domain-glossary.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Cards](./05-cards.md) · [Passport and scores](./08-passport-and-scores.md) · [AI agents](./09-ai-agents-behavior.md) · [Notifications](./11-notifications-catalog.md) · [Payments API and events](../02-architecture/05-api-and-events.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Screen catalog](../03-design/04-screen-catalog.md)

---

> **Status:** the category list, evidence grades and merchant mapping are `[PROPOSED]` as a frozen list; amounts and thresholds not in the catalog are marked `[PROPOSED]`. Books is a record-keeping aid, not official accounting and not tax advice.

## 1. What Books is and is not

| It is | It is not |
|---|---|
| A simple record of sales and expenses in the seller's own language | A general ledger, tax return or audited accounting system |
| A place where order and card events create entries automatically | A bank account or a source of truth for balances |
| A memory aid with evidence photos and grades | Proof that a transaction happened |
| A basis for reports, scores and the Passport | A financing decision or a credit score |
| Available offline for manual entries (ADR-013) | A real-time mirror of the partner bank |

Every report carries the sentence "From your own records. Estimated, not official accounts." The seller can export; Wassla does not file taxes for them.

## 2. Sector modes

The seller picks an activity at profile creation (SC-04). The mode changes default categories, default fields and the coaching cards, not the ledger.

| Mode | Examples | Default income category | Extra fields | First coaching card |
|---|---|---|---|---|
| **Food and agriculture** | Olive oil, dates, honey, produce | Product sales | Harvest or batch, weight or volume | "Record your harvest cost so your margin is real" |
| **Crafts and textiles** | Pottery, rugs, leather, embroidery | Product sales | Materials, hours (optional) | "Separate material cost from your time" |
| **Trade and resale** | Clothes, cosmetics, electronics resale | Product sales | Purchase cost, supplier | "Track stock before it ties up your cash" |
| **Services** | Design, repair, tutoring, freelance work | Service income | Client, project, delivery type | "Invoice with a date and a due date" |
| **Other** | Anything not above | Product sales | none | "Start with your last three sales" |

The mode is a hint, not a lock: the seller may use any category from the fixed list. Changing the mode does not rewrite past entries.

## 3. Fixed category list (frozen for v1)

The list is short on purpose. AI and the seller may only choose from it (`BR-AI-06`). New categories need a product decision and a migration, not a free-text field.

### 3.1 Income

| Code | Category (en) | When to use |
|---|---|---|
| `INC-PROD` | Product sales | Sale of a physical product |
| `INC-SERV` | Service income | Sale of work or time |
| `INC-SHIP` | Shipping charged | Shipping the buyer paid, when recorded separately |
| `INC-OTHER` | Other income | Grants, refunds received, anything else |

### 3.2 Expense

| Code | Category (en) | When to use |
|---|---|---|
| `EXP-RAW` | Raw materials | Inputs consumed in production |
| `EXP-STOCK` | Stock purchases | Goods bought for resale |
| `EXP-PACK` | Packaging | Boxes, bottles, labels |
| `EXP-SHIP` | Shipping cost | Carrier and postage paid by the seller |
| `EXP-TRANS` | Transport and fuel | Moving goods or the seller |
| `EXP-RENT` | Rent | Workshop, storage, shop |
| `EXP-UTIL` | Utilities | Water, electricity, gas |
| `EXP-PHONE` | Phone and internet | SIM, data, landline |
| `EXP-TOOLS` | Tools and equipment | Durable tools, machines, repairs |
| `EXP-LABOR` | Salaries and helpers | Employees, day labour, family help paid |
| `EXP-MKT` | Marketing | Ads, printing, samples, events |
| `EXP-FEE-W` | Wassla fees | The 4% fee shown on an order |
| `EXP-FEE-B` | Bank and partner fees | Bank charges, FX spread, card fees |
| `EXP-TAX` | Taxes and charges | Any tax or local charge the seller records |
| `EXP-OFF` | Office supplies | Paper, stationery, small consumables |
| `EXP-SOFT` | Software and hosting | Website, hosting, subscriptions |
| `EXP-MEAL` | Meals and hospitality | Business meals, tea for guests |
| `EXP-REP` | Repairs and maintenance | Fixing equipment or premises |
| `EXP-OTHER` | Other expense | Anything not above |

Rules: no free-text category in v1; the seller may suggest a new one through help, which Ops reviews; a suggestion never becomes a live category automatically.

## 4. Entries

| Field | Rule |
|---|---|
| Type | Sale or expense |
| Amount | Positive integer minor units, in EUR or TND; never negative; refunds are reversing entries |
| Currency | EUR or TND; an entry does not mix currencies; conversion is recorded as its own entry |
| Date | The economic date, not the creation date; cannot be in the future |
| Category | From the fixed list |
| Product or service | Free text, optional |
| Counterparty | Customer or supplier, optional |
| Note | Free text, short |
| Evidence | 0 to 3 attached photos or a document |
| Evidence grade | 1 Declared, 2 Document, 3 Third-party verified (computed, not chosen) |
| Source | Manual, voice, order, card, linked account |
| Status | Draft, waiting to send, saved, voided |
| Link | To an order, card transaction or reversing entry where relevant |

Evidence grades:

| Grade | Meaning | How it is reached |
|---|---|---|
| 1 Declared | The seller said so | Manual or voice entry without a document |
| 2 Document | A document is attached | Photo of a receipt, invoice or bank slip |
| 3 Third-party verified | Wassla or the partner saw the event | Released order, settled card spend, linked bank account (simulated) |

Rules:

1. Entries are editable until they are used in a report period that has been locked; locked periods need an adjustment entry.
2. Deleting a manual entry is a soft void with a reason; order and card entries cannot be deleted.
3. A duplicate candidate is shown, never merged silently; the seller chooses.
4. An entry created offline keeps a client-generated ID and is idempotent on sync (`BR-SEC-08`).
5. Amount is read back before saving; the assistant never computes the fee itself.

## 5. From money events to entries

| Event | Entry | Grade | Source |
|---|---|---|---|
| Order released (`CONFIRMED`) | Income `INC-PROD` for the order amount; fee `EXP-FEE-W` for the fee | 3 | order |
| Refund to buyer | Reversing income entry linked to the original; fee reversal | 3 | order |
| Card spend settled | Expense from the merchant group mapping (section 7) | 3 | card |
| Card refund | Reversing expense entry linked to the original | 3 | card |
| Withdrawal | No income or expense; it moves the seller's own money; a note in the wallet history only | n/a | wallet |
| Top-up | Not income; a transfer from the seller's own bank | n/a | wallet |
| Conversion | A fee/spread entry `EXP-FEE-B` if a spread is charged; principal is not income | 3 | wallet |
| Manual sale | `INC-PROD` or `INC-SERV` | 1 or 2 | manual or voice |

The rule that matters: an order release creates exactly one income entry and one fee entry, in the same transaction as the ledger posting that releases the money. A retry does not duplicate them.

## 6. Customers and suppliers

| Object | Fields | Behaviour |
|---|---|---|
| Customer | Name, phone (optional), note, balance | Balance = unpaid sales minus payments |
| Sale on credit | Amount, due date, customer | Creates a receivable and an income entry at grade 1 or 2 |
| Payment received | Amount, date, method, customer | Reduces the receivable; does not create new income |
| Overdue item | Due date passed, balance above zero | Appears in collections eligibility (`BR-AI-09`) |
| Supplier | Name, phone, note, balance | Balance = purchases minus payments |
| Purchase on credit | Amount, due date, supplier | Creates a payable and an expense entry |
| Payment made | Amount, date, method | Reduces the payable |

Aging buckets: current, 1–30 days, 31–60 days, over 60 days. The customer detail screen shows the oldest overdue item first. No interest is calculated and no late fee is added automatically.

## 7. Merchant category mapping (frozen for v1)

The partner sends a merchant category group with each authorization (`BR-CRD-18`). The mapping below decides the Bookkeeping category. It is a fixed table, versioned; an unknown group becomes "Other expense" and is counted in a weekly Ops report so the table can be extended deliberately.

| Merchant category group | Bookkeeping category | Note |
|---|---|---|
| Grocery and supermarkets | `EXP-RAW` for food producers; `EXP-STOCK` for trade mode | Mode-dependent; default `EXP-STOCK` |
| Restaurants, cafes, meals | `EXP-MEAL` | |
| Fuel and service stations | `EXP-TRANS` | |
| Transport, delivery, courier | `EXP-SHIP` if a shipment; otherwise `EXP-TRANS` | Seller picks when both fit |
| Telecom and internet | `EXP-PHONE` | |
| Utilities (water, electricity, gas) | `EXP-UTIL` | |
| Rent and real estate | `EXP-RENT` | |
| Office and stationery | `EXP-OFF` | |
| Software, hosting, cloud | `EXP-SOFT` | |
| Advertising and marketing | `EXP-MKT` | |
| Electronics and equipment | `EXP-TOOLS` | |
| Hardware and building materials | `EXP-TOOLS` or `EXP-REP` | Seller picks |
| Professional services | `EXP-OTHER` unless a specific category fits | |
| Travel and accommodation | `EXP-TRANS` | |
| Entertainment | `EXP-MEAL` if a business meal; otherwise `EXP-OTHER` | |
| Healthcare | `EXP-OTHER` | |
| Education and training | `EXP-OTHER` | |
| Clothing and apparel | `EXP-STOCK` for resale; otherwise `EXP-OTHER` | |
| Charitable and social | `EXP-OTHER` | |
| **Gambling and betting** | **Blocked — decline** | `BR-CRD-07`; no authorization, no entry |
| **Crypto and digital assets** | **Blocked — decline** | `BR-CRD-07` |
| **Adult content and services** | **Blocked — decline** | `BR-CRD-07` |
| **Cash advance and money transfer** | **Blocked — decline** | `BR-CRD-07` |
| Unknown or unmapped | `EXP-OTHER` | Weekly Ops report |

The mapping is the only place card spend becomes a Books category. The AI may suggest a category inside the fixed list, but the mapping table wins for card entries and the mapping table is never edited by the model.

## 8. Inventory and production

| Object | Fields | Behaviour |
|---|---|---|
| Product | Name, unit (piece, kg, litre, box), price, photo, stock | Low-stock flag at a seller-chosen threshold |
| Stock movement | In, out, adjustment, loss, production | Every movement is signed and has a reason |
| Sale | Quantity out | Created by a released order or a manual sale |
| Production | Inputs consumed, output quantity | For food and crafts; records input cost |
| Loss | Quantity, reason (spoilage, breakage, sample) | Does not create income; may create an expense note |
| Linked link | Link using the product | Stock reaching zero pauses or blocks the link (`BR-ORD-13`) |

Rules: stock never goes negative in the UI; a negative count is shown as "Check your stock" and needs an adjustment. Inventory valuation is simple: last recorded purchase cost × quantity, labelled "estimated". No FIFO or weighted average in v1.

## 9. Costing and price suggestion

The suggestion is a guide, never an automatic price change.

1. Unit cost = (materials + packaging + shipping paid + allocated labour) / units produced.
2. Suggested minimum price = unit cost / (1 − target margin), with target margin default 30% `[PROPOSED]`.
3. The screen shows cost, suggested price, current price, and the difference in plain words.
4. If the seller's current price is below cost, the screen says so without shaming.
5. The suggestion never includes the Wassla fee silently; the fee is shown separately because the seller pays it.

## 10. Reports and dashboard

| Report | Content | Period |
|---|---|---|
| Period summary | Income, expenses, net, number of entries, split by grade | Week, month, custom |
| Top products | Units and revenue, with missing-cost warning | Month |
| Activity timeline | Chronological entries with source icons | Month |
| Customer balances | Receivable by customer, aging | As of today |
| Supplier balances | Payable by supplier, aging | As of today |
| Stock | Low stock, zero stock, value estimate | As of today |
| Monthly statement | One printable page: summary, top products, balances, disclaimer | Month |
| Export | CSV of entries and balances; PDF of the statement | Custom |

Rules: every report is filterable by currency; mixed currencies are never summed without an explicit conversion line; the export includes the evidence grade and the source; the disclaimer is on every printed page.

## 11. Smart alerts

| Alert | Trigger | Channel | Limit |
|---|---|---|---|
| Low stock | Stock at or below threshold | In-app, push optional | Once per product per week |
| Customer overdue | Oldest item passes 7, 14, 30 days | In-app, push optional | One per customer per week |
| Loss-making product | Current price below unit cost | In-app | Once per product per month |
| Missing receipts | 5 or more grade-1 expenses in a month | In-app | Once per month |
| Fee awareness | Fee above 5% of monthly income | In-app | Once per month |
| Quiet week | No entries for 7 days | In-app | Once |

Maximum two alerts per week across all types, except a money-safety alert. Alerts are informational, never a demand. Alerts are suppressible except the fee awareness and money-safety ones.

## 12. Documents vault

- Types: receipts, invoices, bank slips, customs papers, contracts, ID copies.
- Limits: 10 MB per file, 20 files per entry, common image and PDF types only.
- Files are scanned for malware where the storage provider supports it; an infected file is quarantined and the seller is told to upload again.
- Image metadata (EXIF location) is stripped on upload.
- Identity documents belong to KYC, not Books; Books refuses them with a pointer to verification.
- Retention follows the privacy schedule; deleting an entry does not delete a document still used by another entry.

## 13. Linked bank accounts (simulated)

- Available only at grade 3 and only for accounts the seller owns.
- Consent is explicit, revocable, and names the fields imported.
- Imported transactions are classified by the same fixed list; the seller confirms before saving.
- Duplicate detection uses date, amount, direction and reference; a suspected duplicate is shown, not merged.
- In the sandbox the connection is simulated and labelled; no real bank credentials are ever requested.

## 14. Voice records

- Maximum 60 seconds per recording.
- Audio is deleted within 24 hours unless the seller saves it; the transcript is kept with the entry.
- The privacy notice is one tap from the microphone.
- The transcript is always shown and editable before saving.
- A failed transcription offers the typed form; it does not retry in a loop.

## 15. Academy

Academy teaches the indicators, not business theory. Lessons are short (3 to 5 minutes), in the seller's language, with one action at the end.

| Lesson | Trigger | Outcome |
|---|---|---|
| Record every sale | Fewer entries than released orders | Explains why the score can be partial |
| Separate business and personal money | Mixed entries detected | Explains the wallet and the record |
| Price above your cost | Loss-making or missing-cost product | Uses the price suggestion |
| Get paid on time | Overdue customers above 30 days | Sets a due date and a reminder |
| Keep proof | Many grade-1 expenses | Explains evidence grades |
| Ship with proof | Disputes without tracking | Explains the four shipping items |
| Ask for a review | Orders released but no repeat | Explains the link share |
| Read your Passport | Passport eligible | Explains the nine fields |

Rules: no tax, legal or investment advice; no promise that a lesson raises a score; completion is tracked but never shared without consent; lessons suggested by the readiness coach come from this list.

## 16. Growth (peer groups)

- A peer group needs at least 10 sellers with the same mode and a comparable order count; below that, no comparison is shown.
- Comparisons are percentiles or simple ranges, never a public ranking.
- Names and identities are never shown; the seller sees "sellers like you" only.
- The seller can opt out; opt-out hides comparisons without affecting scores.
- Seasonal context is shown when available ("this month is usually slower for this activity").
- No shaming language; a below-median seller sees one next step, not a verdict.

## 17. Plans and paywall boundaries

| Capability | Free | Plus `[PROPOSED]` |
|---|---|---|
| Manual entries, orders, card entries | Yes | Yes |
| Reports and export | Yes | Yes |
| Customers and suppliers | Up to 20 | Unlimited |
| Inventory products | Up to 20 | Unlimited |
| Academy | Yes | Yes |
| Peer Growth | Yes | Yes |
| Extra evidence storage | 200 MB | 5 GB |
| Advanced reports | No | Yes |

Never paywalled: the seller's own data export, the fee and balance information, dispute access, security notifications, and the Passport when eligible. Downgrading never deletes data; it limits new entries above the cap until the seller upgrades or removes old ones.

## 18. Acceptance checks

| # | Check |
|---|---|
| 1 | A released order creates one income entry and one fee entry, both grade 3, with no duplicate on retry |
| 2 | A settled card spend maps to the table category, not a model guess |
| 3 | An offline entry syncs once and shows "Waiting to send" until then |
| 4 | A category outside the fixed list cannot be saved |
| 5 | A blocked merchant category produces a decline and no Books entry |
| 6 | A report never sums EUR and TND without a conversion line |
| 7 | A peer comparison is hidden below 10 peers |
| 8 | Deleting a manual entry voids it and keeps it in the audit history |
| 9 | The price suggestion labels cost and estimated margin, and never changes the price by itself |
| 10 | A document with EXIF location is stripped on upload |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-BKS-10 | The category list in section 3 is frozen for v1; additions need a migration | Table | Makes `BR-AI-06` testable |
| BR-BKS-11 | Card spend maps to a Books category only through the table in section 7 | Table | One source of truth; no model guess |
| BR-BKS-12 | Inventory valuation is last cost × quantity, labelled estimated | Rule | Simple and honest for v1 |
| BR-BKS-13 | An order release creates one income and one fee entry, idempotent by order ID | Rule | Prevents duplicate bookkeeping |
| BR-BKS-14 | Peer comparisons require at least 10 comparable sellers | 10 | Protects anonymity |
| BR-BKS-15 | Alerts are capped at two per week except money-safety alerts | 2 per week | Prevents notification fatigue |
| BR-BKS-16 | The seller's own data export is never paywalled | Rule | Data portability and trust |

## Open questions

1. Is the 30% default target margin right for Tunisian producers, or should it start from the seller's own history after three sales?
2. Should the food mode track harvest batches as a first-class object, or is a note plus an input cost enough for v1?
3. Does the seller pay for extra evidence storage, or is storage included and capped silently?
4. Who reviews category suggestions from sellers, and how often does the fixed list change?
5. Is the linked bank account integration in v1 a real simulated feed or only a manual "import statement" upload?
6. Should the monthly statement be shareable with a bank or accountant as a PDF, and does that change the disclaimer or the consent?
7. Are merchant category groups stable across the partner's sandbox and production, or do they need a per-partner mapping table?
