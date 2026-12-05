# Escrow and Order Lifecycle

Purpose: define every order state, every allowed transition (with guard, ledger posting, notification and actor), every timer, and the invariants that keep escrow safe, so P1 can build and test the state machine in `packages/domain`.

Owner: P1 (Money)
Features: M-09, M-10, M-11 (state side), M-12, M-13, M-24, M-31 (chat touchpoints, section 11)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Disputes](./06-disputes-refunds-and-chargebacks.md) · [Risk](./07-kyc-risk-and-fraud.md) · [Notifications](./11-notifications-catalog.md) · [Buyer-seller chat](./14-buyer-seller-chat.md) · [Link and checkout](./12-payment-link-and-checkout-rules.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

## 1. Principles

1. The order is an explicit state machine. A transition happens only if it is in the table of section 4 and its guard is true.
2. Every transition writes one immutable order event (M-24) and, if money moves, one balanced ledger posting, in the same database transaction. Notifications are sent from the outbox after commit.
3. Every state-changing request carries an idempotency key (`BR-SEC-08`). Repeating a request returns the first result.
4. Timers are delayed jobs plus a periodic reconciler. A timer that fires re-checks the guard; it never assumes the state.
5. Funds are released only through `CONFIRMED`, and `CONFIRMED` is reachable only with a delivery signal or a buyer confirmation (`BR-ORD-08`, `BR-ORD-09`).
6. Posting IDs (`P-xx`) are defined in [04-wallet-and-ledger-rules.md](./04-wallet-and-ledger-rules.md). Notification IDs (`NT-xxx`) are defined in [11-notifications-catalog.md](./11-notifications-catalog.md).

## 2. States

| State | Meaning | Entry condition | Funds position | Final? |
|---|---|---|---|---|
| `CREATED` | The order exists and nothing is being paid. For a single-use link the order is created together with the link. For a reusable link (`BR-ORD-13`) it is created when a buyer starts checkout. | Link created, or checkout opened, or a payment attempt returned here (`BR-ORD-02`) | None | No |
| `AWAITING_PAYMENT` | The buyer has started payment on the partner's hosted page (`M-08`). | Checkout submitted and partner payment session created | None. Stock is soft-held. | No |
| `PAID_HELD` | The partner captured the payment. The money is protected and not available to the seller. | Partner capture event verified | Seller `HELD` = order total | No |
| `SHIPPED` | The seller saved complete shipping proof (`BR-ORD-11`). | Shipping entry accepted | Seller `HELD` | No |
| `DELIVERED_PENDING` | A delivery signal exists. The buyer has 5 days to confirm or dispute (`BR-ORD-04`). | Delivery signal from a source in `BR-ORD-09` | Seller `HELD` | No |
| `CONFIRMED` | The buyer confirmed, or the window ended, or a dispute was decided for the seller. A release instruction is being sent. Intended to last seconds. | Buyer confirmation or timer or decision | Seller `HELD` until the partner accepts | No |
| `RELEASED` | The net amount moved to the seller's `AVAILABLE` and the fee to revenue. Final for escrow purposes. Only post-release remedies (section 8) can change it. | Partner accepted the release instruction | Seller `AVAILABLE` = net | Yes, with exceptions |
| `DISPUTED` | The buyer reported a problem. Release is frozen (`BR-DSP-01`). The dispute record has its own sub-statuses, see [06](./06-disputes-refunds-and-chargebacks.md). | Buyer action from `SHIPPED` or `DELIVERED_PENDING` | Seller `HELD` | No |
| `REFUNDED` | The buyer received a full refund and no fee was charged (`BR-FEE-06`). | Refund executed | Nothing held; refund payable then paid | Yes |
| `PARTIALLY_REFUNDED` | The buyer received a part; the rest was released with the fee on the released part (`BR-FEE-06`). | Partial decision executed | Seller `AVAILABLE` = released part net | Yes |
| `EXPIRED` | The link was not paid within 7 days (`BR-ORD-01`). | 7-day timer | None | Yes |
| `CANCELLED` | The order ended before shipping. If money had been paid it was refunded in full. | Cancellation transition | None | Yes |

**Meaning of the two refund states:** `CANCELLED` means nothing was shipped. `REFUNDED` means the buyer ended with all the money back after shipping, whatever the route (dispute decision, Ops, seller goodwill, lost chargeback).

## 3. Order attributes that are not states

These flags give detail without adding states (the 12 states are fixed by the catalog).

| Attribute | Values | Set by | Effect |
|---|---|---|---|
| `delivery_signal_source` | `carrier`, `buyer`, `seller_declared`, `ops_evidence` | Delivery transition | Required before `CONFIRMED` (invariant INV-01) |
| `confirmation_source` | `buyer_tap`, `auto_window`, `dispute_decision`, `dispute_withdrawn` | Transition to `CONFIRMED` | Stored in the buyer confirmation log, used as chargeback evidence (`BR-CHB-01`) |
| `manual_review` | `none`, `no_delivery_signal` (day 26), `max_hold` (day 45) | Timers | Creates an Ops task; never moves money by itself |
| `risk_hold` | `none`, `review_before_release`, `review_before_ship` | Risk engine ([07](./07-kyc-risk-and-fraud.md)) | Blocks the next forward transition until Ops clears it |
| `dispute_status` | `none`, `open`, `decided`, `appeal`, `closed` | Dispute workflow | Mirrors the dispute record |
| `chargeback_status` | `none`, `open`, `won`, `lost` | Partner event | Does not change the state until `lost` |
| `cancel_reason` | `seller`, `buyer_after_5d`, `auto_10d`, `ops`, `link_deactivated` | Cancellation transitions | Reporting and reputation (`BR-REP-02`) |
| `refund_total` | integer cents | Refund postings | Must never exceed the order total (INV-07) |

## 4. Transition table

Actors: **Seller** (app), **Buyer** (checkout web, signed link), **System** (timer, partner webhook, reconciler, carrier tracking), **Ops** (console). "Confirm on screen" means a screen confirmation, plus OTP where the catalog rule demands it. Agents (`BR-AI-03`) can never trigger a transition.

| ID | From | Trigger event | Guard (all must be true) | To | Ledger posting | Notifications | Who |
|---|---|---|---|---|---|---|---|
| T-01 | (none) | Seller creates a link (`M-05`), or buyer opens checkout on a reusable link | Seller level is L1 or higher; total within the per-order limit (`BR-KYC-04`); goods allowed (`BR-GDS-01`, `BR-GDS-02`); destinations are within `BR-ORD-12`; risk verdict is not block | `CREATED` | None | None | Seller or Buyer |
| T-02 | `CREATED` | Buyer submits checkout and the partner payment session is created | Link active and not expired; stock available (soft hold); monthly limit not exceeded (`BR-KYC-04`); risk verdict is not block; seller not suspended; no other open attempt on a single-use link | `AWAITING_PAYMENT` | None | None | Buyer |
| T-03 | `AWAITING_PAYMENT` | Partner reports failure, or the 30-minute timer fires (`BR-ORD-02`), or the buyer abandons | None | `CREATED` | None | None | System |
| T-04 | `AWAITING_PAYMENT` | Partner reports charge captured | Signature valid; amount and currency equal the order total in EUR (`BR-ORD-10`, `BR-FX-01`); partner charge ID not seen before | `PAID_HELD` | P-01 | NT-O03 (seller), NT-O04 (buyer) | System |
| T-05 | `CREATED` | Partner reports a capture that arrived after the 30-minute return | Same as T-04, plus link not expired or cancelled, plus stock available | `PAID_HELD` | P-01 | NT-O03, NT-O04 | System |
| T-06 | `EXPIRED`, `CANCELLED` | Partner reports a capture on an order that cannot accept it | None | No change | P-14 (capture to suspense, then refund) | NT-R01 (buyer) | System |
| T-07 | `CREATED` | 7-day link timer (`BR-ORD-01`) | No attempt is in `AWAITING_PAYMENT` | `EXPIRED` | None | NT-O02 | System |
| T-08 | `CREATED` | Seller deactivates the link | Nothing captured | `CANCELLED` (`cancel_reason` link_deactivated) | None | None | Seller |
| T-09 | `PAID_HELD` | Seller saves shipping proof (`M-11`) | Carrier, tracking number, parcel photo and receipt photo all present (`BR-ORD-11`); no open dispute; `risk_hold` is not `review_before_ship` | `SHIPPED` | None (inventory event: stock decremented, see [10](./10-books-inventory-academy-growth.md)) | NT-O13 (buyer) | Seller |
| T-10 | `PAID_HELD` | Seller cancels | Not shipped; confirm on screen | `CANCELLED` (seller) | P-04 | NT-O11 (buyer), NT-O12 (seller) | Seller |
| T-11 | `PAID_HELD` | Buyer cancels | At least 5 days since payment and no shipping proof (`BR-ORD-03`) | `CANCELLED` (buyer_after_5d) | P-04 | NT-O11, NT-O12 | Buyer |
| T-12 | `PAID_HELD` | 10-day timer (`BR-ORD-03`) | No shipping proof | `CANCELLED` (auto_10d) | P-04 | NT-O09 (buyer), NT-O10 (seller) | System |
| T-13 | `PAID_HELD` | Ops cancels (fraud, compliance) | Reason code; two approvers (`BR-ORD-23`) | `CANCELLED` (ops) | P-04 | NT-O11, NT-O12 | Ops |
| T-14 | `SHIPPED` | Carrier tracking reports delivered | Tracking number matches this order | `DELIVERED_PENDING` (carrier) | None | NT-O14 (buyer), NT-O15 (seller) | System |
| T-15 | `SHIPPED` | Seller declares proof of delivery (`BR-ORD-09`) | Proof file attached; confirm on screen | `DELIVERED_PENDING` (seller_declared) | None | NT-O14 (buyer, seller-declared wording), NT-O15 | Seller |
| T-16 | `SHIPPED` | Ops records delivery evidence after manual review | Evidence document attached; two approvers | `DELIVERED_PENDING` (ops_evidence) | None | NT-O14, NT-O15 | Ops |
| T-17 | `SHIPPED` | Buyer taps "It arrived" before any other signal | Valid buyer link; confirmation dialog accepted (`BR-ORD-21`) | `DELIVERED_PENDING` (buyer) and then `CONFIRMED` (buyer_tap), written as two events in one transaction | None | NT-O22 (seller) | Buyer |
| T-18 | `DELIVERED_PENDING` | Buyer taps "It arrived" | Valid buyer link; confirmation dialog accepted | `CONFIRMED` (buyer_tap) | None | NT-O22 | Buyer |
| T-19 | `DELIVERED_PENDING` | 5-day timer (`BR-ORD-04`) | No open dispute; delivery signal recorded; `risk_hold` is none | `CONFIRMED` (auto_window) | None | None (the release message follows) | System |
| T-20 | `DELIVERED_PENDING` | 5-day timer fires while a release review is required | Risk verdict is review (`BR-ORD-17`) | No change; `risk_hold` set to `review_before_release` | None | NT-O25 (seller) | System |
| T-21 | `DELIVERED_PENDING` | Ops clears the release hold | Review note recorded | `CONFIRMED` (auto_window) | None | None | Ops |
| T-22 | `SHIPPED` or `DELIVERED_PENDING` | Buyer taps "I have a problem" (`M-12`, `M-25`) | Reason chosen; no open dispute; before the end of the 5-day window | `DISPUTED` | None; `HELD` stays and release is frozen (`BR-DSP-01`) | NT-D01 (buyer), NT-D02 (seller) | Buyer |
| T-23 | `CONFIRMED` | Partner accepts the release instruction | INV-01 and INV-02 pass; confirmation source recorded | `RELEASED` | P-02, plus P-08 if the seller chose TND (`BR-FX-02`), plus P-11a if a reserve applies | NT-O23 (seller), NT-O24 (buyer) | System |
| T-24 | `CONFIRMED` | Release instruction fails or times out | None | No change; retried (`BR-ORD-24`) | None | None; alert at 15 minutes | System |
| T-25 | `DISPUTED` | Buyer withdraws the dispute by confirming receipt | Buyer confirmation recorded | `CONFIRMED` (dispute_withdrawn) | None | NT-O22 | Buyer |
| T-26 | `DISPUTED` | Final decision: release to the seller | Decision recorded; delivery evidence or buyer receipt acknowledgment exists (`BR-ORD-20`); appeal window elapsed or waived (`BR-DSP-09`) | `CONFIRMED` (dispute_decision) | None | NT-D10, NT-D11 | System on Ops decision |
| T-27 | `DISPUTED` | Final decision: full refund | Appeal window elapsed or waived | `REFUNDED` | P-04 | NT-D10, NT-D11, NT-R01 | System on Ops decision |
| T-28 | `DISPUTED` | Final decision: partial refund | Refund amount is below the total; delivery evidence or buyer receipt acknowledgment exists (`BR-ORD-20`) | `PARTIALLY_REFUNDED` | P-05 | NT-D10, NT-D11, NT-R01 | System on Ops decision |
| T-29 | `SHIPPED`, `DELIVERED_PENDING` | Ops forced refund (fraud, compliance, loss confirmed by the carrier) | Reason code; two approvers (`BR-ORD-23`) | `REFUNDED` | P-04 | NT-R01, NT-O12 | Ops |
| T-30 | `RELEASED` or `PARTIALLY_REFUNDED` | Seller issues a post-release refund | Seller `AVAILABLE` in EUR covers the refund; confirm on screen with OTP (`BR-ORD-22`); cumulative refunds not above the total | `PARTIALLY_REFUNDED`, or `REFUNDED` when cumulative refunds equal the total | P-12 | NT-R01 (buyer), NT-R03 (seller) | Seller |
| T-31 | `RELEASED` or `PARTIALLY_REFUNDED` | Chargeback lost (`S-16`) | Partner outcome event verified | `REFUNDED` or `PARTIALLY_REFUNDED` by amount; `chargeback_status` lost | P-09b | NT-R06 | System |

**Timers that change flags only (no state change):** day 21 after shipping, day 26 after shipping, day 45 after payment. See section 5.

## 5. Timers

All timers store an absolute due time computed with the injectable clock. The accelerated column applies in the sandbox (`BR-DEM-02`, `BR-DEM-05`).

| Timer | Starts when | Duration | When it fires | Cancelled by | Sandbox accelerated | Rule |
|---|---|---|---|---|---|---|
| TM-01 Link expiry | Order created | 7 days | T-07 if no attempt is open. If an attempt is open, wait: payment success wins (T-04); otherwise T-03 then T-07 | T-02 pause, T-04, T-08 | 7 minutes | `BR-ORD-01`, `BR-ORD-15` |
| TM-02 Payment attempt | Enter `AWAITING_PAYMENT` | 30 minutes | T-03; the reconciler first asks the partner for the true status | T-03, T-04 | Not accelerated (under 24 h). Demo operator may shorten to 2 minutes | `BR-ORD-02` |
| TM-03 Seller ship reminders | Enter `PAID_HELD` | Day 3 and day 8 | NT-O05 on day 3; NT-O08 on day 8 | T-09, any cancellation | 3 and 8 minutes | `BR-ORD-18` |
| TM-04 Buyer may cancel | Enter `PAID_HELD` | 5 days | Enables the buyer cancel action (T-11); sends NT-O06 and NT-O07 | T-09, any cancellation | 5 minutes | `BR-ORD-03` |
| TM-05 Auto-cancel | Enter `PAID_HELD` | 10 days | T-12 | T-09, any cancellation | 10 minutes | `BR-ORD-03` |
| TM-06 Confirmation window | Enter `DELIVERED_PENDING` | 5 days | T-19 (or T-20) | T-18, T-22 | 5 minutes | `BR-ORD-04` |
| TM-07 Buyer reminders | Enter `DELIVERED_PENDING` | 48 h and 24 h before TM-06 | NT-O16, NT-O17 | T-18, T-22 | 2 and 1 minutes | `BR-ORD-18` |
| TM-08 No delivery signal, ask | Enter `SHIPPED` | 21 days | NT-O18 (buyer), NT-O19 (seller); no state change | Any delivery signal, T-22 | 21 minutes | `BR-ORD-05` |
| TM-09 No delivery signal, review | TM-08 fires | 5 more days | `manual_review` set to `no_delivery_signal`; Ops task; NT-O20, NT-O21; no money moves | Any delivery signal, T-22 | 5 minutes | `BR-ORD-05` |
| TM-10 Maximum hold | Enter `PAID_HELD` | 45 days | `manual_review` set to `max_hold`; forced Ops decision task; escalated to Admin; no money moves | `RELEASED`, any refund or cancellation; suspended while a dispute is inside its SLA | 45 minutes | `BR-ORD-07`, `BR-ORD-19` |
| TM-11 Release retry | T-24 | Retry at 1, 5, 15 minutes, then every hour up to 24 h | Re-send the release instruction; after 24 h, Ops task | T-23 | Not accelerated | `BR-ORD-24` |
| TM-12 Abandoned attempt cleanup | Order back in `CREATED` from a reusable link | 24 hours | T-07 with reason "abandoned" (order hidden from seller lists) | T-02, T-04 | Not accelerated | `BR-ORD-26` |
| TM-13 Dispute timers | Dispute opened | 72 h seller, 5 working days Ops, 48 h appeal | See [06](./06-disputes-refunds-and-chargebacks.md) | See 06 | 3, 5 and 2 minutes | `BR-DSP-02`, `BR-DSP-03`, `BR-DSP-04` |

**Time zones:** all timers use UTC instants. Days are 24-hour periods counted from the exact instant, not calendar days. Users see their local time.

## 6. Delivery signals and confirmation sources

| Source | `BR-ORD-09` signal | Counts as delivery proof for `BR-ORD-08` | What happens next |
|---|---|---|---|
| Carrier tracking says delivered | Yes | Yes | 5-day window |
| Buyer taps "It arrived" | Yes | Yes (it is also the confirmation) | Immediate `CONFIRMED` |
| Seller declares proof of delivery | Yes | Yes, but a release review applies if the order is above a threshold and there is no carrier proof (`BR-ORD-17`, rule RK-12 in [07](./07-kyc-risk-and-fraud.md)) | Buyer is notified; 5-day window applies |
| Ops records evidence after manual review | Yes (proposed) | Yes | Buyer is notified; 5-day window applies |
| Buyer disputes with reason "arrived but not as described" or "arrived broken" | No signal, but the buyer acknowledges receipt | Yes, only for release or partial release after a decision (`BR-ORD-20`) | Dispute decision |

## 7. Invariants (each must have an automated test)

| ID | Invariant | Test idea |
|---|---|---|
| INV-01 | **`BR-ORD-08`.** A `RELEASED` order always has a `CONFIRMED` event, and that event always has a delivery signal event or a buyer confirmation event earlier in the same order's log. | Property test over random event sequences; exhaustive test of the table |
| INV-02 | The ledger accepts a release posting (`P-02`) only with a reference to the order's `CONFIRMED` event. No API, admin tool, script or agent can create it otherwise. | Call every posting entry point without the reference and expect rejection |
| INV-03 | A `DISPUTED` order cannot reach `CONFIRMED` except through T-25 or T-26. The timer (T-19) never fires on a `DISPUTED` order. | Fire TM-06 on a disputed order |
| INV-04 | Each transition writes exactly one order event, and any posting in the same transaction. If either fails, both roll back. | Fault injection after the event write |
| INV-05 | Order events are append-only and numbered per order without gaps. Each event stores the previous event's hash. | Attempt update and delete; verify the chain |
| INV-06 | Seller `HELD` for an order equals the order total from T-04 until the order leaves `PAID_HELD`/`SHIPPED`/`DELIVERED_PENDING`/`DISPUTED`/`CONFIRMED`. | Compare ledger and state after every transition |
| INV-07 | Released net + fee + refunded amount = order total captured, for every final order (before chargeback effects). Refund total never exceeds the total. | Reconcile per order |
| INV-08 | Only one transition can succeed for a given order version. A concurrent loser gets a clear conflict and re-reads. | Two parallel requests with the same version |
| INV-09 | A repeated request with the same idempotency key returns the first response and writes nothing new (`BR-SEC-08`). | Replay |
| INV-10 | No order is in a non-final state for more than 45 days without a recorded human decision or an open Ops task (`BR-ORD-07`). | Daily query and alert |
| INV-11 | Timers never move money without the guard of the target transition passing. A timer can only cause T-03, T-07, T-12, T-19, or set flags. | Table test on timer handlers |
| INV-12 | A fee is never charged on a fully refunded order (`BR-FEE-06`). | Fee posting on T-27 equals zero |
| INV-13 | No chat message, thread state, or chat API call can cause an order transition or a posting. Only the order actions in section 4 can. | Send every kind of message ("received", "refund me") and check the order is unchanged |
| INV-14 | Each order event produces at most one system message per thread, and a failed post never rolls back the transition. | Replay an event; kill the chat service during a transition |

## 8. Cancellation, expiry, refunds after release

### 8.1 Cancellation matrix

| Situation | Allowed? | Who | Refund | Fee | State |
|---|---|---|---|---|---|
| Seller deactivates an unpaid link | Yes | Seller | No money involved | None | `CANCELLED` |
| Seller cancels a paid order before shipping | Yes, any time | Seller | Full | None | `CANCELLED` |
| Buyer cancels before day 5 | No (the seller has 5 days to ship). Buyer sees "You can cancel from <date>" and a contact route. | Buyer | n/a | n/a | No change |
| Buyer cancels from day 5, nothing shipped | Yes | Buyer | Full | None | `CANCELLED` |
| Auto-cancel at day 10, nothing shipped | Yes | System | Full | None | `CANCELLED` |
| Ops cancels a paid order | Yes, two approvers | Ops | Full | None | `CANCELLED` |
| Any cancellation after shipping | No. The route is a dispute, an Ops forced refund, or a post-release refund. | n/a | n/a | n/a | n/a |
| Race between seller shipping and buyer cancelling | Optimistic locking decides. The loser sees "This order was just updated" and the current state. | n/a | n/a | n/a | n/a |

### 8.2 Expiry

1. The 7-day clock starts when the order record is created (single-use link: at link creation; reusable link: the link's own expiry applies to every attempt order).
2. At expiry with no open payment attempt, T-07 runs. The checkout page then shows "This link has expired".
3. If a payment attempt is open at expiry, the order waits. Success becomes `PAID_HELD`. Failure or timeout returns to `CREATED`, and expiry runs at once (`BR-ORD-15`).
4. A capture that arrives for an `EXPIRED` order is refunded automatically (T-06, `BR-ORD-16`).

### 8.3 Refund after release

After `RELEASED` the escrow promise is complete, but two routes can still return money to the buyer: a seller goodwill refund (T-30) and a lost chargeback (T-31).

1. A seller refund is drawn only from the seller's own `AVAILABLE` EUR balance (`BR-WAL-04`). If the balance is too low the app says so and offers conversion from TND first.
2. The fee is recalculated on the amount the seller keeps and the difference is returned (see [03](./03-fees-fx-and-limits.md), example 8).
3. The buyer is refunded to the original card through the partner. The time depends on the partner `[CONFIRM]`.

## 9. Dispute path (summary)

1. Buyer taps "I have a problem" in `SHIPPED` or `DELIVERED_PENDING` (T-22). The state becomes `DISPUTED`. The 5-day timer is cancelled. Funds stay in `HELD`.
2. The seller has 72 hours to respond (`BR-DSP-02`). Ops decides within 5 working days (`BR-DSP-03`) using the decision table in the catalog.
3. The decision is communicated. Both sides have 48 hours to appeal (`BR-DSP-04`). Funds stay frozen during this window.
4. After the window, the decision executes: T-26 (release), T-27 (full refund) or T-28 (partial refund).
5. If the dispute is not decided by day 45 from payment, TM-10 escalates it. A human decision is still required.

The full workflow is in [06-disputes-refunds-and-chargebacks.md](./06-disputes-refunds-and-chargebacks.md). The minimal version (`M-25`) implements steps 1, 2 (Ops decision only) and 4 without seller response or appeal.

## 10. Concurrency and races

| Race | Resolution |
|---|---|
| Two "Pay" taps on the same order | The second request has the same idempotency key or finds the order already in `AWAITING_PAYMENT`; it returns the existing payment session. |
| Capture webhook and the 30-minute timer at the same moment | The timer handler first asks the partner for status; a captured status wins and T-04 or T-05 runs. |
| Auto-confirm timer and "I have a problem" at the same moment | Version check. The first committed wins. If the timer won, the buyer sees that the order is confirmed and is told about the card-bank route. If the dispute won, the timer does nothing. |
| Seller ships and buyer cancels at day 5 | Version check. First committed wins. |
| Delivery signal from carrier and "It arrived" tap together | Both are valid. The first sets the signal; the second finds `DELIVERED_PENDING` and goes to T-18. |
| Duplicate partner webhook | Idempotent by partner event ID; no second posting. |
| Webhook lost | The reconciler polls partner status for every order in `AWAITING_PAYMENT` or `CONFIRMED` older than 2 minutes. |

## 11. Chat and the order lifecycle (`M-31`)

The buyer-seller chat ([14-buyer-seller-chat.md](./14-buyer-seller-chat.md), `BR-CHT-01` to `BR-CHT-20`) runs beside the order. It never drives the order.

### 11.1 Principles

1. A thread has its own states (`OPEN_PRESALE`, `OPEN_ORDER`, `GRACE`, `READ_ONLY`, `REOPENED`, `PURGED`). They are not order states and are never stored in the order.
2. Nothing typed in a chat can cause a transition. A buyer who writes "received" in the thread has not confirmed anything: only the "It arrived" button (T-17, T-18) is a confirmation (`BR-ORD-21`). A seller who writes "delivered" has not declared proof of delivery (T-15).
3. System messages (`BR-CHT-14`) are written by the system from order events, after the transaction commits, from the outbox. They are idempotent per order event ID: one event, one message per thread. If posting fails, the transition stands and the message is retried (`BR-ORD-27`).
4. Chat is not a deadline channel. Deadline reminders go through notifications ([11](./11-notifications-catalog.md)), never only as thread messages.
5. The "It arrived" and "I have a problem" buttons appear next to the thread once `DELIVERED_PENDING` is reached (`M-12`), and the order summary header in the thread always shows the current order state.

### 11.2 Order events and thread effects

| Transition or event | Thread state effect | System message in the thread (`BR-CHT-14`) | Other effect |
|---|---|---|---|
| T-01 link or order created | None. No thread exists yet. | None | |
| Buyer verifies an email and writes (`BR-CHT-03`) | `OPEN_PRESALE` is created for that buyer on that link | None | The order stays `CREATED`. A reusable link has one thread per buyer. |
| T-02, T-03 payment attempt starts or fails | No change | None | |
| T-04, T-05 payment held | `OPEN_PRESALE` becomes `OPEN_ORDER` with all earlier messages kept (`BR-CHT-02`). If the buyer never wrote, an `OPEN_ORDER` thread is created. | "Payment received and held" | The seller now sees the buyer's full name and delivery address (`BR-CHT-06`) |
| T-06 capture on a closed order | No thread change | None | The buyer is told about the refund by email (NT-R01) |
| T-07 link expired | Pre-sale threads of that link become `READ_ONLY` | "This link has expired" (pre-sale only) | |
| T-08 link deactivated | Pre-sale threads become `READ_ONLY` | "This link was cancelled" | |
| T-09 shipped | No change | "Shipped" with carrier and tracking number | |
| T-14, T-15, T-16 delivery signal | No change | "Delivery signalled" | Buttons for the buyer appear |
| T-17, T-18, T-25 buyer confirmed | No change | "The buyer confirmed receipt" | |
| T-19 auto-confirmed | No change | "Confirmed automatically after 5 days" | |
| T-23 released | `OPEN_ORDER` becomes `GRACE` (30 days, `BR-CHT-04`) | "Funds released" | Release is a final state for thread purposes |
| T-10 to T-13, T-29 cancelled or Ops refund | `OPEN_ORDER` becomes `GRACE` for cancelled or refunded states | "Order cancelled and refunded in full" | |
| T-22 dispute opened | A thread in `OPEN_ORDER`, `GRACE` or `READ_ONLY` becomes `REOPENED` (`BR-CHT-04`) | "Dispute opened. Ops may read this conversation." | The whole thread is attached to the dispute automatically (`BR-CHT-11`) |
| T-26, T-27, T-28 dispute decision executed | `REOPENED` returns to `GRACE` | "Dispute decided: <outcome>" and "Refund issued" where relevant | 30-day grace restarts |
| T-30 post-release refund | If `GRACE`, no change. If `READ_ONLY`, no change (only a dispute reopens). | "Refund issued" is posted only if the thread is still writable; otherwise it is shown in the order summary | |
| T-31 chargeback lost | No change | None | Thread retention is paused while a chargeback is open (`BR-CHT-12`) |
| TM-08 to TM-10 manual review flags | No change | None | Notifications only |

### 11.3 Rules that tie the two together

| Rule | Detail |
|---|---|
| Thread attaches to one order | The order thread belongs to exactly one seller, one buyer and one order. A buyer who buys twice from one link has two orders and two threads. |
| Buyer identity | The paying buyer's email must match the verified pre-sale email, or the pre-sale thread stays attached to the link as `READ_ONLY` and a new order thread starts (`BR-ORD-28`). |
| Seller account closure | Open orders block account deletion; threads then go `READ_ONLY` ([14](./14-buyer-seller-chat.md) section 16). |
| Blocked buyer | A seller's chat block does not stop payment (T-02) or any transition; it only stops the buyer from writing. |
| Disputes | The dispute workflow reads the thread but the thread's content is evidence only, never an instruction (`BR-AI-05`). |

## 12. Accelerated clock (sandbox)

1. One minute equals one day (`BR-DEM-02`). The clock is injected; production code has no direct access to system time.
2. Only timers of 24 hours or longer accelerate (`BR-DEM-05`). Shorter timers (payment attempt, OTP, FX quote, release retry) run in real time.
3. "Working days" in the sandbox: each accelerated day counts as a working day.
4. The clock is controlled by the demo operator: start, pause, jump forward. Jumping fires all due timers in order of due time.
5. Every order event stores both the real timestamp and the sandbox timestamp. The Simulation banner shows when the clock is accelerated (`M-26`, `BR-DEM-01`).
6. The accelerated clock is disabled in `staging` unless explicitly enabled and in production code paths entirely.

## 13. Acceptance checks per feature

| Feature | Check |
|---|---|
| M-09 Escrow hold | After T-04 the ledger shows `HELD` equal to the total and the seller's `AVAILABLE` unchanged |
| M-10 State machine and timers | Every row of the table has a passing test; every timer in section 5 fires at the accelerated time |
| M-12 Buyer actions | "It arrived" gives T-17 or T-18; "I have a problem" gives T-22; both are idempotent |
| M-13 Release and automatic rules | T-19 releases after 5 days; T-12 refunds at day 10; INV-01 and INV-02 pass |
| M-24 Event log | INV-05 passes; every transition in the table produces one event |
| M-31 Chat touchpoints | Section 11.2 holds row by row; INV-13 and INV-14 pass; payment moves a pre-sale thread to the order thread with its messages kept |

## 14. Happy path diagrams

### 14.1 State diagram

```mermaid
stateDiagram-v2
    [*] --> CREATED
    CREATED --> AWAITING_PAYMENT : buyer starts payment
    AWAITING_PAYMENT --> CREATED : failed or 30 min timeout
    AWAITING_PAYMENT --> PAID_HELD : charge captured
    CREATED --> PAID_HELD : late capture accepted
    CREATED --> EXPIRED : 7 days unpaid
    CREATED --> CANCELLED : seller deactivates link
    PAID_HELD --> SHIPPED : shipping proof saved
    PAID_HELD --> CANCELLED : cancel with full refund
    SHIPPED --> DELIVERED_PENDING : delivery signal
    SHIPPED --> DISPUTED : buyer reports a problem
    SHIPPED --> REFUNDED : Ops forced refund
    DELIVERED_PENDING --> CONFIRMED : buyer confirms or 5 days pass
    DELIVERED_PENDING --> DISPUTED : buyer reports a problem
    DELIVERED_PENDING --> REFUNDED : Ops forced refund
    DISPUTED --> CONFIRMED : decision for seller or buyer withdraws
    DISPUTED --> REFUNDED : full refund decision
    DISPUTED --> PARTIALLY_REFUNDED : partial refund decision
    CONFIRMED --> RELEASED : partner accepts release
    RELEASED --> REFUNDED : post release refund or lost chargeback
    RELEASED --> PARTIALLY_REFUNDED : post release partial refund
    PARTIALLY_REFUNDED --> REFUNDED : cumulative refunds reach total
    EXPIRED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
    PARTIALLY_REFUNDED --> [*]
```

### 14.2 Happy-path sequence (EUR 80 order, seller receives EUR)

```mermaid
sequenceDiagram
    participant S as Seller app
    participant B as Buyer checkout
    participant A as API orders
    participant P as Partner bank
    participant L as Ledger
    participant T as Timers
    participant N as Notifier
    participant C as Order thread
    S->>A: Create link (EUR 70 plus EUR 10 shipping)
    A->>A: Order CREATED, start 7 day timer
    B->>A: Open link, submit address and email
    A->>P: Create payment session for EUR 80
    A->>A: AWAITING_PAYMENT, start 30 min timer
    B->>P: Pay on hosted page
    P->>A: Webhook charge captured
    A->>L: Post P-01 (80.00 held)
    A->>A: PAID_HELD, start ship timers
    A->>N: NT-O03 seller, NT-O04 buyer
    A->>C: System message payment held
    S->>A: Save carrier, tracking, 2 photos
    A->>A: SHIPPED, stock decremented
    A->>N: NT-O13 buyer
    A->>C: System message shipped with tracking
    P-->>A: Carrier says delivered
    A->>A: DELIVERED_PENDING, start 5 day timer
    A->>N: NT-O14 buyer, NT-O15 seller
    B->>A: Tap It arrived
    A->>A: CONFIRMED
    A->>P: Release instruction
    P->>A: Release accepted
    A->>L: Post P-02 (76.80 available, 3.20 fee)
    A->>A: RELEASED
    A->>N: NT-O23 seller, NT-O24 buyer
    A->>C: System message funds released, thread enters 30 day grace
    T-->>A: Pending timers cancelled
```

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-ORD-14 | A buyer may cancel a paid, unshipped order only from day 5. A seller may cancel any paid, unshipped order at any time with a full refund. | Day 5 (same as `BR-ORD-03`) | Makes the cancel rights explicit |
| BR-ORD-15 | An order with an open payment attempt does not expire. Payment success wins at the expiry boundary; otherwise the order expires right after the attempt closes. | Rule | Avoids charging a buyer for an expired order |
| BR-ORD-16 | A capture that reaches an `EXPIRED` or `CANCELLED` order is posted to suspense and refunded in full automatically. | Automatic, no fee | Protects the buyer; keeps the ledger balanced |
| BR-ORD-17 | If delivery was declared by the seller without carrier proof and the order is above €100, auto-confirm is held for an Ops release review. | €100 (aligned with `BR-DSP-08`) | Limits seller-declared delivery abuse |
| BR-ORD-18 | Reminders: seller on day 3 and day 8 after payment; buyer 48 h and 24 h before auto-confirm. | Days 3 and 8; 48 h and 24 h | Reduces forced cancellations and surprise auto-releases |
| BR-ORD-19 | At 45 days from payment a forced Ops decision task is created and escalated to Admin. Funds never move automatically. Suspended while a dispute is inside its SLA. | 45 days (`BR-ORD-07`) | Makes `BR-ORD-07` operational |
| BR-ORD-20 | A dispute decision that releases funds (full or partial) requires a delivery signal or the buyer's own acknowledgment of receipt. | Rule | Keeps `BR-ORD-08` true on the dispute path |
| BR-ORD-21 | "It arrived" is a buyer confirmation. The buyer sees a confirmation dialog stating that the money goes to the seller. The tap is stored in the confirmation log with time, device hash and wording version. | Rule | Evidence for `BR-CHB-01` |
| BR-ORD-22 | Post-release refunds come only from the seller's `AVAILABLE` EUR and need the seller's confirmation on screen plus OTP. A lost chargeback is the only forced route. | Rule | Keeps `BR-WAL-04` true |
| BR-ORD-23 | Any Ops-initiated cancellation or refund outside a dispute decision needs two different Ops approvers. | 2 approvers | Four-eyes control |
| BR-ORD-24 | Release instruction retries at 1, 5, 15 minutes, then hourly for 24 h, then an Ops task. Alert if an order stays `CONFIRMED` over 15 minutes. | As stated | Handles partner outages |
| BR-ORD-25 | The order store keeps both the real and the sandbox timestamp on every event. | Rule | Makes the accelerated clock auditable |
| BR-ORD-26 | A reusable link creates an order per checkout start. An attempt order back in `CREATED` for 24 hours is closed as `EXPIRED` (reason abandoned) and hidden from seller lists. | 24 hours | Keeps seller lists clean |
| BR-ORD-27 | Chat system messages are written from the outbox after the order transition commits, once per order event and thread; a failure never rolls back the transition and is retried | Rule | Keeps escrow independent of chat availability (`BR-CHT-14`) |
| BR-ORD-28 | If the paying buyer's email differs from the verified pre-sale email on that link, the pre-sale thread stays on the link as read-only and a new order thread starts | Rule | A thread must stay one seller and one buyer (`BR-CHT-01`) |
| BR-DEM-05 | The accelerated clock affects only timers of 24 hours or longer. Shorter timers run in real time. Each accelerated day counts as a working day. | Rule | Makes the 30-minute and 30-second timers demonstrable |

## Open questions

1. **Order existence before payment.** The glossary says an order is created "when a buyer pays", but the catalog has `CREATED` and `EXPIRED`. This file treats the order as existing from link creation (single-use link) or checkout start (reusable link). Confirm.
2. **Day 45 fallback.** If Ops makes no decision after the escalation, should the buyer be refunded automatically as a fail-safe? This file says no automatic movement (safer for `BR-ORD-08`, worse for the buyer). Needs a decision.
3. **Seller-declared delivery.** Is the €100 threshold in `BR-ORD-17` right, and should seller-declared delivery ever be allowed without a photo?
4. **Release timing against `BR-ORD-06`.** The catalog says money reaches the seller in under 2 business days `[CONFIRM]`. This file assumes the wallet move `HELD → AVAILABLE` is immediate once the partner accepts the release, and only a withdrawal to the RIB takes bank time. Confirm with the partner.
5. **Carrier tracking source.** Which tracking provider or aggregator is used in the pilot `[CONFIRM]`? The sandbox simulates carrier events.
6. **Buyer cancel before day 5.** Should a buyer be able to cancel earlier if the seller agrees? Currently the seller must cancel.
7. **Thread state at `RELEASED`.** `BR-CHT-04` starts the 30-day grace at an order's "final state". `RELEASED` can still be refunded later (T-30, T-31). This file starts the grace at `RELEASED` and does not reopen a read-only thread for a post-release refund. Confirm.
8. **Order timers and thread time.** Should the sandbox accelerated clock also accelerate the 30-day thread grace and the 24-month retention for the demo (`BR-DEM-05` treats them as timers of 24 hours or longer)? This file assumes yes.
