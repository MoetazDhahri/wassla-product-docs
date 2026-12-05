# Wassla Passport and Scores

Purpose: define how the Passport is generated, how every entry gets its evidence grade, how the two scores are computed step by step, who can see what, what an explanation and an improvement plan must contain, how consent sharing works, how fairness is monitored, and a worked example that serves as a test fixture.

Owner: P4 (Business & Intelligence)
Features: S-13 (Passport), C-06 (consent sharing), C-07 (Business Health Score), C-08 (Financing Readiness Score), C-12 (Readiness coach, see [09](./09-ai-agents-behavior.md))
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Books, inventory, Academy, Growth](./10-books-inventory-academy-growth.md) · [AI agents](./09-ai-agents-behavior.md) · [Notifications](./11-notifications-catalog.md) · [Cards](./05-cards.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

> The Passport is not a credit score, not a commercial register, not an official certificate, and not a way to avoid tax declaration (`BR-PAS-02`). The scores are readiness indicators, not financing decisions (`BR-SCR-06`). All weights and thresholds are v1 values to review with real data and the financial partner (`BR-SCR-09`). The scores stay separate from any credit decision (ADR-016).

## 1. Evidence grades

### 1.1 Grade by source

| Source of the entry | Grade | Why |
|---|---|---|
| Income from a released Wassla Pay order | 3 | Partner bank and buyer confirmed (`BR-ORD-08`) |
| Expense from a settled card purchase (`BR-CRD-08`) | 3 | Bank-confirmed |
| Wassla fee expense created by the system at release | 3 | System record |
| Refund or chargeback reversal created by the system | Same grade as the entry it reverses | Keeps shares consistent |
| Manual entry with an attached invoice, receipt, or customer message screenshot | 2 | A document exists |
| Manual entry from a voice note or typed note, with no attachment | 1 | The seller said it |
| Manual entry with an attachment that is only a photo of goods or place | 1 | Not proof of a transaction |
| Entry created by an agent from speech or text | 1 until the seller attaches a document | Agents never raise a grade (`BR-AI-03`) |

### 1.2 Rules

| # | Rule |
|---|---|
| 1 | Weights: grade 1 = 0.2, grade 2 = 0.6, grade 3 = 1.0 (catalog section I). |
| 2 | The grade is stored on the entry and recalculated when attachments change. Removing an attachment lowers the grade again. |
| 3 | **Matching:** when a manual income entry matches a released Wassla Pay order (same customer or buyer name when known, amount within 1%, and date within 2 days), the system proposes a merge. On merge the manual entry is voided and the order entry (grade 3) stays. This prevents counting the same sale twice (`BR-PAS-09`). |
| 4 | Attachment check (optional, `BR-PAS-09`): if the document's amount can be read and differs from the entry by more than 10%, the entry stays grade 1 and the seller sees "The amount on the document differs". |
| 5 | Entries marked as transfers between the seller's own accounts, voided entries, and drafts do not count as income or expense. |
| 6 | Shares by grade are computed on income value in TND (sum of income entries of that grade ÷ total income) over the 12-week window. |
| 7 | Income in EUR is converted at the rate stored on the entry (event date). |

## 2. Data windows and definitions

| Term | Definition |
|---|---|
| Week | Monday to Sunday, Africa/Tunis. The 12-week window is the 12 most recent complete weeks (`BR-PAS-04`). |
| Transaction | A confirmed income or expense entry that is not void, not a transfer and not a draft (`BR-PAS-04`). Used for `BR-PAS-01`, `BR-SCR-01` and Passport field 3. |
| Activity duration | Whole months (rounded down) between the first confirmed entry and the last (Passport field 2). For R1, whole months from the first entry to the score date (`BR-SCR-13`). |
| Month for averages | 4 weeks. Averages over 12 weeks divide by 3 (`BR-PAS-05`). |
| Standard deviation (I1) | Population standard deviation (divide by the number of weeks, 12) (`BR-SCR-11`) |
| Currency | Averages and scores use TND. EUR entries use their stored TND value. |

## 3. Passport generation flow

| # | Step | Detail |
|---|---|---|
| 1 | Seller taps "Create my Passport" | |
| 2 | Preconditions (`BR-PAS-01`) | At least 8 weeks of activity and 30 transactions. If not met, the screen shows the progress, for example "5 more weeks and 12 more transactions", and no Passport is created. |
| 3 | Snapshot | The system freezes the data at the current time. Later edits do not change this version. |
| 4 | Compute the 9 fields (section 4) | Using the definitions of section 2 |
| 5 | Choose | Language (ar-TN, fr, en) and whether to show the scores (field 7). The default is hidden. |
| 6 | Preview | Seller sees the exact document and can go back |
| 7 | Confirm | Seller confirms on screen (`BR-AI-03` applies if an agent started it) |
| 8 | Issue | The PDF is rendered, a SHA-256 hash of the file is stored, a version number is assigned, and a verification token is created for the QR code |
| 9 | Notify | NT-P01 the first time the seller becomes eligible and when a Passport is issued |
| 10 | Use | Export to the phone's share sheet, or share through consent (section 7) |
| 11 | Versions | A new Passport supersedes the previous one. Old versions remain verifiable and show "Superseded". The owner may withdraw a version; verification then shows "Withdrawn by the owner". |

## 4. The nine fields

| # | Field | Source and computation | Notes |
|---|---|---|---|
| 1 | Name, activity type, governorate (wilaya) | Profile. Activity type from a fixed list in settings. Governorate from the 24 governorates. | Name as verified by KYC when L1 or above |
| 2 | Activity duration in months | Section 2 | |
| 3 | Number of transactions in the last 12 weeks | Count per section 2 | |
| 4 | Average monthly income and expenses in TND | Totals over the 12 weeks divided by 3 | Shown with two decimals |
| 5 | Income split by evidence grade | Shares by value, shown as whole percents that add to 100 (largest remainder). Shown in the order grade 3, grade 2, grade 1, with a label for each. | Example 40% / 35% / 25% |
| 6 | Top 3 products by sales | Income value by product over the 12 weeks. Entries with no product are ignored. Ties are broken by number of sales, then alphabetically. Fewer than 3 products shows what exists. | |
| 7 | The scores | BHS and FRS with level and date, only if the seller chose to show them. The fixed sentence "Readiness indicator, not a financing decision." is shown next to them (`BR-SCR-06`). A partial score is labelled "partial". | Optional |
| 8 | Generation date and QR code | Date and time in UTC and Africa/Tunis. The QR code opens the verification page. | |
| 9 | Fixed sentence | "Document issued by Wassla from the seller's own data; not an official document." The French and Arabic versions are translated and reviewed by a lawyer. | Always on the first page |

**Verification page** (field 8): shows the document number, the issue date, the status (valid, superseded, withdrawn), and the seller's initials only. It lets a visitor drop the PDF onto the page to compare its hash with the stored one ("unchanged" or "does not match"). It says that the document is older than 90 days when it is (`BR-PAS-07`). It shows no income, scores or other data.

## 5. Score calculation

### 5.1 When scores appear

| Score | Appears when | Otherwise |
|---|---|---|
| BHS | 8 weeks since the first entry and 30 transactions (`BR-SCR-01`) | "Not enough data" with exactly what is missing (weeks, transactions). Missing data never lowers a score. |
| FRS | 12 weeks since the first entry and a BHS exists (`BR-SCR-02`) | Same message |

### 5.2 Procedure for the BHS (Business Health Score)

1. Build the 12-week window (section 2) and the weekly income totals. A week with no income counts as zero.
2. **I1 Income regularity.** Compute the mean of the 12 weekly incomes and the population standard deviation. CV = standard deviation ÷ mean. I1 = 100 × (1 − CV ÷ 1.5), kept between 0 and 100. If the mean is zero, I1 is 0.
3. **I2 Expense control.** Margin = (income − expenses) ÷ income over the window. I2 = 100 × margin ÷ 0.30, kept between 0 and 100. If income is zero, I2 is undefined (see step 6).
4. **I3 Record completeness.** A = weeks with at least one entry ÷ 12 × 100. B = share of entries with grade 2 or 3 × 100. I3 = 0.5 × A + 0.5 × B.
5. **I4 Collection discipline.** Payments due in the window come from the customer ledger ([10](./10-books-inventory-academy-growth.md)). I4 = payments paid on time ÷ payments due × 100. If no payment was due, I4 is undefined (see step 6).
6. **Missing indicators.** An undefined indicator is removed and the remaining weights are rescaled to add up to 100% (`BR-SCR-03`). The result is labelled "partial". While partial, the score cannot reach Strong or Excellent (`BR-SCR-10` caps the displayed number at 59).
7. BHS = 0.30 × I1 + 0.25 × I2 + 0.25 × I3 + 0.20 × I4 (with rescaled weights if partial).
8. Keep full precision through steps 2 to 7. Round only the final score to the nearest whole number; the level comes from the rounded number (`BR-SCR-04`).

### 5.3 Procedure for the FRS (Financing Readiness Score)

1. **R1 Activity duration.** min(1, months since first entry ÷ 12) × 100. A gap of more than 8 weeks between entries restarts the count at the first entry after the gap.
2. **R2 Proof quality.** 100 × (1.0 × s3 + 0.6 × s2 + 0.2 × s1) where s3, s2, s1 are the income-value shares by grade (they add to 1).
3. **R3 Business health.** Equal to the BHS (full precision, before rounding). If the BHS is partial, the FRS is partial too.
4. **R4 Declared commitments.** D = declared monthly installments, N = average monthly net profit (12-week profit ÷ 3). If N is zero or less, R4 = 0. If nothing is declared, R4 = 100 and the badge "declared, not verified" is shown. Otherwise R4 = 100 × (1 − (D ÷ N) ÷ 0.5), kept between 0 and 100.
5. **R5 File completeness.** Completed items ÷ 7 × 100. The 7 items: ID card, selfie, RIB, proof of activity, 8 weeks of records, a generated Passport, a tax ID or registration (if one exists).
6. FRS = 0.25 × R1 + 0.25 × R2 + 0.20 × R3 + 0.15 × R4 + 0.15 × R5. Rounding and levels as for the BHS.

**Levels (both scores):** 0 to 39 Start · 40 to 59 Improving · 60 to 79 Strong · 80 to 100 Excellent.

### 5.4 Recalculation

| When | Behavior |
|---|---|
| Every Monday at 03:00 Africa/Tunis | A scheduled run for every eligible seller (`BR-PAS-08`) |
| When the seller opens the score screen | A fresh run if the last one is more than 1 hour old |
| Each run | Stores the inputs hash, the indicator values, the score, the level, the partial flag and the model version, so any result can be reproduced |
| History | The seller sees the last 12 runs as a trend |

## 6. Visibility rules

| Who | Passport | Scores | Notes |
|---|---|---|---|
| The seller | Yes | Yes | Always |
| A partner bank or lender | Only the selected fields, through a consent share (`BR-PAS-03`, `BR-CON-01`) | Only if the seller selected them | Snapshot, view only |
| Wassla Ops | No, by default | No, by default | Access only while helping the seller on a support request with the seller's visible consent, audited (`BR-SEC-05`) |
| Buyers | Never | Never | The buyer's checkout page shows only the verification level and completed orders (`BR-REP-01`) |
| Other sellers | Never | Never | Peer comparison shows aggregated bands only (`BR-SCR-08`) |
| AI agents | Readiness coach reads the stored score breakdown for the seller in the conversation | Same | Agents never share (`BR-AI-03`) |
| Public | Only the verification page (section 4) | No | |

## 7. Consent-based sharing (`C-06`, `BR-CON-01`)

| # | Step | Detail |
|---|---|---|
| 1 | The seller picks "Share with a bank or lender" | Only institutions registered by Ops are listed (`BR-CON-04`) `[CONFIRM]` list |
| 2 | Choose what to send | A checklist of the 9 fields (field 9 is always included) and the scores. Nothing is selected by default except field 9. |
| 3 | Review | A screen lists exactly the fields that will be sent, with a preview of the document, the recipient's name, the 30-day duration and the sentence "You can withdraw at any time" |
| 4 | Confirm | Biometric confirmation, then an OTP (`BR-CON-01`) |
| 5 | Create the share | A snapshot of the chosen Passport version and fields. Nothing is sent before this step. The recipient gets a link to a view-only page, opened with a one-time code sent to the institution's registered contact. The page shows the recipient's name as a watermark. Downloading is disabled in v1 (`BR-CON-04`). |
| 6 | Log | Every share and every access is logged with who, when, which fields, from where (`BR-CON-02`). Data is never sold. |
| 7 | Reminder | NT-P03 three days before the end |
| 8 | End | After 30 days the link stops working. A new share needs a new consent. NT-P04. |
| 9 | Withdraw | The seller can withdraw at any time. The link stops working within 1 minute. NT-P04. Data already seen by the recipient cannot be erased by Wassla `[CONFIRM]` wording. |
| 10 | Scores | Shared only as numbers with level, the date, the "partial" label if it applies, and the fixed sentence |

## 8. Explanation and improvement plan content requirements

### 8.1 Explanation (every score screen and every PDF that shows a score)

| # | Must contain |
|---|---|
| 1 | The number, the level and the date of the run |
| 2 | The "partial" badge and the reason when a weight was rescaled |
| 3 | A table of indicators: name, value, weight, points contributed |
| 4 | One short sentence per indicator in the seller's language that uses the seller's own figures (for example "Your weekly income moved by 46% around its average.") |
| 5 | The change since the previous run: points up or down and which indicator moved most |
| 6 | The data window (dates, weeks counted, transactions counted) |
| 7 | The fixed sentence "Readiness indicator, not a financing decision." (`BR-SCR-06`) |
| 8 | Which items are missing when a score is not available |
| 9 | Plain language: sentences under 25 words, no jargon, ar-TN, fr and en versions |
| 10 | No comparison with other people unless the peer group has at least 10 businesses (`BR-SCR-08`), and never by gender, age, region or religion |

### 8.2 Improvement plan (`BR-SCR-05`)

1. For each indicator, gap = weight × (100 − indicator score).
2. Remove indicators that cannot be improved by action (R1 activity duration, which improves only with time). It is shown separately as "improves as time passes".
3. Show the two largest remaining gaps.
4. For each of the two: the indicator name, today's value, the maximum points that could be gained (the gap), and up to 3 concrete actions from the library below.

| Indicator | Example actions in the library |
|---|---|
| I1 Income regularity | Share your payment link every week; plan the weeks that were empty; record each sale on the day |
| I2 Expense control | Check the three biggest expense categories; record every expense so the margin is true |
| I3 Record completeness | Record something every week; attach a photo of the invoice or receipt to each entry |
| I4 Collection discipline | Set due dates on credit sales; use payment reminders earlier |
| R2 Proof quality | Sell through Wassla Pay (grade 3); attach documents to manual entries |
| R3 Business health | Follow the BHS plan |
| R4 Declared commitments | The ratio of declared installments to monthly profit is X%. A lower ratio gives a higher score. (A factual statement. No advice on borrowing, `BR-AI-10`.) |
| R5 File completeness | Add the missing file items: <list> |

5. The plan never promises a financing result. It repeats the fixed sentence.

## 9. Fairness monitoring (`BR-SCR-07`)

| Item | Rule |
|---|---|
| Inputs | Gender, age, region and religion are never inputs to any indicator |
| Data for monitoring | Gender is not collected for scoring. If monitoring needs it, it is collected as an optional, separate, consent-based field stored apart from the scoring data and never readable by the scoring code `[CONFIRM]`. Region is the governorate from the profile. |
| Start | When there are at least 200 users (`BR-SCR-07`) |
| Frequency | Monthly report; owner P4; reviewer P2 |
| Metrics | For each group (and groups of at least 30 users only): mean and median score, share at Strong or above, share of "partial" scores, average per-indicator values |
| Large gap `[PROPOSED]` | A mean score gap of 5 points or more, or a gap of 10 percentage points or more in the Strong-or-above share (`BR-SCR-12`) |
| Response | Find which indicator drives the gap, check the data (for example fewer card purchases or less documentation), propose a change, review it with the financial partner (`BR-SCR-09`), document it. No automatic tuning. |
| Publication | Internal; summarized for the partner |

## 10. Worked example and test fixture

All values are TND. Tolerances: indicators within 0.1; final integers exact.

### 10.1 Inputs

| Input | Value |
|---|---|
| Weekly incomes, weeks 1 to 12 | 420, 380, 0, 450, 500, 470, 390, 0, 520, 480, 430, 460 |
| Total income | 4,500 |
| Mean weekly income | 375 |
| Population standard deviation | 172.26 (sum of squared deviations 356,100 ÷ 12 = 29,675; square root 172.26) |
| CV | 0.4594 |
| Expenses in the window | 2,150 |
| Margin | (4,500 − 2,150) ÷ 4,500 = 52.2% |
| Weeks with at least one entry | 10 of 12 (weeks 3 and 8 have no entry at all) |
| Share of entries with grade 2 or 3 | 60% |
| Payments due / on time | 7 / 6 |
| Months since first entry | 8 |
| Income shares by grade (s3 / s2 / s1) | 40% / 35% / 25% |
| Declared monthly installments D | 150 |
| Average monthly net profit N | (4,500 − 2,150) ÷ 3 = 783.33 |
| File items completed | 5 of 7 |

The inputs for I3 (10 weeks, 60%), R1 (8 months), R4 (D = 150) and R5 (5 items) are the values implied by the catalog results (71.7, 66.7, 61.7, 71.4). They are fixed here so tests are repeatable `[PROPOSED]` (`BR-SCR-14`).

### 10.2 Expected results

| Indicator | Calculation | Value |
|---|---|---|
| I1 | 100 × (1 − 0.4594 ÷ 1.5) | **69.4** |
| I2 | 100 × 0.522 ÷ 0.30 = 174, capped | **100** |
| I3 | 0.5 × (10 ÷ 12 × 100 = 83.3) + 0.5 × 60 | **71.7** |
| I4 | 6 ÷ 7 × 100 | **85.7** |
| BHS | 0.30 × 69.375 + 0.25 × 100 + 0.25 × 71.667 + 0.20 × 85.714 = 80.87 | **80.9, rounded 81, Excellent** |
| R1 | min(1, 8 ÷ 12) × 100 | **66.7** |
| R2 | 100 × (1.0 × 0.40 + 0.6 × 0.35 + 0.2 × 0.25) = 40 + 21 + 5 | **66.0** |
| R3 | BHS at full precision | **80.9** |
| R4 | 100 × (1 − (150 ÷ 783.33) ÷ 0.5) = 100 × (1 − 0.383) | **61.7** |
| R5 | 5 ÷ 7 × 100 | **71.4** |
| FRS | 0.25 × 66.667 + 0.25 × 66.0 + 0.20 × 80.87 + 0.15 × 61.70 + 0.15 × 71.43 = 69.31 | **69.3, rounded 69, Strong** |

**Reading the shares:** the catalog example "40% / 35% / 25%" gives 66.0 only when it means s3 = 40%, s2 = 35%, s1 = 25% (grade 3 first). The Passport field 5 therefore lists grade 3 first (`BR-PAS-06`).

### 10.3 Expected improvement plans

| Score | Gaps (weight × (100 − score)) | Plan shows |
|---|---|---|
| BHS | I1 = 9.19, I3 = 7.08, I4 = 2.86, I2 = 0 | I1 Income regularity (up to 9.2 points) and I3 Record completeness (up to 7.1 points) |
| FRS | R1 = 8.33 (excluded: time only), R2 = 8.50, R4 = 5.74, R5 = 4.29, R3 = 3.83 | R2 Proof quality (up to 8.5 points) and R4 Declared commitments (up to 5.7 points) |

### 10.4 Passport for this fixture

| Field | Expected |
|---|---|
| 2 | 8 months (if the first and last entries are 8 months apart) |
| 3 | The number of confirmed entries in the window (fixture sets 54) |
| 4 | Income 1,500.00 TND per month; expenses 716.67 TND per month |
| 5 | 40% grade 3, 35% grade 2, 25% grade 1 |
| 7 | BHS 81 Excellent, FRS 69 Strong, with the fixed sentence |

### 10.5 More fixtures

| # | Case | Expected |
|---|---|---|
| X-1 | I4 undefined (no payment due), same other values | Weights rescaled by 1 ÷ 0.80: BHS = (20.8126 + 25 + 17.9167) ÷ 0.80 = 79.66, rounded 80, labelled partial; displayed as 59 Improving (`BR-SCR-10`) |
| X-2 | 7 weeks of data and 40 transactions | BHS "Not enough data: 1 more week" |
| X-3 | 10 weeks since first entry | FRS "Not enough data: 2 more weeks" even if BHS exists |
| X-4 | Score 39.49 / 39.50 | 39 Start / 40 Improving |
| X-5 | Score 59.49 / 59.50 | 59 Improving / 60 Strong |
| X-6 | Score 79.49 / 79.50 | 79 Strong / 80 Excellent |
| X-7 | All income zero | I1 = 0, I2 undefined (removed), partial |
| X-8 | N is zero or negative | R4 = 0 |
| X-9 | Nothing declared | R4 = 100 with the badge "declared, not verified" |
| X-10 | Gap of 9 weeks without entries | R1 restarts at the first entry after the gap |
| X-11 | Same sale entered manually and paid through Wassla Pay | One entry remains, grade 3 |
| X-12 | Passport requested with 29 transactions | Refused with "1 more transaction" |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-PAS-04 | Week = Monday to Sunday in Africa/Tunis; the window is the 12 most recent complete weeks; a transaction is a confirmed, non-void, non-transfer income or expense entry | Definitions | The catalog does not define them |
| BR-PAS-05 | A month for averages is 4 weeks (12-week totals ÷ 3) | 4 weeks | Reproduces the worked example |
| BR-PAS-06 | Passport field 5 lists shares in the order grade 3, grade 2, grade 1, whole percents adding to 100 | Order | The catalog example order is ambiguous |
| BR-PAS-07 | The verification page shows the document number, issue date, status and the seller's initials only, and flags documents older than 90 days | 90 days | Privacy and freshness |
| BR-PAS-08 | Scores are recomputed weekly (Monday 03:00 Africa/Tunis) and when the seller opens the screen if the last run is over 1 hour old | Weekly; 1 hour | Predictable behavior |
| BR-PAS-09 | A manual income entry matching a released order (amount within 1%, date within 2 days) is merged into the order entry. An attached document with an amount differing by more than 10% leaves the entry at grade 1. | 1%; 2 days; 10% | Avoids double counting |
| BR-SCR-10 | While a score is partial, the displayed number is the lower of the rounded score and 59 | 59 | Implements the cap in `BR-SCR-03` |
| BR-SCR-11 | I1 uses the population standard deviation (divide by 12) | Population | Reproduces the worked example |
| BR-SCR-12 | A fairness gap is large at 5 points mean difference or 10 percentage points in the Strong-or-above share, for groups of at least 30 | 5; 10; 30 | `BR-SCR-07` leaves "large" undefined |
| BR-SCR-13 | R1 counts whole months from the first entry to the score date | Whole months | Reproduces the example (8 months) |
| BR-SCR-14 | The fixture inputs of section 10.1 are the official test data | Fixture | Repeatable tests |
| BR-CON-04 | Consent shares go only to institutions registered by Ops, through a view-only page with the recipient's name as a watermark; downloads are disabled in v1 | Rule `[CONFIRM]` | Controls onward use |

## Open questions

1. **Prepaid sales and I4.** A seller who sells only through Wassla Pay has no payments "due", so I4 is always undefined and the score is always partial and capped at Improving. Should Wassla Pay orders count as due and on time `[PROPOSED]` for I4? This favors Wassla Pay sellers but removes the cap trap.
2. **Share order in the catalog.** Confirm that "40% / 35% / 25%" means grade 3, 2, 1.
3. **Downloads for lenders.** Is view-only acceptable to the financial partner, or is a signed PDF download required?
4. **Gender data.** Will the team collect gender for fairness monitoring, and is that lawful `[CONFIRM]`? Without it only regional monitoring is possible.
5. **Passport freshness.** Is 90 days the right point to flag an older document?
6. **Fixed sentence translations.** Who validates the French and Arabic wording `[CONFIRM]`?
7. **The 8-week gap rule in R1** restarts only the duration. Should a long gap also lower I3 or the Passport's duration field?
