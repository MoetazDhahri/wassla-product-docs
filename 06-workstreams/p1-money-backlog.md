# P1 Money: backlog

Purpose: the ordered, testable ticket list for the Money workstream (escrow, order state machine, ledger, partner adapter, payouts, refunds, wallet, chargebacks, cards).

Owner: P1
Related: [Dependency map](00-dependency-map.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [P2 backlog](p2-trust-backlog.md) · [P3 backlog](p3-experience-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md)

## How to read this backlog

- **Ticket fields:** ID, title, feature IDs (from the MoSCoW file), description, acceptance criteria, dependencies (ticket IDs), size, reviewer, and the documents to read.
- **Sizes (ticket level, slices of a feature):** S ≈ 0.5 day, M ≈ 1 day, L ≈ 2.5 days of one person. A ticket larger than L must be split. Calibration: these values make the P1 Must tickets add up to about 30 person-days, which matches the load table in `03-team-and-work-split.md`.
- **Reviewer:** the paired person. P1 and P2 review each other (money and security).
- **Doc codes** (such as `BL02` or `AR06`) are defined in the [doc key](00-dependency-map.md#doc-key) of the dependency map. `BR-` IDs are in the rules catalog.
- **Definition of Done** for every ticket is the team Definition of Done in `03-team-and-work-split.md` section 5. Acceptance criteria below are the ticket-specific part.
- **Money rule for every ticket that touches an amount:** integer minor units, balanced posting, idempotent request, immutable event. This is not repeated in each ticket.
- **Milestone windows** (assuming 20 working days, see the dependency map): M0 days 1–2, M1 days 3–7, M2 days 8–12, M3 days 13–16, M4 days 17–18, M5 days 19–20.

## Feature coverage check

| Feature | Tickets |
|---|---|
| M-07 (API side) | P1-005, P1-010 |
| M-08 | P1-011 |
| M-09 | P1-012 |
| M-10 | P1-002, P1-009, P1-013, P1-022, P1-023, P1-024, P1-034 |
| M-12 (rules) | P1-014, P1-015 |
| M-13 | P1-016, P1-022, P1-023, P1-024, P1-029 |
| M-16 | P1-028 |
| M-17 | P1-026, P1-027 |
| M-23 | P1-003, P1-004, P1-018, P1-036 |
| M-24 | P1-008, P1-017, P1-020 |
| M-26 (backend flag) | P1-019 |
| M-27 | P1-001, P1-006, P1-007, P1-032, P1-033 |
| S-08 | P1-038 to P1-045, P1-048, P1-049 |
| S-16 | P1-046, P1-047 |
| C-01 | P1-050 to P1-055 |
| C-04 | P1-056 |
| C-13 | P1-057 |
| Cross-cutting | P1-021, P1-030, P1-031, P1-035, P1-037, P1-058 to P1-064 |

---

## M0 Foundations (days 1–2)

### P1-001 · Domain package skeleton and money type
Features: M-27 · Size S · Reviewer P2 · Deps: none · Read: BL00 §Units, AR02, ADR-006
Create `packages/domain` with the money type (integer minor units, currency EUR or TND) and the shared type files other workstreams import. Cents and millimes only; no floating point anywhere.
Acceptance criteria:
- Adding, subtracting and comparing two amounts of different currencies is rejected with a typed error.
- A property test shows that for any pair of amounts, add then subtract returns the original value.
- The package builds in CI and is importable from `apps/api` and `apps/mobile`.
- The README rule "no floating point" is enforced by a lint rule that fails the build on a decimal money type.

### P1-002 · Order state table draft
Features: M-10 · Size S · Reviewer P2 · Deps: P1-001 · Read: BL02, ADR-007
Write the first version of the transition table for all 12 states in `BR-ORD` (section A), with the guard and the event name for each transition. Review it with P2, P3 and P4 so everyone shares the same names.
Acceptance criteria:
- Every state listed in the catalog appears at least once in the table; terminal states are marked.
- Each transition names its trigger (user action, timer, partner webhook or ops decision) and the event it writes.
- A unit test fails if a transition is added without a guard and an event name.
- The table is published to the team and referenced by the OpenAPI order status enum (P1-005).

### P1-003 · Sandbox adapter stub
Features: M-23 · Size S · Reviewer P2 · Deps: P1-001 · Read: BL00 §G, AR06, ADR-009
Define the adapter interface (create charge, get status, release or payout, refund) and a stub that returns canned success answers, so P3 and P4 can run flows by day 2.
Acceptance criteria:
- The interface lists the four core operations and nothing partner-specific leaks into callers.
- The stub answers each operation in under 200 ms with a deterministic result.
- A contract test runs against the stub and will later run against the full sandbox (P1-011).
- Swapping the stub for another implementation needs no change in `orders` or `ledger` modules.

### P1-004 · Injectable clock
Features: M-23 · Size S · Reviewer P2 · Deps: P1-001 · Read: BL00 §M (`BR-DEM-02`), AR02
Provide one clock service used by every timer, with two modes: real time and accelerated time (1 minute equals 1 day, `BR-DEM-02`).
Acceptance criteria:
- No module reads the system time directly; a lint rule or review checklist item enforces this.
- In accelerated mode, advancing 5 real minutes advances 5 simulated days.
- The clock mode is part of the environment configuration and is shown in the sandbox banner text (P3-005).
- Switching mode does not alter the stored UTC timestamps of past events.

### P1-005 · OpenAPI v0 entries for orders and checkout
Features: M-07, M-30 · Size S · Reviewer P2 · Deps: P2-003 · Read: AR05, TW §3
Add the order lifecycle and public checkout endpoints, the order status enum and the error shape to the OpenAPI file, so the mock server serves them on day 2.
Acceptance criteria:
- Every state-changing endpoint declares the idempotency header (`BR-SEC-08`).
- The status enum matches the state table of P1-002 exactly.
- The mock server returns an example for each order state.
- P3 confirms in writing that the checkout page can be built from the contract.

---

## M1 Thin slice (days 3–7)

### P1-006 · Ledger schema and chart of accounts
Features: M-27 · Size M · Reviewer P2 · Deps: P1-001, P2-007 · Read: BL04, AR04, ADR-006
Create the append-only posting tables and the chart of accounts: escrow pool, seller HELD, seller AVAILABLE, seller PENDING_OUT, fee revenue, refunds, partner clearing, in EUR and TND.
Acceptance criteria:
- A posting whose debits and credits do not sum to zero per currency is refused by the database, not only by code.
- Update and delete statements on postings fail at the database level.
- Account balances are derived from postings; no stored balance column is the source of truth.
- Seed accounts exist for every sub-balance named in `BR-WAL-02`.

### P1-007 · Idempotency-key handling
Features: M-27 · Size M · Reviewer P2 · Deps: P1-001, P2-003 · Read: AR02, AR05, ADR-008
Store the key with the request fingerprint and the response, so a repeated state-changing request returns the first result and performs nothing twice (`BR-SEC-08`).
Acceptance criteria:
- Sending the same pay request twice with one key creates one payment and returns the same response body.
- Reusing a key with a different payload returns a conflict error.
- A missing key on a state-changing POST returns a validation error.
- Keys expire after a documented retention period without affecting open orders.

### P1-008 · Outbox and event publisher
Features: M-24, M-27 · Size M · Reviewer P2 · Deps: P1-006, P2-007 · Read: AR02, AR05, ADR-008
Write events to the outbox in the same transaction as the state change, and publish them through BullMQ to consumers (notifications, books, passport).
Acceptance criteria:
- A forced failure after the state change but before publishing still results in the event being published once after recovery.
- A rolled-back transaction leaves no event behind.
- Consumers can replay events from a given position.
- Publisher lag is exposed as a metric for the alert in P2-028.

### P1-009 · Order creation and persistence with optimistic locking
Features: M-10 · Size M · Reviewer P2 · Deps: P1-002, P1-006, P1-007 · Read: BL02, BL12, AR04
Create the order when a buyer starts payment on a link, persist the state with a version number, and apply transitions through one function that checks the table.
Acceptance criteria:
- Two concurrent transitions on the same order result in exactly one success and one conflict error.
- An illegal transition (for example `CREATED` directly to `RELEASED`) is refused and writes no event.
- Order total equals price × quantity + shipping (`BR-ORD-10`) in cents.
- One successful payment creates one order (`BR-ORD-13`).

### P1-010 · Checkout API (public, no account)
Features: M-07 · Size M · Reviewer P2 · Deps: P1-009, P4-007, P2-004 · Read: BL12, AR05
Serve the public endpoints the buyer page needs: link terms, seller trust info, start payment, order tracking by secret token.
Acceptance criteria:
- A buyer with no account can load an active link and see the exact total in EUR.
- The seller's verification level and completed orders count are returned (`BR-REP-01`).
- An expired or already-used link returns a clear status, not a server error.
- The tracking token cannot be guessed (at least 128 bits of randomness) and reveals only that order.

### P1-011 · Sandbox hosted card payment and outcomes
Features: M-08 · Size M · Reviewer P2 · Deps: P1-003, P1-010 · Read: BL12, AR06, ADR-009, BR-SEC-02
Replace the stub charge with the sandbox hosted payment page flow: redirect, success, failure, cancel and 3-D Secure simulation. Wassla never receives card numbers (`BR-SEC-02`).
Acceptance criteria:
- Test cards for success, decline and 3-D Secure challenge each lead to the correct order state.
- No request or log line in `apps/api` contains a card number or security code.
- A buyer who abandons payment returns the order to `CREATED` after 30 minutes (`BR-ORD-02`, ticket P1-013).
- The sandbox page shows the simulation banner.

### P1-012 · Escrow hold posting to PAID_HELD
Features: M-09, M-27 · Size L · Reviewer P2 · Deps: P1-006, P1-008, P1-011 · Read: BL02, BL04
On the partner's confirmation of a captured payment, move the order to `PAID_HELD` and post the amount into the escrow pool and the seller's HELD sub-balance in one balanced posting.
Acceptance criteria:
- A €80 payment produces `PAID_HELD`, a posting of 8,000 cents, and the events `order.paid` and `order.held` (AT2).
- A duplicate partner webhook for the same charge changes nothing.
- The seller's AVAILABLE balance is unchanged until release (`BR-ORD-08`).
- The buyer is shown exactly the total (`BR-FEE-02`) and no fee line.

### P1-013 · Payment-start timeout and link expiry timers
Features: M-10 · Size M · Reviewer P2 · Deps: P1-009, P1-004, P4-007 · Read: BL02, AR02
Schedule delayed jobs for `BR-ORD-01` (link expires after 7 days) and `BR-ORD-02` (30 minutes), with a periodic reconciler that catches missed jobs.
Acceptance criteria:
- On the accelerated clock a link created and left alone moves to `EXPIRED` after 7 simulated days (`BR-ORD-01`).
- An order in `AWAITING_PAYMENT` for 30 simulated minutes returns to `CREATED` (`BR-ORD-02`).
- Killing the worker process and restarting it still fires the due timer exactly once.
- Each timer firing writes an event naming the timer.

### P1-014 · Shipped transition with proof check
Features: M-10, M-12 · Size S · Reviewer P2 · Deps: P1-009, P4-009 · Read: BL02, BL12
Allow `PAID_HELD` to `SHIPPED` only when the shipping proof exists: carrier, tracking number, parcel photo and receipt photo (`BR-ORD-11`).
Acceptance criteria:
- A ship request missing any of the four items is refused with a message key naming the missing item.
- A successful ship writes `order.shipped` and notifies the buyer through the P4 event consumer.
- Only the order's seller can ship it.
- The shipping timers of P1-022 start from this event.

### P1-015 · Delivery signals
Features: M-12 · Size M · Reviewer P2 · Deps: P1-014, P4-009 · Read: BL02, BL12 (`BR-ORD-09`)
Handle the three delivery signals: carrier says delivered, buyer taps "It arrived", seller declares proof of delivery. Each moves `SHIPPED` to `DELIVERED_PENDING` or confirms directly when the buyer acts.
Acceptance criteria:
- A carrier "delivered" signal moves the order to `DELIVERED_PENDING` and starts the 5-day window (`BR-ORD-04`).
- The buyer's "It arrived" moves it to `CONFIRMED` without waiting.
- A seller declaration notifies the buyer and starts the same 5-day window; it never confirms by itself.
- A signal arriving twice, or after a dispute opened, changes nothing and logs an ignored-signal event.

### P1-016 · Confirmation and release posting
Features: M-13, M-27 · Size L · Reviewer P2 · Deps: P1-012, P1-015, P4-001, P4-002 · Read: BL02, BL03, BL04 (`BR-WAL-03`, `BR-FEE-08`)
On `CONFIRMED`, calculate the fee with `computeFee`, quote the rate if the seller chose TND, then post `HELD` to `AVAILABLE` for the net amount and the fee to revenue in one balanced posting, and move the order to `RELEASED`.
Acceptance criteria:
- €80 order: fee €3.20, seller receives exactly €76.80, escrow pool decreases by €80 (AT4, AT12).
- If the seller's currency is TND, the rate used is the partner's rate on the release day and is stored on the posting (`BR-FX-03`).
- The release is refused with a typed error unless the order is `CONFIRMED` (`BR-ORD-08`).
- The `order.released` event carries amounts, rate, fee and evidence grade 3 data for Books and Passport.

### P1-017 · Immutable order event log enforcement
Features: M-24 · Size S · Reviewer P2 · Deps: P1-008 · Read: BL02, AR04, ADR-007
Make the order events table append-only with a sequence per order and enforce it in the database.
Acceptance criteria:
- Update and delete on events fail at the database level.
- Events for an order are strictly ordered with no gaps in the sequence.
- Each event stores actor type (user, buyer, timer, partner, ops), timestamp in UTC and a reason.
- The order timeline endpoint used by P2 and P3 returns the events in order.

### P1-018 · Inbound partner webhook verification
Features: M-23 · Size S · Reviewer P2 · Deps: P1-003, P2-005 · Read: AR06, BL00 (`BR-SEC-09`)
Verify signature and timestamp on every partner webhook, reject old or replayed messages, and map them to adapter events.
Acceptance criteria:
- A message with a wrong signature is rejected and audited.
- A message older than 5 minutes is rejected (`BR-SEC-09`).
- A replayed valid message is accepted once and ignored afterwards.
- Verification keys come from the secret store set up by P2.

### P1-019 · Simulation flag in the API
Features: M-26 · Size S · Reviewer P2 · Deps: P2-018 · Read: BL00 §M, ADR-020
Expose the environment name and the simulation flag on a public endpoint and in every response header, so every client can show the banner.
Acceptance criteria:
- The sandbox and staging environments return "simulation: true"; local does too.
- The flag cannot be turned off by a client request.
- A test fails if any environment other than a future production returns false.
- P3's banner reads this flag (P3-005, P3-019).

### P1-020 · Domain events for downstream consumers
Features: M-24 · Size S · Reviewer P2 · Deps: P1-008, P1-016 · Read: AR05, TW §3
Publish the documented event set with stable names and payloads: `order.paid`, `order.held`, `order.shipped`, `order.delivered`, `order.confirmed`, `order.released`, `order.refunded`, `order.disputed`.
Acceptance criteria:
- Payload fields are listed in the OpenAPI event section and validated by a schema test.
- `order.released` is consumed by a test subscriber standing in for P4 Books and Passport.
- Adding a field is backward compatible; removing one fails the contract test.
- Events contain no personal data beyond IDs (`BR-SEC-06`).

### P1-021 · Thin-slice automated end-to-end test
Features: cross-cutting · Size M · Reviewer P2 · Deps: P1-016, P4-001 · Read: AR10, DM2
Automate AT2 and AT4 at API level: link, pay, held, ship, confirm, release, with ledger and event assertions.
Acceptance criteria:
- The test runs in CI in under 5 minutes against the sandbox adapter.
- It asserts the ledger sums to zero and the final seller balance of €76.80.
- It runs on every pull request touching `orders`, `ledger` or `payments`.
- A failing run blocks merge.

---

## M2 Complete Musts (days 8–12)

### P1-022 · Shipping deadline timers
Features: M-10, M-13 · Size M · Reviewer P2 · Deps: P1-013, P1-014 · Read: BL02 (`BR-ORD-03`)
After payment is held, run the shipping deadlines: seller reminder, buyer may cancel after 5 days, automatic cancellation and refund after 10 days.
Acceptance criteria:
- On the accelerated clock, an order not shipped for 5 simulated days lets the buyer cancel; for 10 days it is cancelled and fully refunded (AT6).
- The refund posting returns the full total; no fee is charged (`BR-FEE-06`).
- Shipping the order on day 9 stops the 10-day timer.
- Each step writes an event and triggers the matching notification event.

### P1-023 · Delivery-side timers
Features: M-13 · Size M · Reviewer P2 · Deps: P1-015, P1-004 · Read: BL02 (`BR-ORD-04`, `BR-ORD-05`)
Run the 5-day confirmation window with automatic confirmation and release, and the 21-day no-delivery-signal path to a buyer question and then manual review after 5 more days.
Acceptance criteria:
- After `DELIVERED_PENDING` and 5 simulated days with no buyer action, the order is confirmed and released (AT6).
- After 21 days from shipping with no signal, the buyer is asked; with no reply, no money moves and the order is queued for Ops after 5 more days (`BR-ORD-05`).
- A dispute opened at any point before release cancels the pending timer (`BR-DSP-01`).
- Timers survive a restart and never fire twice.

### P1-024 · Maximum hold cap and reconciler
Features: M-10, M-13 · Size M · Reviewer P2 · Deps: P1-022, P1-023 · Read: BL02, BL13 (`BR-ORD-07`)
Enforce the 45-day cap on funds held without a human decision and run a periodic reconciler that repairs any timer lost by the queue.
Acceptance criteria:
- An order held 45 simulated days without decision appears in the Ops queue flagged "cap reached"; no automatic release or refund happens (`BR-ORD-07`).
- The reconciler finds and fires an overdue timer within 1 simulated hour.
- The reconciler is idempotent: running it twice produces one effect.
- Cap handling is documented as `[CONFIRM]` pending the partner's rule.

### P1-025 · Dispute freeze integration
Features: M-25, M-10 · Size S · Reviewer P2 · Deps: P2-023, P1-009 · Read: BL06 (`BR-DSP-01`)
When P2 reports an opened dispute, move the order to `DISPUTED` and block release and automatic release; accept the decision outcome back as refund or release.
Acceptance criteria:
- A dispute from `DELIVERED_PENDING` or `SHIPPED` stops every pending release timer.
- Release and payout attempts on a `DISPUTED` order are refused with the standard message (AT3, AT5).
- A decision "refund" or "release" from Ops starts the matching flow and writes the decision event.
- A dispute cannot be opened on a `RELEASED` order; that case is a chargeback (P1-046).

### P1-026 · Full refund
Features: M-17 · Size M · Reviewer P2 · Deps: P1-012 · Read: BL06, BL04 (`BR-FEE-06`)
Refund the full total to the buyer's card through the adapter and post escrow back to the partner clearing account.
Acceptance criteria:
- A full refund of an €80 held order returns €80.00 to the buyer; the seller's balances never change (AT5).
- The order ends in `REFUNDED` and no fee is booked (`BR-FEE-06`).
- A second refund request on the same order is refused (idempotent).
- A refund failing at the partner leaves the order in a retryable state with an alert.

### P1-027 · Partial refund and fee rule
Features: M-17 · Size M · Reviewer P2 · Deps: P1-026, P4-001 · Read: BL06, BL03 (`BR-FEE-06`)
Allow a partial refund by agreement or Ops decision; the fee is calculated on the amount actually released.
Acceptance criteria:
- A €20 partial refund on an €80 order releases €60 to the seller; fee is 4% of €60 = €2.40, seller receives €57.60.
- The order ends in `PARTIALLY_REFUNDED` and sums of refund plus release equal the original total in cents.
- A refund greater than the remaining held amount is refused.
- Rounding happens once, half up, in the fee only (`BR-FEE-04`).

### P1-028 · Payout to the seller's RIB
Features: M-16 · Size M · Reviewer P2 · Deps: P1-016, P2-021 · Read: BL04 (`BR-WAL-06`, `BR-KYC-02`)
Send available funds to the seller's verified RIB through the adapter, with `PENDING_OUT` as the in-flight sub-balance.
Acceptance criteria:
- A payout request moves the amount `AVAILABLE` to `PENDING_OUT` and then out on the partner's confirmation.
- A RIB not verified in the seller's own name is refused (`BR-KYC-02`).
- A payout greater than the AVAILABLE balance is refused; no negative balance is possible (`BR-WAL-04`).
- A failed payout returns the amount to AVAILABLE and notifies the seller.

### P1-029 · Release gating refusal message
Features: M-13 · Size S · Reviewer P2 · Deps: P1-016 · Read: BL02, BL13 (`BR-ORD-08`), DS07
Define one refusal result for any attempt to pay out money still held, with one message key used on every surface (AT3).
Acceptance criteria:
- A seller withdrawal or payout attempt on funds still `HELD` returns the same error code and message key from every endpoint.
- The message key exists in ar-TN, fr and en (P3-032 checks wording).
- The attempt is logged as an event without changing any balance.
- The assistant (P4-034) reads the same key and shows the same text.

### P1-030 · Limits integration
Features: M-04 (consumer) · Size S · Reviewer P2 · Deps: P2-015, P2-022 · Read: BL07, BL00 §D
Call `checkLimits` when a link is created, when payment starts and before release into the wallet, and surface the refusal reason.
Acceptance criteria:
- A payment that would push the monthly total over the seller's limit is blocked at checkout with the seller-facing reason (`BR-KYC-04`).
- An L0 seller cannot receive any payment.
- Limits per level match section D of the catalog (checked by a table-driven test).
- The buyer sees a neutral "seller cannot receive this payment now" message, not the seller's limit.

### P1-031 · Risk verdict integration
Features: S-03 (consumer) · Size S · Reviewer P2 · Deps: P2-015 · Read: BL07, AR02
Call `assessRisk` before capture and act on the verdict: allow, hold for review, or block.
Acceptance criteria:
- A "hold for review" verdict leaves funds held and adds the order to the Ops queue; nothing is released.
- A "block" verdict refuses the payment before capture.
- If the risk service fails, the order proceeds as "hold for review", never as "allow".
- Each verdict is stored on the order with its reasons.

### P1-032 · Balance and posting query API
Features: M-27 · Size S · Reviewer P2 · Deps: P1-006 · Read: BL04, AR05
Provide read endpoints for balances and the posting history, used by the dashboard read model and Ops.
Acceptance criteria:
- Balances returned equal the sum of postings for each sub-balance and currency.
- A seller can read only their own balances (`BR-SEC-05`).
- Results are paginated and stable under concurrent writes.
- The response includes minor units and a currency code only (no formatted strings).

### P1-033 · Property-based tests for money and ledger
Features: M-27 · Size M · Reviewer P2 · Deps: P1-006 · Read: AR10, ADR-006
Add property-based tests for ledger invariants.
Acceptance criteria:
- For random sequences of holds, releases, refunds and payouts, total debits equal total credits per currency.
- No sub-balance of any account ever goes negative (`BR-WAL-04`).
- The sum of all seller balances plus fee revenue equals the escrow pool and partner clearing, at every step.
- The suite runs at least 1,000 random sequences per CI run.

### P1-034 · State machine tests including illegal transitions
Features: M-10 · Size M · Reviewer P2 · Deps: P1-002 · Read: BL02, AR10
Generate tests from the transition table: every allowed transition, and every other pair must be refused.
Acceptance criteria:
- All pairs of states are covered; allowed pairs succeed and all others fail.
- Terminal states accept no transitions.
- A table change without a matching test update fails CI.
- Coverage of the state machine module is 100% of branches.

### P1-035 · Error codes and message keys
Features: cross-cutting (translations) · Size S · Reviewer P2 · Deps: P1-009 · Read: BL13, DS07, AR05
Create the catalog of refusal and error codes the money modules return, each with a translation key, so P3 can show human messages in three languages.
Acceptance criteria:
- Every refusal path in P1 modules maps to exactly one code and key.
- The catalog is in the OpenAPI file and the generated client.
- No code returns free text to the client.
- P3 confirms each key has a screen location.

### P1-036 · Sandbox control endpoints
Features: M-23 · Size S · Reviewer P2 · Deps: P1-004, P1-005 · Read: AR06, DM1
Provide ops-only sandbox controls: set clock mode, advance the clock, force a partner outcome (success, decline, delay, chargeback), and reset an order to a seeded state.
Acceptance criteria:
- Controls are available only when the simulation flag is true and the caller has the sandbox-operator role.
- Every control use is written to the audit log.
- Advancing the clock fires due timers in order.
- The demo operator can use the controls from the ops console (P2-025 adds the panel).

### P1-037 · Demo data seed v1
Features: cross-cutting (demo data) · Size M · Reviewer P2 · Deps: P1-021 · Read: DM1, DM2
Create the repeatable seed for the demo: Hamdi (L1, Kef, olive oil), Claire (buyer, Lyon), an €80 order scenario and a set of orders in each state.
Acceptance criteria:
- One command resets the sandbox to the seed in under 2 minutes.
- Every order state in `BR-ORD` section A has at least one seeded order.
- No real personal data is used (`BR-SEC-10`, `BR-DEM-03`).
- Seed amounts follow the worked example (€70 + €10 shipping = €80, fee €3.20).

---

## M3 Should wave (days 13–16)

### P1-038 · Wallet model with sub-balances
Features: S-08 · Size L · Reviewer P2 · Deps: P1-016, P1-006 · Read: BL04, ADR-005 (`BR-WAL-01` to `BR-WAL-04`)
Expose the wallet as a ledger view with `HELD`, `AVAILABLE` and `PENDING_OUT` per currency, and make every existing posting consistent with it.
Acceptance criteria:
- The wallet endpoint returns the three sub-balances for EUR and TND, matching postings exactly.
- No negative balance and no overdraft is possible, even under concurrent requests (`BR-WAL-04`).
- A released €80 order shows €76.80 in AVAILABLE and €0 in HELD for that order.
- There is no person-to-person transfer endpoint (`BR-WAL-12`).

### P1-039 · Withdrawal flow
Features: S-08 · Size L · Reviewer P2 · Deps: P1-038, P2-043, P1-028 · Read: BL04 (`BR-WAL-06`)
Withdraw from AVAILABLE to the verified RIB with an OTP step-up, a minimum amount, and `PENDING_OUT` tracking until the partner confirms.
Acceptance criteria:
- A withdrawal of less than €5 (or 15 TND) is refused (`BR-WAL-06`) (AT14).
- A withdrawal without a valid OTP is refused.
- Funds in HELD can never be withdrawn; the refusal message is the one from P1-029 (AT3).
- A partner failure returns the amount to AVAILABLE and notifies the seller.

### P1-040 · Top-up by bank transfer
Features: S-08 · Size M · Reviewer P2 · Deps: P1-038, P2-020 · Read: BL04 (`BR-WAL-07`)
Credit the wallet when the partner reports a bank transfer from an account in the user's own name, for users at L2 or higher.
Acceptance criteria:
- A transfer from an account not in the user's own name is not credited and goes to Ops review.
- A user below L2 gets a clear refusal with the upgrade step.
- There is no card top-up endpoint (`BR-WAL-07`).
- A top-up that would exceed the balance cap is handled as in P1-041.

### P1-041 · Wallet balance cap by level
Features: S-08 · Size S · Reviewer P2 · Deps: P1-038, P2-020 · Read: BL04 (`BR-WAL-05`)
Enforce the maximum wallet balance for L1 €1,000, L2 €5,000, L3 €25,000.
Acceptance criteria:
- A release or top-up that would exceed the cap is held for the seller to withdraw first; the order stays in a documented state, not lost (AT15).
- The cap values come from configuration that mirrors the catalog; a test compares them.
- The seller sees how much room remains.
- Cap breaches write an event.

### P1-042 · Currency conversion with quote
Features: S-08, M-15 (consumer) · Size M · Reviewer P2 · Deps: P1-038, P4-002 · Read: BL03, BL04 (`BR-WAL-08`, `BR-FX-04`)
Convert between the EUR and TND sub-balances using a quote valid for 30 seconds, with any spread or fee shown before confirmation.
Acceptance criteria:
- A quote older than 30 seconds is refused and a new quote is required (AT16).
- The confirmed conversion posts both legs in one balanced posting at the quoted rate.
- The fee or spread, if any, is part of the quote response.
- The quote is bound to one user and one amount.

### P1-043 · Auto-payout setting
Features: S-08 · Size S · Reviewer P2 · Deps: P1-039 · Read: BL04 (`BR-WAL-09`)
Add the optional daily automatic withdrawal above a threshold chosen by the seller; default off.
Acceptance criteria:
- A new wallet has auto-payout off.
- With it on, one payout per day is created for the amount above the threshold, respecting the minimum.
- Turning it on needs an OTP step-up.
- An auto-payout never touches HELD funds.

### P1-044 · Daily reconciliation and withdrawal freeze
Features: S-08, M-23 · Size M · Reviewer P2 · Deps: P1-038, P1-003 · Read: BL04, AR06 (`BR-WAL-10`)
Compare the internal ledger with the partner statement daily; on a mismatch freeze withdrawals and alert the on-call person.
Acceptance criteria:
- A planted mismatch of one cent freezes withdrawals within one run and sends an alert (AT25).
- Orders, holds and refunds continue while withdrawals are frozen.
- Unfreezing needs an Ops action that is audited.
- The sandbox can inject a mismatch through the control endpoints.

### P1-045 · Wallet history and statements API
Features: S-08 · Size S · Reviewer P2 · Deps: P1-038, P1-032 · Read: BL04, AR05
Provide the wallet history feed and statement data for the UI.
Acceptance criteria:
- Each line shows type, amount in minor units, currency, order reference and timestamp.
- History order is stable and complete for a given period.
- Seller can read only their own history.
- Statement data for a month reconciles to the opening and closing balances.

### P1-046 · Chargeback intake and reversal
Features: S-16 · Size M · Reviewer P2 · Deps: P1-038, P1-018 · Read: BL06 (`BR-CHB-01`)
Receive a chargeback notice from the partner webhook and post the reversal against the seller; the chargeback can arrive after release.
Acceptance criteria:
- A chargeback on a released order debits the seller's AVAILABLE and returns funds to the partner clearing account.
- The order's buyer-confirmation log is attached for the evidence pack (`BR-CHB-01`).
- The order shows a chargeback event and a clear status for the seller.
- The sandbox can raise a chargeback through the control endpoints.

### P1-047 · Reserve and receivable
Features: S-16 · Size M · Reviewer P2 · Deps: P1-046 · Read: BL06, BL04 (`BR-CHB-02`, `BR-CHB-03`)
If the chargeback exceeds the available balance, record a receivable and block withdrawals until it is cleared; support a configurable reserve percentage (default none).
Acceptance criteria:
- A chargeback of €50 against an AVAILABLE balance of €20 creates a receivable of €30 and blocks withdrawals (AT23).
- Later releases first clear the receivable, then increase AVAILABLE.
- With a reserve of 0%, no money is held back (`BR-CHB-02`).
- The ledger supports a non-zero reserve percentage without a code change.

### P1-048 · Concurrency and double-spend test suite
Features: M-27, S-08 · Size M · Reviewer P2 · Deps: P1-039 · Read: AR10, BL13
Test parallel withdrawals, double-tap requests, and race conditions between release and refund.
Acceptance criteria:
- 50 parallel withdrawals of the full balance produce exactly one success.
- A double-tap on "Withdraw" with the same idempotency key yields one payout (AT24).
- A release and a refund started together on one order produce exactly one outcome.
- The suite runs nightly and on changes to `ledger` or `wallet`.

### P1-049 · Dormant wallet reminder event
Features: S-08 · Size S · Reviewer P2 · Deps: P1-038 · Read: BL04 (`BR-WAL-11`)
Emit a reminder event when a wallet with a balance has no activity for 180 days.
Acceptance criteria:
- The event is emitted once per dormant period.
- On the accelerated clock, 180 simulated days triggers it.
- The event contains no balance amount.
- The notification consumer (P4-046) sends it.

---

## M4 Could and hardening (days 17–18)

> Start M4 Coulds only if no Must or Should is red in the demo run (`02-moscow-scope.md`, cut line).

### P1-050 · Virtual card issuance
Features: C-01 · Size L · Reviewer P2 · Deps: P1-038, P1-004, P2-043, P2-020 · Read: BL05, AR06 (`BR-CRD-01`, `BR-CRD-02`)
Extend the adapter with create card and issue one virtual card per currency for users at L2 or higher, debit from AVAILABLE only.
Acceptance criteria:
- An L1 user is refused; an L2 user gets a card (AT17).
- A second active card in the same currency is refused.
- No card number or security code is stored in Wassla databases or logs (`BR-CRD-05`).
- The card carries the simulation banner text on the secure widget.

### P1-051 · Card lifecycle: freeze, unfreeze, terminate, replace
Features: C-01 · Size M · Reviewer P2 · Deps: P1-050 · Read: BL05 (`BR-CRD-04`, `BR-CRD-09`)
Change card state instantly and replace a lost card with a new one.
Acceptance criteria:
- Freeze takes effect on the next authorization attempt, which is declined (AT18).
- Unfreeze restores spending without a new card.
- Lost or stolen: the old card is frozen and a new virtual card is issued in one action.
- Every state change writes an event and an audit entry.

### P1-052 · Card limits and blocked categories
Features: C-01 · Size S · Reviewer P2 · Deps: P1-050, P2-020 · Read: BL05 (`BR-CRD-03`, `BR-CRD-07`)
Enforce per-transaction and per-month limits by level, allow the user to lower them, and block listed merchant categories.
Acceptance criteria:
- L2 per transaction €300 and per month €1,000; L3 €1,000 and €5,000 (table-driven test).
- A user can lower but never raise a limit above the level limit.
- A purchase at a blocked category is declined with a clear reason.
- Limits and categories are configuration, not code.

### P1-053 · Card authorization and in-app 3-D Secure
Features: C-01 · Size M · Reviewer P2 · Deps: P1-050, P1-051 · Read: BL05 (`BR-CRD-02`, `BR-CRD-06`)
Approve or decline authorizations against AVAILABLE and the card state, and complete online purchases through an in-app confirmation.
Acceptance criteria:
- An authorization above AVAILABLE is declined; no overdraft arises (AT18).
- An online purchase requires an in-app approval within the partner's window; no approval means decline.
- A foreign-currency spend shows the partner's rate and fee (`BR-CRD-10`, `[CONFIRM]`).
- Each decision writes an event with the reason.

### P1-054 · Card secret reveal session
Features: C-01 · Size S · Reviewer P2 · Deps: P1-050, P2-043 · Read: BL05, AR08 (`BR-CRD-05`)
Open the partner's secure widget to show card number and security code after a biometric check and OTP, for a short time.
Acceptance criteria:
- No reveal without biometric check and OTP success.
- The widget session expires after a short fixed period and cannot be reopened with the same token.
- Wassla servers never receive the secrets (verified by a network capture test).
- Every reveal is audited without the secrets.

### P1-055 · Card spend settled event
Features: C-01 · Size S · Reviewer P2 · Deps: P1-053, P1-008 · Read: BL05, TW §3 (`BR-CRD-08`)
Emit `card.spend.settled` on settlement so Books adds an expense at evidence grade 3.
Acceptance criteria:
- The event includes amount, currency, merchant category and settlement time.
- It is published once per settlement, even if the partner resends.
- P4's consumer shows the expense in Books at grade 3 (AT19).
- A reversed or refunded spend emits a matching reversal event.

### P1-056 · QR payment at a point of sale
Features: C-04 · Size M · Reviewer P2 · Deps: P1-053, P1-016 · Read: SC (C-04), BL04
Let a seller present a QR code and collect a payment in person into the wallet. Lowest priority Could; first to be cut.
Acceptance criteria:
- A scanned QR creates a payment tied to the seller and an amount.
- Limits and balance caps apply as for links.
- The payment is delivery-free and is labelled in the seller's records.
- The legal treatment is logged as `[CONFIRM]` in `RC1`.

### P1-057 · Wallet-pay tokenization
Features: C-13 · Size M · Reviewer P2 · Deps: P1-053 · Read: SC (C-13), BL05
Add the card to a phone wallet through the partner's tokenization flow. Cut if the partner sandbox does not support it.
Acceptance criteria:
- A token is provisioned only after biometric check and OTP.
- A tokenized spend follows the same limits and decline rules as a card spend.
- Removing the token does not terminate the card.
- If the sandbox lacks support, the ticket is closed with a documented "not available" note.

### P1-058 · Money-path security review
Features: cross-cutting (security review) · Size M · Reviewer P2 · Deps: P1-053, P2-048 · Read: AR08, RC2
Review authorization, idempotency, webhook verification, secret handling and admin controls on all money paths with P2.
Acceptance criteria:
- A checklist covers every endpoint that moves money; each is checked for ownership, idempotency key and OTP step-up where required.
- No critical or high finding remains open at M4 exit.
- Findings are logged in the risk register.
- The sandbox controls are confirmed unreachable outside simulation.

### P1-059 · Observability metrics for money
Features: cross-cutting · Size S · Reviewer P2 · Deps: P1-044, P2-028 · Read: AR09
Emit metrics for stuck orders, timer lag, outbox lag, reconciliation difference and webhook failures.
Acceptance criteria:
- Each metric is visible on the P2 dashboard.
- Alerts trigger for reconciliation mismatch, stuck orders and queue lag (`M-28`).
- Metrics contain no personal data (`BR-SEC-06`).
- A synthetic stuck order triggers the alert in under 5 minutes.

---

## M5 Demo freeze (days 19–20)

### P1-060 · Demo data reset and staged orders
Features: cross-cutting (demo data) · Size M · Reviewer P2 · Deps: P1-037, P1-036 · Read: DM1
Build the reset script for the demo day: a clean Hamdi account, a staged order whose accelerated clock is already running so it releases automatically during the demo, and a staged dispute order.
Acceptance criteria:
- One command produces the demo state in under 2 minutes.
- The staged order reaches automatic release at the minute the script expects, within 15 seconds.
- Wallet and card show seeded balances that match the script.
- No figure in the demo is typed by hand (Definition of Done in `02-acceptance-tests.md`).

### P1-061 · Acceptance test dry runs (money ATs)
Features: cross-cutting (tests) · Size M · Reviewer P2 · Deps: P1-060 · Read: DM2
Run AT2 to AT6, AT12 to AT16, AT18, AT19, AT23 to AT25 on the real phone and fix the defects found.
Acceptance criteria:
- Three consecutive green runs of each listed test.
- Every defect found is fixed or recorded with an owner and a decision.
- The ledger is reconciled at the end of each run.
- Results are recorded in the AT run log.

### P1-062 · Documentation upkeep and proposed catalog additions
Features: cross-cutting (docs) · Size S · Reviewer P2 · Deps: P1-061 · Read: BL02 to BL06
Bring the money documents up to date with what was built and list every rule change as a proposed catalog addition.
Acceptance criteria:
- Each money document matches the implemented states, timers and postings.
- Every deviation from the catalog is written as a proposed addition with reason.
- The Open questions of each document are reviewed and either answered or carried forward.
- The coordinator receives the list.

### P1-063 · Demo environment freeze and rollback snapshot
Features: cross-cutting · Size S · Reviewer P2 · Deps: P1-061 · Read: DM1
Freeze the demo build and take a database snapshot that can be restored in minutes.
Acceptance criteria:
- No deploy to the demo environment after the freeze without the team's agreement.
- A restore from the snapshot is rehearsed and takes under 5 minutes.
- The clock is set to the demo mode and the simulation flag is verified.
- The restore procedure is in the failure playbook (`DM1`).

### P1-064 · Recorded fallback clips for money flows
Features: cross-cutting (demo) · Size S · Reviewer P2 · Deps: P1-061 · Read: DM1
Record clean screen captures of payment, hold, release, dispute and withdrawal for the backup video.
Acceptance criteria:
- Each clip is under 30 seconds and shows the simulation banner.
- Clips match the final build and the demo script wording.
- Files are stored on two devices.
- The video is playable without a network.

---

## Effort summary per milestone

Ticket size values: S 0.5, M 1, L 2.5 person-days. Capacity is the milestone window in days, for one person, under the 20-day assumption.

| Milestone | Tickets | S / M / L | Planned person-days | Window (days) | Gap |
|---|---|---|---|---|---|
| M0 Foundations | 5 | 5 / 0 / 0 | 2.5 | 2 | +0.5 |
| M1 Thin slice | 16 | 5 / 9 / 2 | 16.5 | 5 | +11.5 |
| M2 Complete Musts | 16 | 7 / 9 / 0 | 12.5 | 5 | +7.5 |
| M3 Should wave | 12 | 4 / 6 / 2 | 13.0 | 4 | +9.0 |
| M4 Could and hardening | 10 | 4 / 5 / 1 | 9.5 | 2 | +7.5 |
| M5 Demo freeze | 5 | 3 / 2 / 0 | 3.5 | 2 | +1.5 |
| **Total** | **64** | | **57.5** | **20** | **+37.5** |

Reading the table:
- The Must tickets (M0 to M2) total 31.5 person-days, close to the 30 in the load table of `03-team-and-work-split.md`, but the M0 to M2 window holds 12 working days. The 20-day assumption does not fit the planned load. See the open questions.
- If the calendar stays at 20 days, the cut line applies: finish M0 to M2, then P1-038 to P1-041, P1-044 and P1-046 to P1-047 (wallet and chargeback core), then stop. Cards (P1-050 to P1-057) are the first to go.
- Start the wallet ledger work early: P1-016 already posts into HELD and AVAILABLE so that P1-038 only exposes and extends it. This is the only way an XL wallet fits in the M3 window.
- P4 helps with Must overflow through P4-021, as the balancing rule in the team document says.

## Open questions

1. **Calendar:** the load table (about 62 person-days for P1 in total) does not fit 20 working days. Does the team keep 20 days and accept the cut line, or extend the time box?
2. **Hold cap behavior:** what happens at 45 days (`BR-ORD-07`) once Ops has no decision: refund, release or keep held? Needs a partner and legal answer `[CONFIRM]`.
3. **Cap breach on release:** if a release would exceed the wallet balance cap, is the order kept in `CONFIRMED` until the seller withdraws, or is a new state needed? Needs a rule in the catalog.
4. **Working days on the accelerated clock:** how many simulated working days is one real minute for `BR-DSP-03`? Proposed: the accelerated clock skips no weekends.
5. **Chargeback after full wallet withdrawal:** is a receivable collected from future releases only, or can Wassla reclaim through the partner? Depends on `BR-CHB-01` and the partner contract `[CONFIRM]`.
6. **Sandbox support:** does the chosen partner sandbox support cards, tokenization and chargeback simulation? If not, those tickets use Wassla's own simulator.
