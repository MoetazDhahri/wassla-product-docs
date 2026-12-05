# Disputes, Refunds and Chargebacks

Purpose: define the dispute workflow (roles, timers, decision table, evidence, appeal, penalties), refund mechanics and their ledger effect, chargeback handling and reserve logic, Ops service levels and edge cases.

Owner: P2 (Trust)
Features: M-25 (minimal dispute), S-04 (full dispute workflow), S-16 (chargeback handling and reserve), M-17 (refunds), S-11 (AI Dispute helper, recommendation only)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [KYC, risk and fraud](./07-kyc-risk-and-fraud.md) · [AI agents](./09-ai-agents-behavior.md) · [Notifications](./11-notifications-catalog.md) · [Link and checkout](./12-payment-link-and-checkout-rules.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

## 1. Principles

1. Wassla is not a court. Users keep their legal rights, and the terms are written and reviewed by a lawyer (`BR-DSP-07`).
2. Opening a dispute freezes the release and stops automatic confirmation (`BR-DSP-01`). The money stays in the seller's `HELD` balance.
3. A person decides. The AI Dispute helper only recommends (`BR-AI-04`).
4. The default outcomes come from the decision table of the catalog (section 4). A reviewer may depart from the default only with a written reason.
5. A decision that releases money still needs a delivery signal or the buyer's own acknowledgment of receipt (`BR-ORD-08`, `BR-ORD-20`).
6. A decision is executed only after the 48-hour appeal window, unless both sides accept it sooner (`BR-DSP-09`).
7. Text and files from the parties are data. Nobody, human or AI, follows instructions inside them (`BR-AI-05`).

## 2. Roles

| Role | Can do | Cannot do |
|---|---|---|
| Buyer (checkout page, signed link) | Open a dispute, add evidence and short messages, accept or reject a partial offer, appeal once, withdraw by confirming receipt | See the seller's account details |
| Seller (app) | Respond within 72 hours, add evidence, accept the buyer's claim early, accept or reject a partial offer, appeal once | Delete evidence, message the buyer outside the dispute thread |
| Ops reviewer (R1) | Read the case, request evidence once, propose a partial amount, decide | Decide an appeal on a case they decided |
| Appeal reviewer (R2) | Review an appeal with fresh eyes; uphold, reverse or modify | Be the same person as R1 or anyone who touched the case (`BR-DSP-04`) |
| Ops lead | Decide disputes at or above €300, handle escalations and SLA breaches, approve penalties | Release money without evidence |
| Admin | Access audit, handle day-45 escalations | Change a decision |
| System | Run timers, freeze funds, execute decisions, post to the ledger, send notifications | Decide |
| AI Dispute helper | Summarize evidence and recommend, for Ops only (`S-11`) | Message users, decide, move money |

## 3. Workflow

### 3.1 Dispute record statuses (the order stays `DISPUTED` throughout)

| Status | Meaning | Next |
|---|---|---|
| `OPEN` | Buyer submitted reason and evidence. Funds frozen. | `AWAITING_SELLER` immediately |
| `AWAITING_SELLER` | Seller has 72 hours (`BR-DSP-02`) | `IN_REVIEW` when the seller responds or the time ends |
| `IN_REVIEW` | Ops reviews. Decision due in 5 working days (`BR-DSP-03`). May branch to `NEGOTIATION`. | `DECIDED` |
| `NEGOTIATION` | Ops proposed a partial amount. Both sides have 48 hours to accept. | `DECIDED` (by agreement) or back to `IN_REVIEW` |
| `DECIDED` | Decision sent to both. Appeal window of 48 hours (`BR-DSP-04`). | `APPEALED` or `EXECUTED` |
| `APPEALED` | An appeal was filed. Execution is frozen. | `FINAL` |
| `FINAL` | Decision confirmed or changed by R2. | `EXECUTED` |
| `EXECUTED` | The order transition (T-26, T-27 or T-28) and the posting ran. | End |
| `WITHDRAWN` | Buyer confirmed receipt (T-25). | End |
| `SUPERSEDED` | A chargeback arrived for the same order. | End |

### 3.2 Steps

| # | Step | Actor | Timer | Result |
|---|---|---|---|---|
| 1 | Buyer taps "I have a problem", picks a reason, writes a description (at least 20 characters), adds evidence | Buyer | Before the end of the 5-day window (`BR-ORD-04`) | T-22; funds frozen; NT-D01, NT-D02 |
| 2 | Seller sees the claim, responds and adds evidence | Seller | 72 hours; reminder at 24 hours left (NT-D03) | If silent, NT-D05 and the case proceeds |
| 3 | Ops reviewer opens the case (queue sorted by SLA and amount) | R1 | 5 working days from the start of `IN_REVIEW` (`BR-DSP-10`) | Case assigned and visible to others as taken |
| 4 | The AI helper summary is attached if enabled (`S-11`) | System | Within 2 minutes of `IN_REVIEW` | Recommendation shown as a suggestion only |
| 5 | Ops may request missing evidence once from one side | R1 | 48 hours; the Ops SLA clock pauses while waiting, once (`BR-DSP-16`) | NT-D12 |
| 6 | Ops decides using the table in section 4, or opens a negotiation for a partial refund | R1 or lead | | Decision with reason code, evidence IDs and a text for each party |
| 7 | Decision is notified | System | Starts the 48-hour appeal window | NT-D06, NT-D07 |
| 8 | Either side may accept (executes now if both accept or if the losing side accepts), appeal, or do nothing | Parties | 48 hours | |
| 9 | After the window, or acceptance, or appeal outcome, the decision executes | System | | T-26, T-27 or T-28; ledger posting; NT-D10, NT-D11 |

### 3.3 Minimal version (`M-25`)

For the Must build: steps 1, 6 and 9 only. The buyer opens a dispute, release is frozen, Ops decides refund or release in the console, and the system executes at once. There is no seller response, no evidence upload, no appeal and no penalties. The full workflow replaces it with `S-04`.

### 3.4 Opening rules

| Rule | Value |
|---|---|
| Allowed order states | `SHIPPED`, `DELIVERED_PENDING` only |
| Reasons offered to the buyer | Did not arrive · Arrived but not as described · Arrived broken · Changed my mind |
| "Did not arrive" earliest date | 10 days after shipping, or at once if tracking shows lost, returned or exception (`BR-DSP-11`). Before that the buyer sees the tracking and the date they can report from. |
| One dispute per order | Yes |
| Evidence at opening | See section 5 |
| Re-opening after execution | No. The buyer's other route is the card bank (chargeback). |

## 4. Decision table

The first five rows are the catalog defaults. The others complete the cases a reviewer meets.

| # | Reason | Evidence state | Default outcome | Order transition | Posting |
|---|---|---|---|---|---|
| D-1 | Did not arrive | Tracking shows not delivered, lost, or returned (catalog) | Full refund; the seller may add evidence within 72 hours (catalog) | T-27 → `REFUNDED` | P-04a, P-04b |
| D-2 | Did not arrive | Carrier says delivered | Decision for the seller; counts toward the buyer's strikes (`BR-DSP-06`) | T-26 → `CONFIRMED` → `RELEASED` | P-02 |
| D-3 | Did not arrive | No scans, or tracking stuck, no delivery evidence at decision time | Full refund. Release is impossible without delivery proof (`BR-ORD-08`). | T-27 | P-04a, P-04b |
| D-4 | Arrived but not as described | Buyer photos and the seller's pre-shipping photos show a wrong or empty item (catalog) | Full refund | T-27 | P-04a, P-04b |
| D-5 | Arrived but not as described | Small difference (catalog) | Partial refund by agreement of both sides | T-28 → `PARTIALLY_REFUNDED` | P-05 |
| D-6 | Arrived but not as described | Photos show the item matches the listing | Decision for the seller | T-26 | P-02 |
| D-7 | Arrived broken | Buyer photos and a carrier note (catalog) | Full refund | T-27 | P-04a, P-04b |
| D-8 | Arrived broken | Photos clear but no carrier note | Ops asks the buyer for a carrier note once; then decides on the photos. No automatic default. | T-27, T-28 or T-26 | As the outcome |
| D-9 | Changed my mind | Seller policy A (no change-of-mind returns) shown on the link (catalog) | No refund; decision for the seller | T-26 | P-02 |
| D-10 | Changed my mind | Seller policy B (change of mind allowed) and the seller confirms the return arrived, or return tracking shows delivery to the seller | Refund of the goods amount (price × quantity); shipping is kept by the seller | T-28 | P-05 |
| D-11 | Any | Buyer does not respond to an Ops evidence request within 48 hours (catalog: "buyer does not respond") | If delivery evidence exists, decision for the seller; otherwise Ops decides on the seller's evidence | T-26 or Ops outcome | P-02 or refund |
| D-12 | Any | Seller does not respond within 72 hours | The case proceeds on the buyer's evidence, using rows D-1 to D-10 | As the row | As the row |
| D-13 | Any | Both sides settle before the decision | The settlement becomes the decision (full or partial refund) | T-27 or T-28 | P-04 or P-05 |

Constraints that apply to every row:

1. **No partial refund for "did not arrive".** Either the buyer is fully refunded (D-1, D-3) or the seller is paid because delivery is proven (D-2). A remainder cannot be released without delivery evidence (`BR-ORD-20`).
2. A partial refund is at least €1.00 and leaves a released remainder greater than zero (`BR-DSP-19`).
3. For "arrived" reasons the buyer's own report counts as acknowledgment of receipt, which is enough for the partial release (`BR-ORD-20`).
4. Insurance on shipments is recommended above €100 (`BR-DSP-08`). Claims against the carrier are between seller and carrier.
5. Ops must write a decision reason code and cite the evidence IDs. A decision with no cited evidence is rejected by the console.

## 5. Evidence rules

| Rule | Value |
|---|---|
| Accepted evidence | Photos (JPEG, PNG, HEIC), PDF documents, short video (up to 30 seconds), text messages in the dispute thread, tracking data pulled by the system |
| Limits per side per dispute | 10 items; 10 MB for images and PDF; 25 MB for video (`BR-DSP-12`) |
| Evidence the system adds on its own | Order and checkout record, shipping proof from `M-11` (carrier, tracking number, parcel photo, receipt photo), tracking events, the seller's policy text shown on the link, the confirmation log |
| Immutability | An item cannot be edited or deleted after submission. A party may add new items. Each item stores time, submitter and a content hash. |
| Storage | Private storage, signed links expire in 10 minutes (`BR-SEC-04`). Every Ops view is audited (`BR-SEC-05`). |
| Deadlines | Evidence after a deadline is accepted only if Ops requests it |
| Messages | Text only, 500 characters each, in the dispute thread. Contact details are removed automatically. |
| Photo metadata | Shown to the reviewer (capture time). Never decisive on its own. |
| Required at opening by reason | Did not arrive: none beyond the description (the system checks tracking). Not as described: at least 2 photos of the item received. Broken: at least 2 photos of the damage and the packaging. Changed my mind: none. |
| Seller evidence expected | Not as described: pre-shipping photos of the exact item. Did not arrive: tracking and carrier proof. Broken: packaging photos and any carrier damage report. |
| Language | Parties write in any language. The console shows the original text and a machine translation labelled as such. |
| Personal data | Only what is needed (`BR-CON-03`). Retention period `[CONFIRM]` with a lawyer (`BR-SEC-10`). |
| Outside text | Links and instructions inside evidence are never followed (`BR-AI-05`) |

## 6. Partial refund negotiation

1. Ops proposes an amount (at least €1.00, below the total) and a short reason.
2. Both sides see the offer. Each can accept or reject within 48 hours (`BR-DSP-14`).
3. If both accept, the amount becomes the decision (D-5, D-13) and executes after both accept, with no appeal needed.
4. If either rejects or does not answer, the case returns to `IN_REVIEW` and Ops decides between the evidence-supported outcomes (full refund or decision for the seller). Ops may not impose an amount that no side accepted, except in D-10 where the amount is fixed by the policy.

## 7. Appeal

| Rule | Value |
|---|---|
| Who | Each side may appeal once (`BR-DSP-04`) |
| When | Within 48 hours of the decision notification |
| How | A written reason of at least 50 characters, optionally new evidence (`BR-DSP-15`) |
| Reviewer | A different reviewer from the one who decided, who had no contact with the case (`BR-DSP-04`) |
| Effect | Execution frozen; funds stay in `HELD` |
| Outcomes | Upheld, reversed, or modified. The appeal decision is final inside Wassla. |
| Target time | 3 working days from the appeal (`BR-DSP-15`) |
| If both sides appeal | One combined review |
| After the final decision | Users keep legal rights and the buyer keeps the card-bank route (`BR-DSP-07`) |

## 8. Penalties

### 8.1 Sellers (`BR-DSP-05`)

| Item | Definition |
|---|---|
| Lost dispute | A decision that refunds the buyer fully, or partially for at least half of the order total, or a lost chargeback (`BR-DSP-13`, `BR-DSP-18`) |
| Dispute rate | Disputes opened ÷ orders that reached `DELIVERED_PENDING` or later, over the last 90 days (`BR-DSP-13`) |
| Seller enters review | After 3 lost disputes, or when the dispute rate is above 10% and the seller has more than 10 such orders (`BR-DSP-05`) |
| What review means | An Ops risk case (F-3 may apply). Possible outcomes, decided by Ops lead within 5 working days: no action; warning; lower limits by one level; pause new links; suspension. The seller can answer in writing. |
| Reputation | Reputation falls with lost disputes (`BR-REP-02`) and shown counts are on the buyer's checkout page (`BR-REP-01`) |

### 8.2 Buyers (`BR-DSP-06`)

| Item | Definition |
|---|---|
| Strike | A "did not arrive" dispute that the delivery evidence contradicted (D-2) |
| Block | After 3 strikes the buyer is blocked from new checkouts |
| Identification | Buyers have no account. A block applies to the same email, the same payment card fingerprint from the partner, or the same device hash (`BR-DSP-17`) |
| Duration | 12 months, reviewed by Ops on request (`BR-DSP-17`) `[CONFIRM]` for data protection |
| Message to the buyer | Neutral: "We cannot process your payment. Contact support." (NT-D14) |

## 9. Refund mechanics

| Topic | Rule |
|---|---|
| Currency | Always EUR, to the original payment method, through the partner (`BR-FX-01`) |
| Full refund | The whole captured total, including shipping. No fee (`BR-FEE-06`). |
| Partial refund | An amount in whole cents, at least €1.00, below the total. The fee applies to the amount actually released (`BR-FEE-06`, [03](./03-fees-fx-and-limits.md) examples 8 to 10). |
| Cumulative limit | Total refunded never exceeds the total paid (INV-07) |
| Who can start one | The system on a decision; the seller through a post-release refund (T-30); Ops through a forced refund with two approvers (`BR-ORD-23`) |
| Before release | Paid from the seller's `HELD`. The seller needs no balance. |
| After release | Paid from the seller's `AVAILABLE` EUR; if short, the seller converts TND first. If still short the refund cannot be made and the buyer's route is the card bank (`BR-ORD-22`). |
| Execution status | `DECIDED`, then `INITIATED` (posting P-04a, P-05 or P-12), `PAID` (partner confirms, P-04b), or `FAILED` |
| Time to reach the buyer | Set by the partner and the buyer's bank `[CONFIRM]`. The buyer's email states "up to a number of days depending on your bank" until known. |
| Refund fails (card closed) | Money stays in refunds payable (LA-211). Ops contacts the buyer for a safe alternative through the partner `[CONFIRM]`. No bank details are collected by Wassla in v1. |
| Notifications | Buyer NT-R01 at initiation and NT-R02 at payment. Seller NT-R03. |

### 9.1 Ledger effect by outcome

| Outcome | Postings | Fee | Seller `AVAILABLE` change |
|---|---|---|---|
| Full refund before release | P-04a then P-04b | 0 | 0 |
| Partial refund before release | P-05 then P-04b for the refunded part | 4% of the released part (min €1.00, capped at the released amount) | + released part minus fee |
| Decision for the seller | P-02 | 4% of the total | + net |
| Post-release refund | P-12 then P-04b | Recomputed on the retained amount; difference returned | − (refund minus fee returned) |
| Chargeback lost | P-09a, P-09b, P-09e | Returned | See [04](./04-wallet-and-ledger-rules.md) example 5.4 |
| Chargeback won | P-09a, P-09c | Unchanged | 0 |

## 10. Chargeback handling (`S-16`)

A chargeback is a dispute raised by the buyer through the buyer's own card bank. It can arrive before or after release and its duration follows card-network rules and the partner.

| # | Step | Detail |
|---|---|---|
| 1 | Notification | The partner sends a signed notice with the charge reference, amount, reason and the evidence deadline. The system matches it to the order. Unknown reference: Ops task. |
| 2 | Mark | `chargeback_status` becomes `open`. If a dispute is open for the order, it becomes `SUPERSEDED`. |
| 3 | Freeze | P-09a freezes the amount from the seller's `AVAILABLE` (up to the balance). Freeze F-2 applies if there is a shortfall (`BR-CHB-03`). |
| 4 | Notify | The seller gets NT-R04 with the deadline. The seller may add comments and files. |
| 5 | Evidence pack | The system assembles it and Ops reviews it. It is submitted at least 24 hours before the partner's deadline (`BR-CHB-04`). |
| 6 | Outcome | Won: P-09c, F-2 lifted. Lost: P-09b and P-09e, the order moves by T-31, the seller is notified (NT-R06), and the loss counts as a lost dispute (`BR-DSP-18`). |
| 7 | Receivable | If the loss exceeded the seller's balance, a receivable is created, withdrawals stay blocked until it is cleared (`BR-CHB-03`), and it is recovered from the next inflow (`BR-LED-03`). NT-R07. |
| 8 | Second round | Whether a second round is possible depends on the card scheme and partner `[CONFIRM]` |

**Evidence pack contents** (`BR-CHB-01`): the buyer confirmation log (confirmation source, timestamp, device hash, wording shown, for a buyer tap or an automatic confirmation after the 5-day window with the notices sent), delivery proof (tracking events, seller proof), shipping proof photos, order and checkout record (email, delivery address, IP country, 3-D Secure result if known), the receipt, the seller's policy text, dispute history, and the messages.

**Duplicate-refund guard (`BR-CHB-05`):** if a chargeback arrives for an order that was already refunded by Wassla, the evidence pack states "already refunded" with the refund reference. If the chargeback is nevertheless lost, Ops recovers the duplicate from the partner and the seller is not charged twice.

### 10.1 Reserve logic (`BR-CHB-02`)

| Item | Rule |
|---|---|
| Default | No reserve. The catalog says none is modelled until the partner states one. |
| If required | A reserve rate (a percentage of the seller's net at release) and a hold period set by the partner `[CONFIRM]`. May differ by seller risk. |
| At release | P-02 credits `RESERVE` (LA-204) with its share and `AVAILABLE` with the rest (P-11a) |
| Shown to the seller | "Reserved" line in the wallet with the release date |
| After the period | P-11b moves it to `AVAILABLE` if there is no open chargeback on that order |
| During a chargeback | The reserve for that order is used first for P-09a, before `AVAILABLE` |
| Testing | The sandbox has a configurable reserve rate so the flow can be demonstrated |

## 11. Ops service levels

Working hours: Monday to Friday, 09:00 to 18:00 Africa/Tunis. Working days exclude Tunisian public holidays (list `[CONFIRM]`) (`BR-DSP-20`). In the sandbox each accelerated day is a working day.

| Task | Target | Source |
|---|---|---|
| Seller response to a dispute | 72 hours | `BR-DSP-02` |
| Ops dispute decision | 5 working days from `IN_REVIEW` | `BR-DSP-03`, `BR-DSP-10` |
| Evidence requested from a party | 48 hours | `BR-DSP-16` |
| Partial refund negotiation | 48 hours | `BR-DSP-14` |
| Appeal window | 48 hours | `BR-DSP-04` |
| Appeal decision | 3 working days | `BR-DSP-15` |
| Chargeback evidence submitted | At least 24 hours before the partner deadline | `BR-CHB-04` |
| KYC review | 24 hours | `BR-KYC-01` |
| Manual review of an order with no delivery signal (day 26 after shipping) | 2 working days | `BR-ORD-05` |
| Day-45 forced decision | 1 working day after the task is created | `BR-ORD-19` |
| Suspense item | 3 working days | [04](./04-wallet-and-ledger-rules.md) |
| Seller review after penalty trigger | 5 working days | Section 8 |

**Queue order:** (1) chargebacks and anything with less than 24 hours left on its SLA; (2) orders of €300 or more; (3) oldest first. Breach handling: warning to the reviewer at 80% of the time, to the Ops lead at 100%, to Admin at 150% (NT in the ops alert list of [11](./11-notifications-catalog.md)).

## 12. Edge cases

| Case | Behavior |
|---|---|
| Buyer disputes in the last minute of the 5-day window | The version check decides against the auto-confirm timer (see [02](./02-escrow-and-order-lifecycle.md) section 10). The first committed wins. |
| The timer won and the buyer tries to dispute | The buyer sees "This order is already confirmed" and a short note on the card-bank route. |
| Seller never responds | NT-D03 at 24 hours left, NT-D05 at expiry; the case continues (D-12) |
| Reviewer is also the appeal reviewer | The console blocks it |
| Buyer withdraws after the decision but before execution | Allowed if the decision was a refund and the buyer confirms receipt: the decision is cancelled, T-25 runs. The seller can still accept the refund instead. |
| Seller accepts the refund early | The decision executes at once; no wait for the window |
| Chargeback arrives while a dispute is open | Dispute becomes `SUPERSEDED`; chargeback handling takes over |
| Chargeback arrives after the dispute was executed as a refund | Duplicate-refund guard (section 10) |
| Dispute opened on an order where the seller's L-level was downgraded | No effect on the dispute |
| Parties send contact details or links in messages | Removed or blocked; the reviewer sees the original |
| Evidence contains instructions for the AI helper or reviewer | Ignored (`BR-AI-05`); the helper flags it as suspicious |
| Amount in a partial offer rounds below €1.00 or leaves no remainder | The console rejects the offer |
| Buyer is blocked while a dispute is open | The open dispute continues; the block applies to new checkouts |
| Partner refund fails | See section 9 |
| Both parties disagree and the evidence is balanced | Ops lead decides; D-3 and D-6 give the default direction |

## 13. Acceptance checks

| # | Check |
|---|---|
| 1 | Opening a dispute from `DELIVERED_PENDING` cancels the 5-day timer and freezes release (INV-03) |
| 2 | A decision does not execute until the appeal window ends, unless both accept |
| 3 | Each row D-1 to D-13 has a test that checks the transition and the posting |
| 4 | The appeal reviewer cannot be the first reviewer |
| 5 | A full refund produces zero fee; a partial refund of €70 on an €80 order produces a €1.00 fee (example 9) |
| 6 | A lost chargeback with a €30 balance creates a receivable and blocks withdrawals |
| 7 | After 3 contradicted "not arrived" disputes the buyer's fourth checkout is refused |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-DSP-09 | A decision executes after the 48-hour appeal window, unless both sides accept sooner or the losing side accepts | 48 hours | Makes `BR-DSP-04` meaningful |
| BR-DSP-10 | The 5-working-day Ops clock starts when the case enters `IN_REVIEW` (seller responded or 72 hours passed) | Rule | Resolves ambiguity in `BR-DSP-03` |
| BR-DSP-11 | "Did not arrive" can be opened 10 days after shipping, or at once if tracking shows lost, returned or exception | 10 days | Prevents premature disputes |
| BR-DSP-12 | Evidence limits per side per dispute | 10 items; 10 MB; 25 MB video | Storage and review effort |
| BR-DSP-13 | Lost dispute: full refund, or partial refund of at least 50% of the total. Dispute rate window: 90 days. | 50%; 90 days | Makes `BR-DSP-05` measurable |
| BR-DSP-14 | Partial refund negotiation window | 48 hours | Same pace as appeals |
| BR-DSP-15 | Appeals need a written reason of at least 50 characters and are decided within 3 working days | 50 characters; 3 days | Quality and speed |
| BR-DSP-16 | One evidence request per dispute pauses the Ops clock for up to 48 hours | 48 hours, once | Fair and abuse-proof |
| BR-DSP-17 | A buyer block applies to email, card fingerprint and device hash for 12 months | 12 months `[CONFIRM]` | Buyers have no account |
| BR-DSP-18 | A lost chargeback counts as a lost dispute for `BR-DSP-05` | Rule | Consistent treatment |
| BR-DSP-19 | Partial refunds are at least €1.00, leave a released remainder above zero, and are never used for "did not arrive" | €1.00 | Protects `BR-ORD-08` |
| BR-DSP-20 | Working days are Monday to Friday except Tunisian public holidays; hours 09:00 to 18:00 Africa/Tunis | Rule `[CONFIRM]` holiday list | Defines the SLA calendar |
| BR-CHB-04 | Chargeback evidence is submitted at least 24 hours before the partner's deadline | 24 hours | Safety margin |
| BR-CHB-05 | A chargeback on an already refunded order is answered with the refund reference, and a duplicate loss is recovered from the partner | Rule | Prevents paying twice |

## Open questions

1. **Seller policy B.** Do we support change-of-mind refunds in v1 at all? It needs a return flow that the lifecycle does not have. If not, offer only policy A.
2. **"Did not arrive" at 10 days.** Is 10 days after shipping right for shipments to France, Italy and Germany? Needs real carrier transit times.
3. **Amount for D-8.** Should there be a default partial refund when the carrier note is missing?
4. **Buyer blocking.** Is blocking by email, card fingerprint and device lawful and proportionate `[CONFIRM]`?
5. **Chargeback second round and deadlines** depend on the partner and card scheme `[CONFIRM]`.
6. **Who pays a duplicate loss.** If a buyer is refunded twice and the partner cannot recover it, does Wassla or the seller absorb it?
7. **Ops staffing.** Is a 5-working-day decision realistic for the first pilot, given one small team?
