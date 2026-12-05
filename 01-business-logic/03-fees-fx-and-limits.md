# Fees, FX and Limits

Purpose: define exactly how the fee is calculated and rounded, how exchange rates are quoted and shown, and where each limit check runs, with worked examples that double as test cases.

Owner: P4 (Business & Intelligence)
Features: M-14, M-15, M-04 (where checks run), S-08 (wallet caps)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Cards](./05-cards.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Link and checkout](./12-payment-link-and-checkout-rules.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

## 1. Fee calculation

### 1.1 Rule summary

| Item | Rule |
|---|---|
| Rate | 4% of the order total, where the total is price × quantity + shipping (`BR-FEE-01`, `BR-ORD-10`) |
| Payer | The seller. Deducted at release. The buyer pays exactly the displayed total (`BR-FEE-02`) |
| Minimum | €1.00 per order (`BR-FEE-03`) |
| Rounding | Computed once, rounded half up to the cent (`BR-FEE-04`) |
| Fully refunded order | Fee is zero (`BR-FEE-06`) |
| Partially refunded order | Fee applies to the amount actually released (`BR-FEE-06`) |
| Function | One pure function in `packages/domain` (`computeFee`), used by the link preview, the order screen, the release posting and the receipts. No other code calculates a fee. |

### 1.2 Step by step (integer arithmetic only)

1. Take the amount the fee applies to, in cents. This is the order total at release, or the released part after a partial refund.
2. If the amount is zero (fully refunded order), the fee is zero. Stop.
3. Multiply the amount by 4.
4. Divide by 100 and round half up to a whole number of cents. This is the percentage fee.
5. If the percentage fee is below 100 cents, use 100 cents (`BR-FEE-03`).
6. If the result is larger than the amount itself, use the amount (`BR-FEE-10`).
7. Seller net = amount minus fee. Both numbers are whole cents. No floating point is used anywhere.

### 1.3 Rounding facts that tests must cover

- At 4% the fractional part of the percentage fee is always a multiple of 0.04 of a cent. A tie of exactly 0.50 can never happen with whole cents, so "half up" never changes a result today. The rule stays in place for the day the rate changes.
- The minimum fee applies to every total below €25.00. At exactly €25.00 the percentage fee equals the minimum.
- The fee is non-decreasing as the total grows. A larger order never pays a smaller fee.
- Net plus fee always equals the amount, to the cent.

### 1.4 Worked examples (fixtures)

All amounts in cents in the second column, shown in euros in the others.

| # | Case | Amount (cents) | 4% before rounding | Percentage fee | Fee used | Seller net | Note |
|---|---|---|---|---|---|---|---|
| 1 | Standard (`BR-FEE-08`): €70 goods + €10 shipping | 8000 | 320.00 | 320 | **€3.20** | **€76.80** | Buyer pays €80.00 |
| 2 | Minimum fee: €12.50 | 1250 | 50.00 | 50 | **€1.00** | €11.50 | Effective rate 8% |
| 3 | Exactly at the break point: €25.00 | 2500 | 100.00 | 100 | **€1.00** | €24.00 | Percentage equals the minimum |
| 4 | Just below the break point: €24.99 | 2499 | 99.96 | 100 | **€1.00** | €23.99 | Rounds up to the minimum anyway |
| 5 | Rounds down: €46.37 | 4637 | 185.48 | 185 | **€1.85** | €44.52 | |
| 6 | Rounds up: €46.38 | 4638 | 185.52 | 186 | **€1.86** | €44.52 | Net is the same as example 5 |
| 7 | Quantity 3 × €23.33 = €69.99, plus €8.50 shipping | 7849 | 313.96 | 314 | **€3.14** | €75.35 | Total, not unit price, is rounded |
| 8 | Partial refund before release: €80 order, €20 refunded | released 6000 | 240.00 | 240 | **€2.40** | €57.60 | Buyer gets €20.00. Check: 57.60 + 2.40 + 20.00 = 80.00 |
| 9 | Partial refund leaving a small remainder: €80 order, €70 refunded | released 1000 | 40.00 | 40 | **€1.00** | €9.00 | Minimum applies to the released part |
| 10 | Remainder smaller than the minimum: €80 order, €79.50 refunded | released 50 | 2.00 | 2 | **€0.50** | €0.00 | Fee capped at the released amount (`BR-FEE-10`) |
| 11 | Fully refunded order | 0 released | 0 | 0 | **€0.00** | €0.00 | Buyer gets €80.00 (`BR-FEE-06`) |
| 12 | Refund after release: €80 order released with fee €3.20, then €20 refunded | retained 6000 | 240.00 | 240 | Fee becomes **€2.40**; €0.80 returned | Seller loses €19.20 net | Buyer gets €20.00. See `BR-FEE-11` |
| 13 | Highest order at L3: €3,000.00 | 300000 | 12000.00 | 12000 | **€120.00** | €2,880.00 | |
| 14 | Smallest allowed order: €10.00 | 1000 | 40.00 | 40 | **€1.00** | €9.00 | Effective rate 10% (`BR-FEE-09`) |
| 15 | Rounds up near €100: €99.99 | 9999 | 399.96 | 400 | **€4.00** | €95.99 | |
| 16 | Rounds down near €100: €100.01 | 10001 | 400.04 | 400 | **€4.00** | €96.01 | |

### 1.5 Fee in the seller's currency view

If the seller receives TND (`BR-FX-02`), the fee is still fixed in EUR at release (example 1: €3.20). Only the net is converted. See example F2 below.

### 1.6 Where the fee is shown

| Place | Shown to | Content |
|---|---|---|
| Link creation preview | Seller | "You receive about €76.80 after the 4% fee" (and the minimum-fee wording when it applies) |
| Order screen and release receipt | Seller | Gross, fee, net, and for TND the rate and TND net |
| Checkout, receipt, emails | Buyer | **Total only. The fee never appears and is not returned by any buyer-facing API** (`BR-FEE-02`). A test must check this. |
| Ledger, Passport, bookkeeping | Seller | Fee as an expense category "Wassla fees" ([10](./10-books-inventory-academy-growth.md)) |

### 1.7 Cost reporting (not shown to users)

`BR-FEE-05` requires that the net fee after partner and support cost is positive. A monthly internal report shows for each order: fee, partner cost (when known), net fee. It exists only to decide whether the 4% still works `[CONFIRM]` with the partner's real price list. Whether the fee includes tax is a legal question `[CONFIRM]`.

## 2. FX quoting and display

### 2.1 Principles

1. The buyer always pays EUR (`BR-FX-01`). The buyer never sees TND.
2. The seller chooses EUR or TND for receiving (`BR-FX-02`, default EUR). The choice is a seller setting, not a per-link option.
3. The rate that counts is the partner's rate at execution. Anything shown earlier is an estimate and says so (`BR-FX-03`).
4. Planning rate for demos and estimates in the sandbox: 1 EUR = 3.4 TND (`BR-FX-06`).
5. Wassla adds no margin of its own in v1 (`BR-FX-09`). Any partner spread is inside the rate. Any explicit fee is shown before the user confirms (`BR-WAL-08`).

### 2.2 Number formats

| Item | Format |
|---|---|
| Rate storage | Integer with six decimal places (rate × 1,000,000). 3.4 is stored as 3,400,000 (`BR-FX-07`) |
| EUR to TND | cents × rate (as integer, six decimals) ÷ 100,000, rounded half up to a millime. Example: 7,680 cents at 3.4 gives 261,120 millimes |
| TND to EUR | millimes × 100,000 ÷ rate (as integer, six decimals), rounded half up to a cent. Example: 261,120 millimes at 3.4 gives 7,680 cents |
| Direction | Every quote states its direction. Partner buy and sell rates may differ. |
| Display of rate | 3 decimals (3.400) |
| Display of TND | 3 decimals (261.120 TND). Display of EUR: 2 decimals. |
| When the partner executes | The amount returned by the partner is the one posted. A difference of more than 1 millime from our computation raises an alert. |

### 2.3 Quote life cycle (interactive conversion, `BR-FX-04`, `BR-WAL-08`)

| Step | Behavior |
|---|---|
| 1 | The user enters an amount and direction. The server requests a quote from the partner. |
| 2 | The screen shows: amount sent, rate, amount received, any fee, and a 30-second countdown. The expiry time comes from the server; the phone clock is not trusted. |
| 3 | The user confirms (biometric or PIN). The request carries the quote ID and an idempotency key. |
| 4 | If the quote is still valid, the partner executes and the conversion posting runs (P-08). |
| 5 | If the quote expired, nothing is executed. The screen shows "The rate changed" with the new quote and the difference, and the user must confirm again. |
| 6 | A quote can be used once. Reusing it returns the first result. |

### 2.4 Conversion at release (seller chose TND)

1. The release posting (P-02) credits EUR `AVAILABLE` first. In the same transaction a partner conversion is requested at the rate of that moment.
2. No 30-second confirmation is asked, because the seller chose TND in settings and the estimate was visible (`BR-FX-08`).
3. If the partner cannot convert (outage, rate refused), the release is **not** blocked. The money stays in EUR `AVAILABLE`. The conversion is retried hourly for 24 hours. After that the seller is told and may convert manually.
4. If the new rate differs by more than 5% from the last accepted rate within 24 hours, the conversion is held and Ops is alerted (`BR-FX-10`).

### 2.5 Where FX is shown

| Screen or document | What is shown | Label |
|---|---|---|
| Link creation | Net in TND at the latest known rate | "Estimate" with "≈" |
| Order detail from `PAID_HELD` | Net in TND, only if the seller chose TND | "Estimate, final rate is set at release" |
| `DELIVERED_PENDING` (release expected) | Net in TND with the rate of the day and the time it was fetched | "Estimate" |
| Release notification and receipt | Final rate, EUR net, TND net in millimes | "Final" |
| Wallet conversion screen | Quote with 30-second countdown | "Quote" |
| History, bookkeeping, Passport | TND amount at the stored rate of the event date | "At rate of <date>" |
| Buyer pages | Never | n/a |

### 2.6 Stale or missing rates

| Situation | Behavior |
|---|---|
| Last known rate older than 15 minutes | Show it with its age ("updated 09:40"). It may not be used to confirm a conversion. |
| Rate unavailable, sandbox or demo | Use the planning rate and say so (`BR-FX-06`) |
| Rate unavailable, other environments | Hide TND estimates if the last rate is older than 24 hours. Releases and EUR flows continue. |

### 2.7 FX worked examples

| # | Case | Computation | Result |
|---|---|---|---|
| F1 | Standard release in EUR | Seller chose EUR; net 7,680 cents | Seller `AVAILABLE` EUR €76.80. No FX. |
| F2 | Release, seller chose TND, rate 3.400 | 7,680 cents × 3.4 = 261,120 millimes | `AVAILABLE` TND 261.120. Fee €3.20 is unchanged. |
| F3 | Rate moves to 3.412 at release | 7,680 cents × 34.12 millimes per cent = 262,041.6 millimes, rounded half up | 262,042 millimes = 262.042 TND |
| F4 | Wallet conversion €50 at 3.400 | 5,000 cents → 170,000 millimes | 170.000 TND |
| F5 | Quote expired after 31 seconds | Confirm arrives late | Rejected, new quote shown, no money moved |
| F6 | TND to EUR for a post-release refund: need €20.00, rate 3.400 | 2,000 cents needs 68,000 millimes | The app offers to convert 68.000 TND (plus any partner spread) to EUR |

## 3. Limits: where checks run

### 3.1 Check points

Limit values come from the catalog (section D, `BR-KYC-04`, `BR-WAL-05`, `BR-WAL-06`, `BR-WAL-07`, `BR-CRD-03`). The check service belongs to P2 (`checkLimits`); P4's link and fee code and P1's checkout, wallet and card code call it.

| ID | Where | When | What is checked | On failure |
|---|---|---|---|---|
| CP-1 | Link creation (`M-05`) | Seller saves the link | Seller level is L1 or higher. Total (price × quantity + shipping) is within the per-order limit of the seller's level (`BR-KYC-04`). | Link cannot be created. Message: "Above your limit of €300 per order. Verify more to raise it." |
| CP-2 | Checkout start (T-02) | Buyer submits checkout | Per-order limit again (the seller's level may have changed). Monthly volume plus this order is within the monthly limit (`BR-KYC-04`). Projected wallet balance within the cap (`BR-LIM-03`). | Checkout blocked. The buyer sees a neutral message and no limit figures. The seller gets NT-LM02. |
| CP-3 | Payment capture (T-04) | Partner reports capture | No limit check. The limit was reserved at CP-2, so a capture is never rejected for a limit reason (`BR-LIM-02`). | n/a |
| CP-4 | Release (T-23) | Partner accepts release | No limit check. Release is never blocked by a balance cap (`BR-LIM-03`). | n/a |
| CP-5 | Withdrawal request (`M-16`, `S-08`) | Seller confirms | Amount at least the minimum (`BR-WAL-06`); amount within `AVAILABLE`; destination is the seller's own verified RIB (`BR-KYC-02`); no freeze or receivable (`BR-CHB-03`, `BR-WAL-10`); RIB cool-down not active | Request refused with the exact reason |
| CP-6 | Top-up (`BR-WAL-07`) | Seller asks for transfer details; also when the partner reports an incoming transfer | Level L2 or higher; source account in the seller's own name; balance after top-up within the cap | At request: the app shows the maximum allowed. Unsolicited transfers over the cap go to suspense and are returned to the sender (`BR-LIM-05`). |
| CP-7 | Conversion | Seller confirms a quote | Enough `AVAILABLE` in the source currency | Refused |
| CP-8 | Card authorization (`BR-CRD-03`) | Partner asks for a decision | Card active; per-transaction limit; monthly card spend limit; `AVAILABLE` covers the amount (`BR-CRD-02`) | Decline with a reason code |
| CP-9 | Level change | KYC upgrade or downgrade | Existing orders keep the limits in force when their checkout started. New links and checkouts use the new level. | n/a |

### 3.2 How the monthly volume is counted (`BR-LIM-01`)

1. The month is the calendar month in Africa/Tunis.
2. An order counts, for its full total in EUR, from the moment its checkout starts (T-02) while it is in `AWAITING_PAYMENT`, `PAID_HELD`, `SHIPPED`, `DELIVERED_PENDING`, `DISPUTED`, `CONFIRMED` or `RELEASED`.
3. A cancelled, expired or fully refunded order stops counting. A partially refunded order counts for the amount retained.
4. The attempt reverts to `CREATED` (T-03): its reservation ends.
5. Card spend and withdrawals have their own counters and do not use this one.
6. The balance cap compares the sum of `HELD`, `AVAILABLE` and `PENDING_OUT` in EUR terms (TND converted at the partner rate) with the cap of the level (`BR-WAL-05`).

### 3.3 Limit table reminder (from the catalog)

| Level | Per order | Per month (receive) | Wallet cap | Card per transaction | Card per month |
|---|---|---|---|---|---|
| L0 | Cannot receive | n/a | n/a | n/a | n/a |
| L1 | €300 | €1,000 | €1,000 | No card (`BR-CRD-01`) | n/a |
| L2 | €1,000 | €5,000 | €5,000 | €300 | €1,000 |
| L3 | €3,000 | €25,000 | €25,000 | €1,000 | €5,000 |

### 3.4 Example table

| # | Seller level | Situation | Check | Result |
|---|---|---|---|---|
| L-1 | L1 | Creates a link for €350 total | CP-1 | Blocked at creation, over €300 |
| L-2 | L1 | Creates a link for exactly €300.00 | CP-1 | Allowed (the limit is inclusive) |
| L-3 | L1 | Monthly volume so far €800; buyer starts checkout for €250 | CP-2 | Total €1,050 is over €1,000. Blocked at checkout; seller gets NT-LM02 |
| L-4 | L1 | Monthly volume so far €750; two buyers start checkout for €250 at the same second | CP-2 | The first reserves €250 (total €1,000, allowed); the second is blocked. No capture is ever rejected. |
| L-5 | L1 | `AVAILABLE` €900, `HELD` €50; buyer starts checkout for €100 | CP-2 | Projected €1,050 is over the €1,000 cap. Checkout blocked until the seller withdraws. |
| L-6 | L1 | `AVAILABLE` €990; a €100 order held earlier is released | CP-4 | Release proceeds. `AVAILABLE` becomes above the cap. New checkouts are blocked until the seller withdraws. |
| L-7 | L2 | Withdraws €4.00 | CP-5 | Refused: below the minimum of €5 |
| L-8 | L2 | Withdraws 14.500 TND | CP-5 | Refused: below the minimum of 15 TND |
| L-9 | L2 | Card payment of €350 | CP-8 | Declined: over €300 per transaction |
| L-10 | L2 | Card spent €900 this month; authorization of €150 | CP-8 | Declined: over €1,000 per month |
| L-11 | L1 | Requests a top-up | CP-6 | Refused: needs L2 or higher |
| L-12 | L2 | Balance €500; wants to top up €4,800 | CP-6 | Refused. The app shows the maximum: €4,500 |
| L-13 | L1 seller upgraded to L2 after a link for €280 was created | Buyer starts checkout | CP-2 | Allowed (within both) |
| L-14 | L2 seller downgraded to L1 while an €800 order is in `SHIPPED` | Order continues | CP-9 | Order completes normally. New links are limited to €300. |

## 4. Computation tests (for `packages/domain`)

| Test | Expectation |
|---|---|
| All 16 fee examples above | Exact results |
| Property: net + fee = amount | True for every whole-cent amount from 1 to 3,000,000 |
| Property: fee never decreases as amount grows | True |
| Property: fee never exceeds the amount | True |
| Property: no tie at 4% | The remainder of (4 × amount in cents) divided by 100 is never exactly 50 |
| FX examples F1 to F6 | Exact results |
| Round trip | Converting EUR to TND to EUR differs from the start by at most 1 cent at any rate between 2.5 and 4.5 |
| No floating point | Static check that money functions use integer types only |
| Buyer API | Snapshot test: no fee field in any buyer-facing response |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-FEE-09 | Minimum order total for a payment link | €10.00 | Without it a €1 order would pay a €1 fee |
| BR-FEE-10 | The fee never exceeds the amount it applies to | Cap at the released amount | Example 10 |
| BR-FEE-11 | After a post-release refund the fee is recomputed on the amount the seller keeps (with the minimum) and the difference is returned to the seller. A full refund returns the whole fee. | Recompute | Consistent with `BR-FEE-06` |
| BR-FEE-12 | A lost chargeback returns the fee on the charged-back amount to the seller, like a refund. Any partner chargeback fee passes through to the seller `[CONFIRM]`. | Rule | Consistent with `BR-FEE-06` and `BR-CHB-01` |
| BR-FX-07 | Rates are stored as integers with six decimals; conversions round half up once, to the millime or the cent | Rule | No floating point (non-negotiable 2) |
| BR-FX-08 | When the seller chose TND, the conversion at release uses the partner's rate at that moment without a new confirmation | Rule | Release is automatic; `BR-FX-03` says "shown before" and this is how |
| BR-FX-09 | Wassla adds no FX margin in v1 | 0% | Keeps `BR-WAL-08` simple and honest |
| BR-FX-10 | A conversion at a rate more than 5% away from the last accepted rate within 24 hours is held for Ops | 5% | Protects against a bad rate |
| BR-FX-11 | Indicative TND amounts are labelled "Estimate"; a rate older than 15 minutes cannot confirm a conversion | 15 minutes | Honest display |
| BR-LIM-01 | The monthly volume is the calendar month in Africa/Tunis, counted per section 3.2 | Rule | `BR-KYC-04` leaves the month undefined |
| BR-LIM-02 | The monthly limit is reserved when checkout starts, so a capture is never rejected for a limit | Rule | Avoids charging a buyer for an order that cannot proceed |
| BR-LIM-03 | The balance cap is checked at checkout start on the projected balance (`HELD` + `AVAILABLE` + `PENDING_OUT`, EUR terms). A release is never blocked by the cap. | Rule | Releasing is the seller's money; blocking would trap funds |
| BR-LIM-04 | Buyer-facing limit messages are neutral and show no limit figures | Rule | Privacy of the seller |
| BR-LIM-05 | An incoming top-up transfer that would exceed the cap, or has no matching own-name source, goes to suspense and is returned to the sender | Rule | Cannot refuse an incoming transfer at the door |
| BR-LIM-06 | Card limits are in EUR. For a TND card the authorization amount is converted at the partner rate before comparison. | Rule | `BR-CRD-03` is in EUR |

## Open questions

1. **Monthly window.** Calendar month (this file) or rolling 30 days? Calendar month is simpler to explain; rolling is harder to game.
2. **Tax on the fee.** Is the 4% inclusive or exclusive of any tax `[CONFIRM]` with the accountant or lawyer?
3. **Minimum order total.** Is €10 right for the target products (average about €70)?
4. **Spread transparency.** Does the partner allow showing its spread as a separate line? If yes, show it (`BR-WAL-08`); if no, show only the all-in rate.
5. **Buyer message on a blocked checkout.** Is a neutral message acceptable, or should the buyer be told to contact the seller?
6. **Fee on a lost chargeback.** Returning the fee (`BR-FEE-12`) costs Wassla revenue. Confirm this is wanted.
