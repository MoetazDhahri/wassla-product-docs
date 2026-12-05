# Wallet and Ledger Rules

Purpose: define the chart of ledger accounts, the exact balanced postings for every business event, the invariants, the daily reconciliation, and the freeze and mismatch rules, so the ledger can be built and tested without guessing.

Owner: P1 (Money)
Features: M-27, M-16, M-17, S-08, S-16 (ledger side), C-01 (card postings)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Cards](./05-cards.md) · [Disputes, refunds and chargebacks](./06-disputes-refunds-and-chargebacks.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

## 1. Principles

1. The ledger is double-entry, append-only and integer-valued (non-negotiables 2 and 3). Balances are derived from postings and never edited.
2. A **posting** is one business event with two or more lines. Within one posting, debits equal credits **in each currency separately**.
3. The wallet (`BR-WAL-01`) is a **view** over ledger accounts. The cash behind it sits in segregated accounts at the licensed partner. Wassla's own money sits in a separate own account.
4. The ledger exists from `M-27`, before the wallet screens (`S-08`) are built. In the Must-only build, `AVAILABLE` exists as an account and `M-16` pays out from it.
5. A mistake is fixed by a reversing posting and a new correct posting. Nothing is updated or deleted.
6. The "Escrow pool" named in the glossary is not a posted account. It is the report that sums all sellers' `HELD` accounts.

## 2. Sign convention

Assets and expenses increase with a debit. Liabilities and revenue increase with a credit. Every table below lists the **Debit** and **Credit** lines of a posting.

## 3. Chart of accounts

Each account exists per currency (EUR, TND). "Per seller" means one account for each seller.

| Code | Name | Type | Scope | Meaning |
|---|---|---|---|---|
| LA-101 | Client funds at partner | Asset | Platform | Mirror of the partner's segregated client account. Reconciled daily. |
| LA-111 | Wassla own cash | Asset | Platform | Wassla's own account at the partner. Receives swept fees. Pays partner cost. |
| LA-121 | Chargeback receivable | Asset | Per seller | What a seller owes Wassla after a lost chargeback that exceeded the seller's balance (`BR-CHB-03`). |
| LA-201 | Seller HELD | Liability | Per seller | Escrowed money for open orders (`BR-WAL-02`). Carries the order ID on every line. |
| LA-202 | Seller AVAILABLE | Liability | Per seller | Free to withdraw, convert or spend (`BR-WAL-02`). |
| LA-203 | Seller PENDING_OUT | Liability | Per seller | Withdrawals sent and not yet confirmed (`BR-WAL-02`). |
| LA-204 | Seller RESERVE | Liability | Per seller | Set aside against chargebacks (`BR-CHB-02`). Not withdrawable. |
| LA-205 | Seller CHARGEBACK HOLD | Liability | Per seller | Frozen for an open chargeback. |
| LA-206 | Seller CARD HOLD | Liability | Per seller | Authorized card spend not yet settled. |
| LA-211 | Buyer refunds payable | Liability | Platform | Refunds decided and not yet paid out by the partner. |
| LA-221 | Suspense | Liability | Platform | Unmatched or unsolicited incoming money, kept until resolved. |
| LA-231 | Partner payable | Liability | Platform | Partner and processor cost billed to Wassla. |
| LA-301 | Fee revenue | Revenue | Platform | Fees on orders (`BR-WAL-03`). |
| LA-302 | Card fee revenue | Revenue | Platform | Card fees charged to users, if any `[CONFIRM]` (`BR-CRD-10`). |
| LA-401 | Partner cost | Expense | Platform | Partner and processor cost (`BR-FEE-05`). |
| LA-402 | Write-off | Expense | Platform | Uncollectible chargeback receivables that Wassla absorbs `[CONFIRM]`. |

**Wallet sub-balances (what the app shows)**

| Wallet line | Computed from |
|---|---|
| Held | LA-201 for the seller |
| Available | LA-202 for the seller |
| Pending out | LA-203 for the seller |
| Set aside | LA-204 plus LA-205 (shown as "Reserved") |
| On card | LA-206 |

## 4. Posting rules (apply to every posting)

| # | Rule |
|---|---|
| 1 | Amounts are positive integers in minor units. The side (debit or credit) carries the direction. |
| 2 | Each posting stores: posting ID, type (`P-xx`), originating order or event ID, idempotency key, created time in UTC, sandbox time, and the user or system that triggered it. |
| 3 | The idempotency key is unique per business event and posting type. Posting twice for the same event is impossible (`BR-SEC-08`). |
| 4 | The posting is written in the same transaction as the state change or event that caused it (INV-04 in [02](./02-escrow-and-order-lifecycle.md)). |
| 5 | No posting may leave `LA-201`, `LA-202` or `LA-203` negative (`BR-WAL-04`). The posting is rejected instead. |
| 6 | A release posting (`P-02`) requires a reference to the order's `CONFIRMED` event (`BR-ORD-08`, INV-02). |
| 7 | Cash-moving postings (those touching `LA-101` or `LA-111`) are created from a partner confirmation (webhook or statement line) and carry the partner reference. |
| 8 | Fee amounts in a posting come from `computeFee` only ([03](./03-fees-fx-and-limits.md)). |

## 5. Postings for every business event

Order amounts use the €80 example (`BR-FEE-08`): fee €3.20, seller net €76.80. All amounts in euros for readability; stored as cents.

| Posting | Business event | Debit lines | Credit lines | Trigger and notes |
|---|---|---|---|---|
| **P-01** | Payment captured | LA-101 80.00 | LA-201 80.00 (order ref) | Transition T-04 or T-05 |
| **P-02** | Release with fee | LA-201 80.00 | LA-202 76.80; LA-301 3.20 | T-23. `BR-WAL-03`: one balanced posting. If a reserve applies: LA-204 gets its share and LA-202 gets the rest. If a receivable exists: see P-09d. |
| **P-03** | Fee sweep (daily) | LA-111 (sum of unswept fees) | LA-101 (same amount) | Moves Wassla's earned fees from the client account to Wassla's own account |
| **P-04a** | Full refund decided, before release | LA-201 80.00 | LA-211 80.00 | T-10 to T-13, T-26 (decision), T-27, T-29. No fee (`BR-FEE-06`). |
| **P-04b** | Refund paid by partner | LA-211 80.00 | LA-101 80.00 | Partner refund confirmation |
| **P-05** | Partial refund and release of the rest (refund €20) | LA-201 80.00 | LA-211 20.00; LA-202 57.60; LA-301 2.40 | T-28. Fee on released €60 only (`BR-FEE-06`). P-04b follows for the €20. |
| **P-06a** | Withdrawal requested | LA-202 amount | LA-203 amount | Seller confirms; checks CP-5 passed |
| **P-06b** | Withdrawal paid | LA-203 amount | LA-101 amount | Partner confirms the transfer |
| **P-06c** | Withdrawal failed or returned | LA-203 amount | LA-202 amount | Partner reports failure or return |
| **P-07a** | Top-up received (identified, `BR-WAL-07`) | LA-101 amount | LA-202 amount | Matched to the seller's own-name account |
| **P-07b** | Incoming transfer, not matched | LA-101 amount | LA-221 amount | Unknown sender or over the cap (`BR-LIM-05`) |
| **P-07c** | Suspense resolved | LA-221 amount | LA-202 amount (credit user) or LA-101 amount (return to sender) | Ops decision, two approvers |
| **P-08** | EUR to TND conversion (`BR-WAL-08`), €50 at 3.400 | EUR leg: LA-202 (EUR) 50.00. TND leg: LA-101 (TND) 170.000 | EUR leg: LA-101 (EUR) 50.00. TND leg: LA-202 (TND) 170.000 | Two currency legs, each balanced. The TND amount is the one the partner returns. |
| **P-09a** | Chargeback opened: freeze | LA-202 (min of balance and amount) | LA-205 (same) | Partner event. Any shortfall is a memo exposure that blocks withdrawals (`BR-CHB-03`). |
| **P-09b** | Chargeback lost | LA-205 (frozen part); LA-121 (shortfall, if any) | LA-101 (frozen part); LA-111 (shortfall: Wassla advances it) | `chargeback_status` lost. Fee return follows (P-09e). |
| **P-09c** | Chargeback won | LA-205 | LA-202 | Frozen money returns to the seller |
| **P-09d** | Receivable recovered from a later inflow | See example 6 | See example 6 | Applied first on the next release or top-up of that seller |
| **P-09e** | Fee returned on a lost chargeback (`BR-FEE-12`) | LA-301 (fee) | LA-121 (reduce receivable) if one exists, else LA-202 (and LA-101 / LA-111 cash restore if the fee was swept) | Consistent with `BR-FEE-06` |
| **P-10a** | Card authorization hold | LA-202 amount | LA-206 amount | Authorization approved ([05](./05-cards.md)) |
| **P-10b** | Card settlement | LA-206 held amount | LA-101 settled amount; LA-202 difference if settled is lower | Partner clearing. Event `card.spend.settled`. |
| **P-10c** | Authorization expired or reversed | LA-206 amount | LA-202 amount | |
| **P-10d** | Merchant refund to the card | LA-101 amount | LA-202 amount | |
| **P-10e** | Card fee charged `[CONFIRM]` | LA-202 amount | LA-302 amount | Only if the partner allows a user fee |
| **P-11a** | Reserve set aside (rate set by the partner, `BR-CHB-02`; default 0%) | LA-202 reserve amount | LA-204 reserve amount | Only when a reserve rate above zero exists |
| **P-11b** | Reserve released after the chargeback window | LA-204 amount | LA-202 amount | Window set by the partner `[CONFIRM]` |
| **P-12** | Post-release refund (seller pays; €20 refund) | LA-202 19.20; LA-301 0.80; LA-101 0.80 (restore swept fee) | LA-211 20.00; LA-111 0.80 | T-30. Fee recomputed on €60 (`BR-FEE-11`). P-04b follows. |
| **P-13a** | Partner cost accrued | LA-401 amount | LA-231 amount | Monthly or per statement `[CONFIRM]` |
| **P-13b** | Partner cost paid | LA-231 amount | LA-111 amount | |
| **P-14** | Capture on an order that cannot accept it (`BR-ORD-16`) | LA-101 80.00 | LA-221 80.00 | T-06. Then LA-221 to LA-211 (refund decided) and P-04b. |
| **P-15** | Correction | The credit lines of the posting being fixed | The debit lines of the posting being fixed | Mirror posting that references the original; then the correct posting. Two approvers (`BR-LED-07`). |

### 5.1 Worked example: the €80 order from payment to withdrawal

Seller receives EUR. Seller withdraws €50.00. The seller starts with zero balances.

| Step | Posting | Account | Debit | Credit |
|---|---|---|---|---|
| 1. Buyer pays €80.00 | P-01 | LA-101 Client funds (EUR) | 80.00 | |
| | | LA-201 Seller HELD | | 80.00 |
| 2. Delivery confirmed, release | P-02 | LA-201 Seller HELD | 80.00 | |
| | | LA-202 Seller AVAILABLE | | 76.80 |
| | | LA-301 Fee revenue | | 3.20 |
| 3. Daily fee sweep | P-03 | LA-111 Wassla own cash | 3.20 | |
| | | LA-101 Client funds | | 3.20 |
| 4. Seller requests €50.00 | P-06a | LA-202 Seller AVAILABLE | 50.00 | |
| | | LA-203 Seller PENDING_OUT | | 50.00 |
| 5. Partner confirms the transfer | P-06b | LA-203 Seller PENDING_OUT | 50.00 | |
| | | LA-101 Client funds | | 50.00 |

**Balances after each step**

| After step | LA-101 | LA-111 | HELD | AVAILABLE | PENDING_OUT | Fee revenue | Check: LA-101 equals all client liabilities plus unswept fees |
|---|---|---|---|---|---|---|---|
| 1 | 80.00 | 0 | 80.00 | 0 | 0 | 0 | 80.00 = 80.00 |
| 2 | 80.00 | 0 | 0 | 76.80 | 0 | 3.20 | 80.00 = 76.80 + 3.20 unswept |
| 3 | 76.80 | 3.20 | 0 | 76.80 | 0 | 3.20 | 76.80 = 76.80 + 0 |
| 4 | 76.80 | 3.20 | 0 | 26.80 | 50.00 | 3.20 | 76.80 = 26.80 + 50.00 |
| 5 | 26.80 | 3.20 | 0 | 26.80 | 0 | 3.20 | 26.80 = 26.80 |

### 5.2 Worked example: seller chose TND

After step 2 above (AVAILABLE EUR 76.80), the same transaction converts at 3.400 (conversion at release, `BR-FX-08`).

| Posting | Account | Debit | Credit |
|---|---|---|---|
| P-08, EUR leg | LA-202 Seller AVAILABLE EUR | 76.80 | |
| | LA-101 Client funds EUR | | 76.80 |
| P-08, TND leg | LA-101 Client funds TND | 261.120 | |
| | LA-202 Seller AVAILABLE TND | | 261.120 |

Result: seller `AVAILABLE` TND 261.120; EUR 0. The EUR leg and TND leg each balance on their own.

### 5.3 Worked examples: refunds

| Case | Posting | Debit | Credit |
|---|---|---|---|
| Full refund before release, step A (decision) | P-04a | LA-201 HELD 80.00 | LA-211 Refunds payable 80.00 |
| Full refund, step B (partner pays) | P-04b | LA-211 80.00 | LA-101 80.00 |
| Partial refund €20 with release of the rest | P-05 | LA-201 HELD 80.00 | LA-211 20.00; LA-202 57.60; LA-301 2.40 |
| Post-release refund €20 (fee already swept) | P-12 | LA-202 19.20; LA-301 0.80; LA-101 0.80 | LA-211 20.00; LA-111 0.80 |

### 5.4 Worked examples: chargebacks (`S-16`)

Scenario A: the seller has enough balance. Order €80 released earlier; seller `AVAILABLE` is €100.00. The buyer's bank opens a chargeback for €80.00 and the chargeback is later lost.

| Step | Posting | Debit | Credit |
|---|---|---|---|
| Chargeback opened | P-09a | LA-202 AVAILABLE 80.00 | LA-205 CHARGEBACK HOLD 80.00 |
| Lost: cash leaves | P-09b | LA-205 80.00 | LA-101 80.00 |
| Lost: fee returned (fee was swept) | P-09e | LA-301 3.20; LA-101 3.20 | LA-202 3.20; LA-111 3.20 |

Seller ends with 100.00 − 80.00 + 3.20 = 23.20. Order state becomes `REFUNDED` (T-31).

Scenario B: shortfall. Same chargeback, but `AVAILABLE` is only €30.00.

| Step | Posting | Debit | Credit |
|---|---|---|---|
| Opened | P-09a | LA-202 30.00 | LA-205 30.00 (exposure of 50.00 is a memo; withdrawals are blocked) |
| Lost | P-09b | LA-205 30.00; LA-121 Receivable 50.00 | LA-101 30.00; LA-111 50.00 (Wassla advances the shortfall) |
| Fee returned (offsets the receivable first) | P-09e | LA-301 3.20 | LA-121 3.20 |

Receivable is now 46.80. The seller's balance is 0 and withdrawals stay blocked (`BR-CHB-03`).

Scenario C: recovery. The seller later has an €80 order released while the receivable is 46.80.

| Posting | Debit | Credit |
|---|---|---|
| P-09d (the release posting with offset) | LA-201 HELD 80.00 | LA-202 AVAILABLE 30.00; LA-301 3.20; LA-121 46.80 |
| P-03 (sweep of the recovered cash) | LA-111 46.80 | LA-101 46.80 |

The receivable reaches zero and withdrawals unblock. If a receivable is still unrecoverable after 90 days it goes to Ops for a write-off decision (LA-402) `[CONFIRM]` (`BR-LED-03`).

Scenario D (illustration only): reserve. If a partner required a reserve of 10% of the net (the catalog sets none, `BR-CHB-02`), release of the €80 order would credit AVAILABLE 69.12 and RESERVE 7.68 instead of AVAILABLE 76.80. After the window, P-11b moves 7.68 to AVAILABLE.

### 5.5 Worked examples: cards and top-up

| Case | Posting | Debit | Credit |
|---|---|---|---|
| Card authorization €20.00 | P-10a | LA-202 20.00 | LA-206 20.00 |
| Settlement for €20.00 | P-10b | LA-206 20.00 | LA-101 20.00 |
| Settlement for €18.00 after a €20.00 hold | P-10b | LA-206 20.00 | LA-101 18.00; LA-202 2.00 |
| Authorization expires, no settlement | P-10c | LA-206 20.00 | LA-202 20.00 |
| Top-up €200.00 from the seller's own account | P-07a | LA-101 200.00 | LA-202 200.00 |
| Unidentified incoming €200.00 | P-07b | LA-101 200.00 | LA-221 200.00 |

## 6. Invariants (each needs an automated test)

| ID | Invariant |
|---|---|
| LI-01 | Every posting balances in every currency it touches. |
| LI-02 | Postings and their lines are never updated or deleted. A database rule forbids it. |
| LI-03 | No `LA-201`, `LA-202` or `LA-203` balance is ever negative (`BR-WAL-04`). |
| LI-04 | **Coverage:** for each currency, LA-101 equals the sum of all client liabilities (LA-201 to LA-206, LA-211, LA-221) plus unswept fees. Unswept fees = fee revenue minus all P-03 sweeps (and fee-return adjustments). |
| LI-05 | For each order, LA-201 lines sum to the order total from P-01 until the order leaves the held states, and to zero after. |
| LI-06 | The sum of LA-301 credits over released orders equals the sum of fees computed by `computeFee` for those orders. |
| LI-07 | One posting per idempotency key. |
| LI-08 | A release posting has a `CONFIRMED` event reference (`BR-ORD-08`). |
| LI-09 | Cash postings carry a partner reference, and every partner reference appears in at most one posting per type. |
| LI-10 | LA-111 never funds a client payout except through the stated advance in P-09b. |
| LI-11 | The wallet screen totals (held + available + pending out + reserved + on card) equal the seller's client liabilities exactly. |
| LI-12 | Every currency conversion has equal-value legs at the executed rate, within the partner's returned amount (difference above 1 millime raises an alert). |

## 7. Withdrawal rules (`M-16`, `BR-WAL-06`)

| Step | Behavior |
|---|---|
| 1 | The seller picks the currency and amount. Only the seller's own verified RIB is offered (`BR-KYC-02`). |
| 2 | Checks CP-5 run. The minimum is €5 or 15 TND. |
| 3 | The seller confirms on screen with biometric and OTP. |
| 4 | P-06a runs. A withdrawal instruction is sent to the partner with an idempotency key. |
| 5 | Status moves: `REQUESTED`, `SENT`, `PAID`, or `FAILED`. Target: paid within 1 business day (`BR-WAL-06` `[CONFIRM]`). |
| 6 | On `PAID`, P-06b. On failure or return, P-06c and the seller is told. |
| 7 | Auto-payout (`BR-WAL-09`, default off): once a day at 06:00 Africa/Tunis the amount above the seller's chosen threshold is requested, if it meets the minimum (`BR-WAL-13`). |
| 8 | A new or changed RIB cannot receive a withdrawal for 24 hours after the change (`BR-LED-08`). |

## 8. Daily reconciliation (`BR-WAL-10`)

### 8.1 Procedure

| # | Step | Detail |
|---|---|---|
| 1 | Cut-off | Fix a ledger cut-off time (end of the previous day, UTC) and ask the partner for the statement up to the same cut-off, per currency. Time of availability is set by the partner `[CONFIRM]`. |
| 2 | Fetch | Download the statement of the client account and of Wassla's own account for each currency. If it is late, retry hourly and alert after 3 hours. |
| 3 | Normalize | Convert every statement line to a common form: partner reference, date, amount in minor units, direction, type. |
| 4 | Match | Match each statement line to a cash posting by partner reference. Match remaining items by amount and date for the report only. |
| 5 | Classify | Each unmatched item is one of: in flight (we created an instruction that the partner has not yet booked, within 1 business day), missing in ledger (partner booked, we did not), missing at partner (we booked, partner did not), amount differs, duplicate. |
| 6 | Compare balances | Compare the closing balance of LA-101 (and LA-111) with the partner's closing balance, adding in-flight items. Tolerance: zero. |
| 7 | Decide | If the difference is zero after explaining in-flight items, mark the day reconciled and stop. Otherwise go to step 8. |
| 8 | Freeze | Apply the freeze of section 9 (row F-1) for the affected currency. Raise an alert to the on-call person. |
| 9 | Investigate | Resolve each item per section 10. Target: first response within 1 hour in working time, resolution within 1 business day `[PROPOSED]`. |
| 10 | Correct | Fix with posting types P-15 or by creating the missing posting from the partner reference. Two approvers. |
| 11 | Unfreeze | Re-run the reconciliation. When the difference is zero, or explained and signed by two people, lift the freeze and record the incident. |
| 12 | Record | Store the reconciliation report (date, currency, totals, items, people, outcome) permanently. |

### 8.2 Other checks

| Check | Frequency | Action |
|---|---|---|
| In-flight instructions older than 1 business day | Hourly | Alert (stuck withdrawal or refund) |
| Orders in `CONFIRMED` over 15 minutes | Every 5 minutes | Alert (`BR-ORD-24`) |
| LI-04 coverage check over the whole ledger | Hourly | Alert and treat as a mismatch |
| Sandbox | Daily, or on demand | The sandbox adapter generates the statement. Ops can inject a mismatch to demonstrate the freeze. |

## 9. Freeze rules

A freeze is a block placed on specific actions. It is recorded with who, when, reason and the person who lifts it.

| ID | Trigger | Scope | What stops | What continues | Who lifts |
|---|---|---|---|---|---|
| F-1 | Reconciliation mismatch (`BR-WAL-10`) | All sellers, affected currency | New withdrawals, card authorizations, refund payouts | Payments in, escrow, orders, releases (ledger only), history | On-call plus a second approver after the report is clean |
| F-2 | Open chargeback exposure or receivable (`BR-CHB-03`) | The seller | Withdrawals and card spend | Everything else | Automatic when the receivable is zero and no exposure is open |
| F-3 | Risk review on the seller (`BR-DSP-05`, [07](./07-kyc-risk-and-fraud.md)) | The seller | Withdrawals and new links, as the risk case states | Existing orders complete | Ops |
| F-4 | Sanctions or compliance hit `[CONFIRM]` | The seller | All outgoing money and new orders | Funds stay held; nothing leaves | Compliance Admin |
| F-5 | RIB change cool-down (`BR-LED-08`) | The seller | Withdrawals to the new RIB for 24 h | Everything else | Automatic |
| F-6 | KYC expired or level downgraded | The seller | New links above the new limits; withdrawals if the ID expired and the grace period ended | Open orders | Automatic when documents are renewed |
| F-7 | Suspected account takeover | The seller | Withdrawals, card reveal, RIB change | Receiving | Ops after identity check |

During a freeze the app shows a plain notice (NT-W08): "Withdrawals are delayed for a short time. Your money is safe." Requests made during a freeze are refused, not queued (`BR-LED-09`).

## 10. Mismatch handling

| Mismatch type | Likely cause | Action | Posting fix |
|---|---|---|---|
| Missing in ledger | Webhook lost and reconciler did not catch it | Create the missing event from the partner reference through the normal handler (idempotent) | The normal posting |
| Missing at partner | Instruction never sent, or the partner rejected it | Check the outbox and the partner; resend with the same idempotency key or reverse | P-06c, P-15 as needed |
| Amount differs | Partner fee netted from the settlement, FX rounding, partial settlement | Compare with the partner's fee schedule. If a fee, post it as partner cost. If an error, claim from the partner. | P-13a or P-15 |
| Duplicate at partner | Instruction sent twice | Ask the partner to reverse the duplicate | P-15 |
| Duplicate in ledger | Idempotency failure (a bug) | Stop the release train; reverse the duplicate; add a test | P-15 |
| Unknown incoming | Customer sent money without reference | Suspense, ask the sender, then credit or return | P-07b then P-07c |
| Coverage gap (LI-04 fails, partner agrees) | Ledger bug | Treat as a severity-1 incident | P-15 |
| Partner statement late | Partner delay | Do not freeze for the first 3 hours; then freeze as F-1 | None |

## 11. Wallet product rules in short

| Topic | Rule |
|---|---|
| One wallet per seller (`BR-WAL-02`) | Sub-balances per currency |
| Maximum balance (`BR-WAL-05`) | By level; applied at checkout start (`BR-LIM-03`) |
| Top-up (`BR-WAL-07`) | Bank transfer from own account; L2 or higher |
| Conversion (`BR-WAL-08`) | 30-second quote, explicit fees |
| No person-to-person transfer (`BR-WAL-12`) | The only outgoing paths are the seller's own RIB, refunds, and the card |
| Dormant (`BR-WAL-11`) | After 180 days without movement and with a balance, send NT-W06 once every 180 days. No fees on dormant wallets `[PROPOSED]`. |
| Closure | A seller may close the wallet when all balances are zero and no order or dispute is open. Otherwise the balance is withdrawn to the verified RIB first. |
| History | Every wallet line shows date, type, amount, balance after, order or card reference. A posting maps to exactly one history line. |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-LED-01 | Posting rules 1 to 8 of section 4 | Rule | Makes the ledger testable |
| BR-LED-02 | Coverage invariant: client cash at the partner equals client liabilities plus unswept fees, per currency | Zero tolerance | Core safeguarding check |
| BR-LED-03 | A chargeback receivable is recovered first from the seller's next inflow to `AVAILABLE`. After 90 days unrecovered it goes to Ops for a write-off decision. | 90 days | Completes `BR-CHB-03` |
| BR-LED-04 | Earned fees are swept from the client account to Wassla's own account once a day | Daily | Keeps client and own money apart (`BR-WAL-01`) |
| BR-LED-05 | Reconciliation runs once a day per currency against the partner statement, zero tolerance | Daily | Sharpens `BR-WAL-10` |
| BR-LED-06 | A reconciliation mismatch freezes withdrawals, card authorizations and refund payouts in the affected currency. Payments and escrow continue. | Scope as stated | Defines the freeze scope |
| BR-LED-07 | Corrections use mirror postings and need two approvers. Nothing is edited. | 2 approvers | Auditability |
| BR-LED-08 | A new or changed RIB cannot receive a withdrawal for 24 hours | 24 hours | Account takeover protection |
| BR-LED-09 | Withdrawals during a freeze are refused, not queued | Rule | Avoids stale instructions |
| BR-LED-10 | Mismatch response target: first response within 1 hour in working time, resolution within 1 business day | As stated | Operational target |
| BR-WAL-13 | Auto-payout runs daily at 06:00 Africa/Tunis and only if the amount above the threshold meets the minimum withdrawal | 06:00 | Makes `BR-WAL-09` testable |
| BR-WAL-14 | Dormant wallets pay no fee. Handling of unclaimed funds is a legal question. | `[CONFIRM]` | Avoids an unreviewed policy |

## Open questions

1. **Partner fee netting.** Does the partner settle the full €80 and bill its fee separately (assumed here, P-13), or settle net of its fee? The second changes P-01.
2. **Chargeback timing.** Does the partner debit at notification or at the final outcome (assumed here)? If at notification, P-09a also moves the cash.
3. **Reserve.** Will the partner require a reserve (`BR-CHB-02`)? What rate and window?
4. **Own account.** Can Wassla's own account sit at the same partner, and can the partner sweep fees automatically?
5. **Statement format and timing.** Cut-off hour, file format, and whether statements exist per currency `[CONFIRM]`.
6. **Dormant and unclaimed funds.** What does the law require `[CONFIRM]`?
7. **Write-off.** Does Wassla absorb unrecoverable receivables or pursue the seller `[CONFIRM]`?
