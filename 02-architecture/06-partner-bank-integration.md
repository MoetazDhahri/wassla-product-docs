# Partner Bank Integration

Purpose: define the contract between Wassla and the partner bank (the adapter), the sandbox bank that stands in for it, how partner results map to internal states, how reconciliation works, and what must happen before a real partner is connected.
Owner: P1
Related: [System overview](01-system-overview.md) · [Backend architecture](02-backend-architecture.md) · [Data model](04-data-model.md) · [API and events](05-api-and-events.md) · [Security and privacy](08-security-and-privacy.md) · [Testing and quality](10-testing-and-quality.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) · [Cards](../01-business-logic/05-cards.md) · [ADR-005](../04-decisions/ADR-005-partner-held-funds-wallet-and-cards.md) · [ADR-009](../04-decisions/ADR-009-partner-adapter-and-sandbox.md) · [ADR-018](../04-decisions/ADR-018-chargeback-liability.md)

Every statement about what a real partner does is an **assumption** until the partner confirms it `[CONFIRM]`. The sandbox is built from these assumptions and keeps a fidelity log (section 12).

---

## 1. Principles

| # | Principle |
|---|---|
| 1 | All contact with a bank goes through one **port** (the adapter interface). Nothing outside the adapter knows a partner's names, codes or formats (`ADR-009`). |
| 2 | The port has two implementations: the **sandbox bank** (first, and the only one enabled) and a **real partner** adapter (later). Core code does not change when they are swapped. |
| 3 | Client money is held by the partner in segregated accounts. Wassla instructs and records; the partner holds (`BR-WAL-01`, `ADR-005`). |
| 4 | Every operation carries a unique **operation reference** created by Wassla. It doubles as the partner's idempotency reference, so repeating a call cannot repeat the effect. |
| 5 | A timeout is **not** a failure. An unclear result is `UNKNOWN` and is resolved by asking the partner, never by guessing. |
| 6 | Nothing is treated as settled until the partner confirms it by webhook or status lookup. The ledger mirrors confirmed reality. |
| 7 | Card numbers, security codes and bank credentials never pass through Wassla servers (`BR-SEC-02`, `BR-CRD-05`). |
| 8 | The partner's webhooks are verified, deduplicated and processed asynchronously. |

## 2. The adapter contract

The contract is described in prose. The exact types live in the module's `index` exports and are checked by contract tests ([10-testing-and-quality.md](10-testing-and-quality.md)).

### 2.1 Common rules for every operation

| Rule | Detail |
|---|---|
| Inputs | Operation reference, amount in integer minor units, currency (`EUR` or `TND`), the relevant partner-side identifiers, and a domain timestamp from the injectable clock |
| Outputs | Normalised status (`PENDING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`), the partner's own identifier, and a normalised error when failed |
| Errors | Each error is classified `RETRIABLE` (try again with the same reference), `TERMINAL` (do not retry), or `UNKNOWN` (outcome not known; look up) |
| Timeouts | Connect 3 seconds, response 15 seconds `[PROPOSED]`; a timeout yields `UNKNOWN` |
| Retries | Same operation reference every time; exponential backoff with jitter (`BR-OPS-03`) |
| Idempotency | Same reference and same parameters returns the first result; same reference and different parameters is a `TERMINAL` error |
| Capabilities | The adapter reports what it supports (wallet, cards, FX, instant payout, statements by day) so features can be switched off cleanly |
| Logging | Reference, status, latency and error code only. No bodies with personal data (`BR-SEC-06`) |

### 2.2 Core operations (M-08, M-09, M-13, M-16, M-17)

| Operation | Purpose | Inputs (besides common) | Outputs | Main errors | Idempotency |
|---|---|---|---|---|---|
| Create charge | Start a card payment by the buyer on the partner's hosted page, funds going to the escrow account | Order reference, amount, currency, buyer email for the receipt, return address, expiry of the page | Charge identifier, hosted page address, page expiry | `TERMINAL`: unsupported currency, amount out of range. `RETRIABLE`: partner unavailable | By operation reference |
| Get charge status | Ask the current state of a charge | Charge identifier or operation reference | Normalised status, authorised and captured amounts, failure reason | `UNKNOWN` if partner cannot answer | Safe to repeat |
| Release | Move held money from escrow to the seller's segregated funds, and the fee to Wassla's own account | Charge identifier, net amount, fee amount, seller's segregated account reference | Status, release identifier | `TERMINAL`: charge not held or already refunded; `RETRIABLE`: partner busy | One release per order (natural key) plus reference |
| Refund | Return money to the buyer's card, full or partial, from escrow (before release) or from the seller's funds (after release) | Charge identifier, amount, source (escrow or seller funds), reason code | Status, refund identifier | `TERMINAL`: amount above refundable, card closed; `RETRIABLE` | By reference; total refunded never above the charge |
| Payout | Send money from the seller's segregated funds to the seller's own verified RIB | Seller account reference, payout account reference, amount, currency | Status, payout identifier, expected settlement date | `TERMINAL`: account rejected, name mismatch, below minimum; `RETRIABLE` | By reference |
| Parse webhook | Verify a raw inbound message and turn it into a normalised event | Raw body, headers | Verified normalised event, or a rejection | Rejection on bad signature, age or format | Deduplicated by partner event identifier |

### 2.3 Wallet extensions (S-08)

| Operation | Purpose | Inputs | Outputs | Notes |
|---|---|---|---|---|
| Get balances | Partner-side balance per segregated account and currency | Account references | Balances and as-of time | Used by reconciliation and the integrity check |
| Get statement | Lines for a period, per currency | Period, account | Lines with partner references, amounts, direction, type, time; closing balance | Daily; format assumption in section 12 |
| Initiate withdrawal | The wallet-flavoured payout: same partner call as Payout, with the source being the seller's wallet funds | As Payout | As Payout | Wallet and Must-path payouts share one implementation |
| Get top-up instructions | Obtain the bank transfer details tied to the seller (a reference or virtual account) so incoming transfers can be matched (`BR-WAL-07`) | Seller account reference, currency | Beneficiary details, reference to quote | Only for transfers from the seller's own account |
| Get FX rate | Indicative partner rate | Currency pair | Rate scaled by 1,000,000, as-of time | Feeds indicative display (`BR-FX-03`) |
| Execute conversion | Convert between EUR and TND at the partner's rate (`BR-WAL-08`) | Seller account, amount, currency pair, quote reference | Status, final rate, spread, fee | The 30-second quote lives in Wassla (`BR-FX-04`); the partner confirms the executed rate |

### 2.4 Card extensions (C-01, C-13)

| Operation | Purpose | Notes |
|---|---|---|
| Create virtual card | Issue a virtual debit card under the brand (`BR-CRD-01`) | Returns partner card identifier and last four digits only |
| Change card state | Freeze, unfreeze, terminate (`BR-CRD-04`) | Instant; idempotent by reference |
| Set card limits | Apply per-transaction and monthly limits (`BR-CRD-03`) | Wassla also enforces them when deciding authorizations |
| Open secret widget session | Return a short-lived address of the partner's secure widget that shows number and security code after biometric and OTP checks (`BR-CRD-05`) | No card data passes through Wassla servers |
| Provision wallet pay token | Start tokenization for Apple Pay or Google Pay (C-13) | Optional, `[CONFIRM]` with partner |
| Decide authorization | Answer the partner's real-time authorization request (approve or decline with reason) | Synchronous; deadline set by partner `[CONFIRM]`. Declines when balance is insufficient (`BR-CRD-02`) or merchant category is blocked (`BR-CRD-07`) |
| Get card transactions | Pull settled card activity | Backup to the webhook; used in reconciliation |
| Submit chargeback evidence | Send the buyer confirmation log to the partner for a chargeback (`BR-CHB-01`) | Evidence package built by ops |

If the partner holds the card balance itself (and does not ask Wassla to decide each authorization), the "Decide authorization" operation is replaced by funding moves from `AVAILABLE` to the card balance. This is an open question (section 14).

## 3. Operation status flow

```mermaid
stateDiagram-v2
  [*] --> PENDING: operation row written with the command
  PENDING --> SUBMITTED: worker called the partner and got an acceptance
  PENDING --> FAILED: terminal error
  PENDING --> UNKNOWN: timeout or unclear result
  SUBMITTED --> SUCCEEDED: webhook or status lookup confirms
  SUBMITTED --> FAILED: webhook or lookup says failed
  SUBMITTED --> UNKNOWN: no answer within the expected time
  UNKNOWN --> SUCCEEDED: status lookup confirms
  UNKNOWN --> FAILED: status lookup says not applied
  UNKNOWN --> PENDING: partner confirms not received, safe to resend
  SUCCEEDED --> [*]
  FAILED --> [*]
```

An `UNKNOWN` operation older than 2 hours (real time) creates an ops task and is also picked up by the next reconciliation `[PROPOSED]`.

## 4. Status mapping: partner to internal

The adapter normalises partner statuses once. This table maps normalised results to Wassla effects. Order states are those of the catalog.

| Operation | Normalised result | Operation status | Event | Internal effect |
|---|---|---|---|---|
| Charge | Waiting for buyer on the page | `SUBMITTED` | none | Order stays `AWAITING_PAYMENT` |
| Charge | Extra buyer step (3-D Secure) | `SUBMITTED` | none | Same |
| Charge | Succeeded | `SUCCEEDED` | `payment.captured` | Order to `PAID_HELD`; posting: money into escrow and seller `HELD` |
| Charge | Declined or failed | `FAILED` | `payment.failed` | No state change; buyer may start a new attempt from the same order; the 30-minute timer still applies (`BR-ORD-02`) |
| Charge | Page expired | `FAILED` | `payment.failed` | Same as above |
| Release | Succeeded | `SUCCEEDED` | `release.settled` | Order to `RELEASED`; posting: `HELD` to `AVAILABLE` and fee to revenue (`BR-WAL-03`) |
| Release | Failed | `FAILED` | `release.failed` | Order stays `CONFIRMED`; retry; after the attempt limit, ops task and alert. Never marked `RELEASED` |
| Refund | Succeeded | `SUCCEEDED` | `refund.settled` | Order to `REFUNDED` or `PARTIALLY_REFUNDED`; posting from escrow or seller funds |
| Refund | Rejected | `FAILED` | `refund.failed` | Order unchanged; ops task; seller and buyer informed |
| Payout | Accepted | `SUBMITTED` | none | Posting already moved `AVAILABLE` to `PENDING_OUT` at request time |
| Payout | Settled | `SUCCEEDED` | `payout.settled` | `PENDING_OUT` cleared |
| Payout | Failed or returned by the receiving bank | `FAILED` | `payout.failed` | Reversing posting: `PENDING_OUT` back to `AVAILABLE`; seller notified |
| Top-up | Received and matched | `SUCCEEDED` | `wallet.topup.settled` | Posting into `AVAILABLE`; L2 or higher only |
| Top-up | Received but not matched | n/a | none | Held in a suspense account; ops task; never credited by guess |
| Chargeback | Opened | n/a | `chargeback.opened` | Receivable and possible wallet block (`BR-CHB-03`) |
| Chargeback | Won or lost | n/a | `chargeback.closed` | Receivable cleared or confirmed |
| Card authorization | Approve or decline | n/a | `card.authorization.decided` | Hold on `AVAILABLE` if approved |
| Card settlement | Settled | n/a | `card.spend.settled` | Posting; automatic expense entry with evidence grade 3 (`BR-CRD-08`) |
| Any | Timeout or unclear | `UNKNOWN` | none | Status lookup; ops task after 2 hours |

## 5. Settlement and flow of funds

| Step | What happens | Who holds the money |
|---|---|---|
| 1 | Buyer pays by card on the hosted page | Partner (escrow account) |
| 2 | Wassla records the funds as held: seller `HELD` | Partner (escrow account) |
| 3 | After confirmation, Release moves the net amount to the seller's segregated funds and the fee to Wassla's own account | Partner (client funds account and Wassla's revenue account) |
| 4 | The wallet shows the net amount as `AVAILABLE` | Partner (client funds account) |
| 5 | Payout sends money to the seller's RIB; wallet shows `PENDING_OUT` until settled | Partner, then the seller's bank |

Release to the seller's wallet or account takes under 2 business days, bank-dependent (`BR-ORD-06`). Open point: whether a charge reported as succeeded is already settled by the card acquirer, or only authorised and captured, and whether release is allowed before acquirer settlement `[CONFIRM]`. The ledger treats the partner's `SUCCEEDED` as binding.

## 6. Reconciliation job

Runs daily at 02:00 UTC `[PROPOSED]`, or when the partner signals that a statement is available. Purpose: prove that Wassla's ledger and the partner agree (`BR-WAL-10`).

1. Choose the period: the previous day in the partner's time zone and cut-off `[CONFIRM]`.
2. Fetch the partner statement and closing balances per currency and account.
3. Load internal expectations: ledger lines on the partner-mirror asset accounts for the same period, plus operations still `SUBMITTED` within their expected settlement time.
4. Match line by line using the operation reference. Classify each line: matched, missing at the partner, missing internally, amount difference, status difference.
5. Compare closing balances. A difference that matched lines cannot explain is a mismatch.
6. Write the run and its items. Tolerance is zero minor units `[PROPOSED]`. A timing difference is acceptable only for an operation inside its expected window and is re-checked in the next run.
7. If there is any unexplained item: the run is `MISMATCH`; `reconciliation.mismatch` is published; withdrawals are frozen for all affected wallets; the on-call person is alerted (`BR-WAL-10`).
8. Ops resolves each item: **explained** (with a note) or **adjusted** (a reversing posting and a new posting, requiring two different staff members and an audit entry).
9. Withdrawals are unfrozen when all items are resolved and the next run matches, or earlier by an ops reviewer's recorded override.

Summary of daily results appears on the ops dashboard; a missed run raises an alert the same morning ([09-infrastructure-and-observability.md](09-infrastructure-and-observability.md)).

## 7. Security of inbound webhooks

| Control | Detail |
|---|---|
| Signature | Verified before anything else, with a constant-time comparison, using the per-environment secret (or the partner's public key if it signs asymmetrically) |
| Freshness | Timestamp within 5 minutes of real time (`BR-SEC-09`). In accelerated mode the freshness check still uses **real** time; only payload dates use domain time |
| Replay | Partner event identifier unique in the inbox; a repeat is acknowledged and ignored |
| Origin | Network allow-list if the partner offers fixed addresses `[CONFIRM]`; TLS only |
| Size and shape | Body size limit; schema validation by the adapter; unknown event types stored and ignored, with a warning |
| Response | `2xx` after the event is stored (target under 2 seconds); `401` for a bad signature with no detail; processing is asynchronous |
| Secrets | Rotation with both old and new secrets accepted for 24 hours; secrets in the secret manager only |
| Monitoring | More than 5 invalid signatures per minute raises a security alert; inbox lag and unprocessed events are alerted |
| Logging | No webhook bodies in logs; event identifier and type only |
| Card authorizations | Same checks, plus the partner's response deadline; on internal failure the safe default is to decline |

## 8. The sandbox bank

The sandbox implements the same port and behaves like an **external system**: it has its own state tables (separate from Wassla's ledger), its own accounts and statements, and it sends **real signed HTTP webhooks** to the inbound endpoint, so the verification, inbox and dispatch code paths run exactly as they will with a real partner.

| Component | Behaviour |
|---|---|
| Simulated hosted page | A page under the checkout application that looks clearly different from Wassla's own pages, carries the Simulation banner (`BR-DEM-01`), and offers a scenario selector instead of card entry. No real card data is ever typed; the page says so |
| Accounts | Escrow, client funds per seller and currency, Wassla's own account, virtual top-up references |
| Operations | Charge, release, refund, payout, conversion, card actions, with processing times from the accelerated clock |
| Statements | A daily statement per currency with partner references, generated by the sandbox |
| Webhooks | Signed with the sandbox secret; sent after a delay measured in domain time |
| Scenario control | Per operation: chosen on the hosted page, set in advance by an admin for the next operation (`POST /v1/sandbox/scenarios`), or stored as a default per seller for demos |

### 8.1 Scenarios

| Code | Applies to | Behaviour | What it proves |
|---|---|---|---|
| `SUCCESS` | All | Completes normally | Happy path |
| `DECLINED_INSUFFICIENT_FUNDS`, `DECLINED_DO_NOT_HONOUR` | Charge | Page ends with a decline; `charge.failed` | Buyer retry; no state change |
| `THREEDS_FAIL` | Charge | Extra step failed | Same |
| `ABANDON` | Charge | Buyer never finishes | 30-minute return to `CREATED` (`BR-ORD-02`) |
| `DELAYED_CONFIRMATION` | Charge, release, refund | Webhook arrives after a configurable domain delay (for example 2 days) | Timers and "pending" UI do not break |
| `DUPLICATE_WEBHOOK` | Any | Same event sent twice or more | Dedupe |
| `OUT_OF_ORDER_WEBHOOK` | Any | A later event arrives before an earlier one (for example refund result before charge result) | Version and state checks |
| `PARTNER_5XX` | Any | Partner returns an error before applying | `RETRIABLE` path |
| `PARTNER_TIMEOUT_APPLIED` | Any | No answer, but the operation was applied | `UNKNOWN` resolved to success by lookup |
| `PARTNER_TIMEOUT_NOT_APPLIED` | Any | No answer, and the operation was not applied | `UNKNOWN` resolved safely, resend |
| `PAYOUT_SLOW` | Payout | Settles after the maximum expected time (for example 2 business days, `BR-ORD-06`) | `PENDING_OUT` display, no alert noise |
| `PAYOUT_RETURNED` | Payout | Receiving bank returns the money | Reversing posting |
| `REFUND_REJECTED` | Refund | Partner rejects | Ops task; no false refund |
| `CHARGEBACK_AFTER_RELEASE` | Charge | A chargeback opens a set number of domain days after release | `BR-CHB-01`, `BR-CHB-03`, wallet block |
| `STATEMENT_MISSING_LINE`, `STATEMENT_EXTRA_LINE`, `STATEMENT_AMOUNT_DIFF` | Statement | Statement differs from what Wassla expects | Reconciliation mismatch, freeze, alert |
| `PARTNER_OUTAGE` | Any | All calls fail for a configured window | Backoff, alerts, stuck-order handling |
| `CARD_AUTH_APPROVE`, `CARD_AUTH_DECLINE_BALANCE`, `CARD_AUTH_DECLINE_MCC` | Card | Authorization requests of different kinds | `BR-CRD-02`, `BR-CRD-07` |

Magic scenario codes are only available in `local`, `sandbox` and `staging`. The scenario endpoints do not exist in production.

### 8.2 The accelerated clock

| Item | Rule |
|---|---|
| Source | One injectable clock used by all modules and by the sandbox bank (`ADR-007`, `ADR-009`) |
| Modes | `REAL`; `ACCELERATED` with a factor (1 minute of real time equals 1 day of domain time, `BR-DEM-02`, factor 1,440); `MANUAL` where an admin advances domain time by an amount |
| Where available | `local`, `sandbox`, `staging`. Absent in production |
| Timers | Stored in domain time (`order_timers.due_at`). A delayed job is scheduled with the delay converted to real time. A mode change reschedules all pending jobs from the rows |
| Reconciler | Runs every 2 seconds real time in accelerated mode so due timers fire within 5 seconds (`BR-NFR-03`) |
| Business days | The sandbox skips weekends in domain time, so accelerated runs include "weekends" that pass in 2 real minutes |
| Webhook freshness | Real time (see section 7) |
| Demo effect | The 5-day confirmation window (`BR-ORD-04`) can be shown in 5 minutes; the 5-day ship notice and 10-day automatic cancel (`BR-ORD-03`) in 5 and 10 minutes |
| Guard | When the clock is not `REAL`, every client shows the Simulation banner with the clock mode (`BR-DEM-01`) |

## 9. Wallet and card capabilities expected from a real partner

Used as the capability checklist during onboarding. All `[CONFIRM]`.

| Capability | Needed for | Question to the partner |
|---|---|---|
| Segregated client-funds accounts per seller or pooled with sub-ledger | `BR-WAL-01`, `BR-WAL-02` | How are they structured, and what statement detail do we get per seller? |
| EUR and TND accounts | `BR-WAL-02`, `BR-FX-02` | Are foreign-currency accounts available to Tunisian residents (`BR-FX-05`)? |
| Bank-transfer top-up with a matchable reference | `BR-WAL-07` | Virtual accounts or reference codes? |
| Withdrawal to a RIB, with name matching | `BR-WAL-06`, `BR-KYC-02` | Cut-off times, minimums, return handling, name check |
| FX at a partner rate with explicit spread | `BR-WAL-08`, `BR-FX-03` | Rate source, quote validity, fees |
| Virtual card issuing under the brand | `BR-CRD-01` | Programme model, 3-D Secure, per-currency cards, limits |
| Authorization decision model | `BR-CRD-02` | Real-time decision webhook, or partner-held balance? |
| Secure widget for card details | `BR-CRD-05` | Embedding method, session lifetime |
| Chargeback process | `BR-CHB-01`, `BR-CHB-02` | Evidence format, deadlines, reserve requirement |
| Wallet pay tokenization | C-13 | Supported at all? |

## 10. Onboarding checklist for a real partner

| # | Item | Owner | Done when |
|---|---|---|---|
| 1 | Licence and legal structure verified by a lawyer; wording of "held by a licensed partner" approved | P2 with lawyer | Written confirmation `[CONFIRM]` |
| 2 | Agreement signed covering escrow, segregation, fees, chargeback liability (`BR-FEE-05`, `BR-CHB-01`, `BR-CHB-02`) | Team lead | Signed |
| 3 | Sandbox credentials and documentation received; webhook signing method known | P1 | Credentials in the secret manager |
| 4 | Contract tests run green against the partner's test environment | P1 | Test matrix of section 11 passes |
| 5 | Sandbox fidelity log reviewed line by line; every assumption confirmed or corrected | P1 | Log has no open items |
| 6 | Statement format, cut-off and time zone agreed; reconciliation dry run matches | P1 | Three consecutive matched days |
| 7 | Settlement timing and release-before-settlement rule agreed | P1 | Written answer |
| 8 | Payout cut-offs, minimums, RIB validation and returns behaviour agreed (`BR-WAL-06`) | P1 | Written answer |
| 9 | FX rate source, quote validity and spread agreed (`BR-FX-03`, `BR-WAL-08`) | P4 and P1 | Written answer |
| 10 | Card programme and authorization model agreed (cards only) | P1 | Written answer |
| 11 | Partner's KYC expectations and data sharing agreed; data location confirmed (`BR-SEC-10`) | P2 | Written answer |
| 12 | Webhook origin allow-list, secret rotation and incident contacts agreed | P2 | Documented |
| 13 | Security review of the integration and a penetration test of the webhook endpoints | P2 | No open high findings |
| 14 | Partner failure drill: outage, delayed webhooks, duplicate webhooks, mismatch | P1 and P2 | Runbooks exercised |
| 15 | Go-live rule: first real orders capped and manually watched; rollback means drain, not switch back | Team | Written plan |

## 11. Test matrix

Run in CI against the sandbox (every build) and against the partner's test environment (before onboarding sign-off). IDs are used in test names.

| ID | Operation | Scenario | Expected result |
|---|---|---|---|
| PT-01 | Create charge, pay | `SUCCESS` | `payment.captured`; order `PAID_HELD`; one posting; balances correct |
| PT-02 | Create charge | `DECLINED_INSUFFICIENT_FUNDS` | `payment.failed`; order unchanged; second attempt succeeds |
| PT-03 | Create charge | `ABANDON` | Order back to `CREATED` after 30 minutes of domain time |
| PT-04 | Create charge | `DUPLICATE_WEBHOOK` | Exactly one posting and one state change |
| PT-05 | Create charge | `OUT_OF_ORDER_WEBHOOK` | Final state correct; no illegal transition |
| PT-06 | Create charge | `PARTNER_TIMEOUT_APPLIED` | `UNKNOWN`, resolved to `SUCCEEDED` by lookup; one posting |
| PT-07 | Create charge | `PARTNER_TIMEOUT_NOT_APPLIED` | Resolved to `FAILED` or resent; no double charge |
| PT-08 | Create charge | Retry with same reference | Same result; no second charge |
| PT-09 | Release | `SUCCESS` | `RELEASED`; posting net and fee; fee equals `BR-FEE-08` example for 80 euros |
| PT-10 | Release | `PARTNER_5XX` then success | Retried; one release |
| PT-11 | Release | Twice in parallel | One release (natural key) |
| PT-12 | Release | While `DISPUTED` | Rejected by the state machine before any partner call |
| PT-13 | Refund | Full before release | `REFUNDED`; no fee (`BR-FEE-06`) |
| PT-14 | Refund | Partial after release | `PARTIALLY_REFUNDED`; fee only on the released amount (`BR-FEE-06`) |
| PT-15 | Refund | `REFUND_REJECTED` | Order unchanged; ops task |
| PT-16 | Payout | `SUCCESS` | `PENDING_OUT` then cleared |
| PT-17 | Payout | `PAYOUT_SLOW` | Stays `PENDING_OUT` within window; no alert |
| PT-18 | Payout | `PAYOUT_RETURNED` | Reversing posting; `AVAILABLE` restored |
| PT-19 | Payout | Amount above `AVAILABLE` | Rejected (`BR-WAL-04`) |
| PT-20 | Top-up | Matched and unmatched | Matched credits; unmatched goes to suspense |
| PT-21 | Conversion | Quote used after 30 seconds | `quote_expired` (`BR-FX-04`) |
| PT-22 | Chargeback | `CHARGEBACK_AFTER_RELEASE` with enough balance | Debit and evidence package |
| PT-23 | Chargeback | Same with insufficient balance | Receivable and withdrawal block (`BR-CHB-03`) |
| PT-24 | Reconciliation | Clean day | Run `MATCHED` |
| PT-25 | Reconciliation | `STATEMENT_MISSING_LINE`, `STATEMENT_EXTRA_LINE`, `STATEMENT_AMOUNT_DIFF` | `MISMATCH`; withdrawals frozen; alert (`BR-WAL-10`) |
| PT-26 | Webhook security | Bad signature, old timestamp, replay | Rejected, stored nowhere as valid, alert thresholds respected |
| PT-27 | Card authorization | Approve, decline for balance, decline for category | `BR-CRD-02`, `BR-CRD-07` |
| PT-28 | Card authorization | Internal failure | Decline by default |
| PT-29 | Outage | `PARTNER_OUTAGE` | Backoff; stuck-order alert; recovery without duplicates |
| PT-30 | Clock | Accelerated mode on a full order | All timers fire within 5 seconds real time |

## 12. Sandbox fidelity log (initial assumptions)

Each line must be confirmed or corrected with the partner `[CONFIRM]`.

| # | Assumption in the sandbox | Confirm with partner |
|---|---|---|
| 1 | Charge `SUCCEEDED` is binding for the partner and funds sit in escrow | Settlement versus authorisation timing |
| 2 | Release is instant inside the partner and confirmed by webhook | Real duration (`BR-ORD-06`) |
| 3 | Payout settles in at most 2 business days | Actual cut-offs |
| 4 | Statements are daily per currency, available before 02:00 UTC, with our reference on each line | Format, time zone, reference support |
| 5 | Webhooks are retried by the partner for at least 24 hours | Retry policy |
| 6 | Refunds from escrow are instant; refunds after release come from the seller's funds | Source rules |
| 7 | One quote is valid for 30 seconds for conversions | Partner's own quote validity |
| 8 | Card authorization requests are answered within a short deadline | Actual deadline |
| 9 | Chargebacks are reported by webhook with a due date for evidence | Process |
| 10 | Top-up references are unique per seller and currency | Matching method |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-PTR-01 | Reconciliation schedule and tolerance | Daily 02:00 UTC or on statement availability; tolerance zero minor units; timing differences allowed only inside the expected window | `BR-WAL-10` says daily but gives no time or tolerance |
| BR-PTR-02 | Partner call timeouts | Connect 3 seconds, response 15 seconds; timeout means `UNKNOWN`, never failure | Safe handling of unclear results |
| BR-PTR-03 | Unknown operations | Ops task and reconciliation pick-up after 2 hours | Prevents silent limbo |
| BR-PTR-04 | Failed charge attempt does not change order state | Buyer may retry within the 30-minute window (`BR-ORD-02`) | Catalog says only that unfinished payments return to `CREATED` |
| BR-PTR-05 | Unmatched top-up is never credited by guess | Held in suspense; ops task | Protects `BR-WAL-07` |
| BR-PTR-06 | Card authorization failure default | Decline | Safe default when the decision service fails |
| BR-PTR-07 | Webhook freshness uses real time even under the accelerated clock | 5 minutes real | Keeps `BR-SEC-09` meaningful in sandbox |
| BR-PTR-08 | Four-eyes for reconciliation adjustments | Two different staff members | Controls manual money corrections |

## Open questions

1. Does the partner decide card authorizations in real time through Wassla, or hold the card balance itself? This changes the card design and the availability target.
2. Is a charge reported as succeeded already settled, and may release happen before the acquirer settles `[CONFIRM]`?
3. Can the partner match top-ups and returns using our operation reference, or only its own identifiers?
4. After a failed charge, should the order go back to `CREATED` at once rather than wait for the 30-minute timer? This file keeps it in `AWAITING_PAYMENT` for retry.
5. Does the seller approve the exchange rate before an automatic release when they chose TND (`BR-FX-03`), or is it shown as indicative? This affects whether release can be fully automatic.
6. Will the real partner offer a webhook network allow-list and asymmetric signatures?
