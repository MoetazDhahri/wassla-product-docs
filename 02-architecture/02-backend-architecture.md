# Backend Architecture

Purpose: define the modular monolith in `apps/api`: its modules, their boundaries, how they talk, how a request becomes a safe transaction, and when a module may leave the monolith.
Owner: P1/P2
Related: [System overview](01-system-overview.md) · [Data model](04-data-model.md) · [API and events](05-api-and-events.md) · [Partner bank integration](06-partner-bank-integration.md) · [AI architecture](07-ai-architecture.md) · [Security and privacy](08-security-and-privacy.md) · [Infrastructure and observability](09-infrastructure-and-observability.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Escrow and order lifecycle](../01-business-logic/02-escrow-and-order-lifecycle.md) · [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md) · [ADR-004](../04-decisions/ADR-004-modular-monolith.md) · [ADR-007](../04-decisions/ADR-007-order-state-machine-and-event-log.md) · [ADR-008](../04-decisions/ADR-008-idempotency-and-outbox.md) · [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md)

The backend is one NestJS application, deployed as two process types from one image: the **API process** (HTTP) and the **worker process** (queues, timers, schedules). Both load the same modules. Pure business logic lives in `packages/domain` and has no framework dependency.

---

## 1. Module map

| Module | Owner | Responsibility | Features |
|---|---|---|---|
| `auth` | P2 | Phone and OTP sign-in, sessions, refresh rotation, devices, step-up challenges, seller profile and settings, staff accounts | M-01, M-02, S-14 |
| `kyc` | P2 | Verification levels L0 to L3, documents, payout accounts (RIB), limits and `checkLimits`, ops review cases | M-03, M-04, S-12 (recipient) |
| `risk` | P2 | Rules engine, `assessRisk`, risk cases, seller review state, buyer blocks | S-03, `BR-DSP-05`, `BR-DSP-06` |
| `orders` | P1 | Order aggregate, state machine host, timers, order events, buyer actions, checkout orchestration | M-07 (API), M-10, M-12, M-13, M-24 |
| `ledger` | P1 | Accounts, postings, lines, balances, posting templates, integrity checks, reconciliation runs | M-27, `BR-WAL-10` |
| `payments` | P1 | Payment operations (charge, release, refund, payout), partner event handling, payouts, chargebacks, the `bank-adapter` port and its sandbox and real implementations | M-08, M-09, M-13, M-16, M-17, M-23, S-16 |
| `wallet` | P1 | Wallet views, top-up, conversions, auto-payout setting, withdrawal freeze | S-08 |
| `cards` | P1 | Virtual cards, state changes, limits, authorization decisions, 3-D Secure confirmation | C-01, C-13 |
| `links` | P4 | Payment links, expiry, quantity, public link data, share data | M-05, M-06 |
| `shipping` | P4 | Shipping proof, parcel and receipt photos, carrier tracking, delivery signal | M-11, `BR-ORD-09` |
| `fees` | P4 | Fee schedule versions and quotes; wraps the pure fee function | M-14 |
| `fx` | P4 | Indicative rates, time-limited quotes, conversion rounding; wraps the pure FX function | M-15, `BR-FX-04` |
| `reporting` | P4 | Dashboard, history, receipts, invoices and exports as event-fed projections | M-18, M-19, S-01, C-03 |
| `notifications` | P4 | Template registry, channel choice and fallback, delivery tracking, in-app list, preferences | M-20 |
| `books` | P4 | Income and expense entries, evidence grades, counterparties and customer ledger | S-02, S-07, S-15 |
| `inventory` | P4 | Items, stock movements, low-stock signal | S-07 |
| `passport` | P4 | Passport generation and signing, verification page, consents, partner shares | S-13, C-06 |
| `scores` | P4 | Business Health Score, Financing Readiness Score, history, improvement plan, Academy selection | C-07, C-08, C-09 |
| `agents` | P4 | Agent runtime, tool registry, policy engine, confirmation gate, speech pipeline, evaluation hooks | S-06, S-09 to S-12, C-11, C-12 |
| `disputes` | P2 | Dispute aggregate, evidence, seller response, decisions, appeals, deadlines | M-25, S-04 |
| `audit` | P2 | Append-only, hash-chained audit log; read access for compliance | M-21, `BR-SEC-05` |
| `gateway` | P2 | Edge concerns: idempotency, rate limits, API keys, request context, inbound partner and carrier webhook intake, outbound webhook delivery, environment descriptor | M-21, M-30, S-05, M-26 |

Notes on placement:

1. `bank-adapter` is a sub-package of `payments` (the team split lists it as a separate P1 module). Its **port** is exported so that `fx` and `cards` can use it without depending on the rest of `payments`.
2. Account and settings (M-02: phone, language, notification preferences) live in `auth`. The seller's business profile, verification level and **payout accounts** (the RIB, `BR-KYC-02`) live in `kyc`. The profile endpoint composes both.
3. **Payouts** (M-16) are a `payments` operation. The wallet's "withdraw" screen calls the same payout endpoint. `wallet` adds balances, top-up, conversion and the auto-payout setting (S-08).
4. **Consents and partner shares** (C-06) live in `passport`, because they share the file being consented.
5. **Counterparties** (the customer ledger) live in `books`.
6. The **clock** (real or accelerated, `BR-DEM-02`) is a platform service injected everywhere. No module reads system time directly.

## 2. Layering rules inside every module

Each module has four layers, with dependencies pointing downward only.

| Layer | Contains | May depend on |
|---|---|---|
| Presentation | HTTP controllers, request validation, OpenAPI annotations, serializers | Application |
| Application | Use cases (one per command or query), transaction scripts, authorization checks, event handlers | Domain, Infrastructure ports |
| Domain | Entities, value objects, policies, calls into `packages/domain` | Nothing else |
| Infrastructure | Repositories, queue processors, provider adapters, file storage | Domain, framework |

Hard rules, checked in CI by an automated boundary check (`ADR-004`):

| # | Rule |
|---|---|
| 1 | A module reads and writes only its own tables. Cross-module needs use the other module's **public interface** or an **event**. |
| 2 | Only a module's `index` exports are importable from outside. Controllers, repositories and entities are private. |
| 3 | The dependency graph in section 3 must be acyclic and each edge must be on the allowed list. |
| 4 | Domain code has no framework, database or network import. It receives the clock and identifiers as inputs. |
| 5 | No floating-point arithmetic on money anywhere; only the money type of `packages/domain`. |
| 6 | The order state is changed only through the transition function of `packages/domain`, called from `orders`. |
| 7 | The ledger is written only through `ledger` posting templates. No module inserts ledger rows by itself. |
| 8 | Every provider (bank, SMS, WhatsApp, speech, LLM, carrier, push) sits behind a port defined by the owning module and has a sandbox or fake implementation. |
| 9 | No module calls a provider while holding a database transaction open (see section 5). |

## 3. Dependencies between modules

A module may call only modules with a **lower level** number. "Calls" means a synchronous call through a public interface, in the caller's transaction where it writes. Events are the other direction of coupling and are listed in section 4.

| Level | Module | May call | Reason |
|---|---|---|---|
| 0 | `audit` | none | Leaf. Everyone writes to it |
| 0 | `fees` | none (`packages/domain`) | Pure quotes |
| 0 | `bank-adapter` port | none | Only provider contact for money |
| 1 | `auth` | `audit` | Sessions and devices |
| 1 | `ledger` | `audit` | Postings and balances |
| 1 | `fx` | `bank-adapter` | Rates and quotes |
| 1 | `books` | `audit` | Own entries and counterparties |
| 2 | `kyc` | `auth`, `audit` | Levels and limits for a user |
| 2 | `notifications` | `auth`, `audit` | Contact details and preferences |
| 2 | `reporting` | `auth` | Seller display data for documents; everything else arrives by events |
| 2 | `inventory` | `books`, `audit` | Purchase as expense |
| 3 | `risk` | `kyc`, `auth`, `audit` | Verdicts need level and device facts |
| 3 | `links` | `kyc`, `fees`, `audit` | Per-order limit check, fee preview |
| 3 | `scores` | `books`, `kyc`, `audit` | Inputs for the two scores |
| 4 | `payments` | `ledger`, `bank-adapter`, `kyc`, `risk`, `audit` | Operations, payout account, payout risk |
| 4 | `passport` | `books`, `kyc`, `scores`, `audit` | Document content and consent |
| 5 | `orders` | `links`, `kyc`, `risk`, `fees`, `fx`, `ledger`, `payments`, `audit` | Checkout orchestration and state machine host |
| 5 | `wallet` | `ledger`, `payments`, `kyc`, `risk`, `fx`, `audit` | Top-up, conversion, withdrawal checks |
| 6 | `cards` | `ledger`, `wallet`, `kyc`, `risk`, `bank-adapter`, `audit` | Spend from `AVAILABLE` |
| 6 | `shipping` | `orders`, `audit` | Proof submission moves the order to `SHIPPED` |
| 7 | `disputes` | `orders`, `shipping`, `audit` | Freeze, refund, release commands; tracking evidence |
| 8 | `agents` | `links`, `books`, `inventory`, `reporting`, `fees`, `fx`, `orders` (read only), `disputes`, `kyc`, `notifications`, `audit` | Tools call the same application services as the API, as the user |
| 9 | `gateway` | `auth`, `audit`, and the public interface of any module | Edge: routes inbound webhooks and enforces cross-cutting rules |

Forbidden by design, even though technically possible: `agents` calling `ledger`, `payments`, `wallet` or `cards`; any module calling `agents`; `reporting` reading other modules' tables.

```mermaid
flowchart BT
  ledger --> audit
  auth --> audit
  kyc --> auth
  risk --> kyc
  links --> kyc
  links --> fees
  fx --> bankadapter["bank-adapter port"]
  payments --> ledger
  payments --> bankadapter
  payments --> risk
  orders --> links
  orders --> risk
  orders --> payments
  orders --> fx
  wallet --> payments
  cards --> wallet
  shipping --> orders
  disputes --> orders
  disputes --> shipping
  scores --> books
  passport --> scores
  agents --> disputes
  agents --> links
  agents --> books
  gateway --> agents
```

The diagram shows the main spine only. The table is authoritative.

## 4. Public interfaces, events published, events consumed

Interfaces are described by what they do. The exact operations are the OpenAPI file and the module `index` exports. Event names are in the catalog in [05-api-and-events.md](05-api-and-events.md).

| Module | Public interface (main operations) | Publishes | Consumes |
|---|---|---|---|
| `auth` | Request and verify OTP; issue, rotate and revoke sessions; bind and revoke devices; step-up challenge and verify; get and update profile; look up contact details | `user.registered`, `device.bound`, `device.revoked` | none |
| `kyc` | Get status; register document; submit; decide case (ops); `checkLimits`; get verified payout account; attach recommendation | `kyc.submitted`, `kyc.decided`, `kyc.level.changed` | `order.released`, `dispute.decided` (for `BR-KYC-03` eligibility), `agent.recommendation.created` |
| `risk` | `assessRisk` for order, payout and sign-in; manage rules; open and decide cases; seller review state; buyer block list | `risk.case.opened`, `risk.seller.review.started`, `risk.buyer.blocked` | `order.paid`, `dispute.opened`, `dispute.decided`, `chargeback.opened`, `device.bound`, `kyc.decided` |
| `orders` | Create order from link; start payment; ship; signal delivery; confirm; cancel; request refund; apply dispute freeze and decision; manual review decision; read order and events; timers | `order.created`, `order.payment.started`, `order.payment.abandoned`, `order.paid`, `order.shipped`, `order.delivery.signalled`, `order.confirmed`, `order.released`, `order.cancelled`, `order.expired`, `order.refunded`, `order.disputed`, `order.manual.review.required`, `order.reminder.due` | `payment.captured`, `payment.failed`, `release.settled`, `release.failed`, `refund.settled`, `refund.failed`, `shipment.delivered`, `dispute.decided`, `link.expired` |
| `ledger` | Post by template (joins caller's transaction); read balances and lines; reverse a posting; integrity check; run and read reconciliation | `ledger.posted`, `reconciliation.completed`, `reconciliation.mismatch` | none (called synchronously) |
| `payments` | Request charge, release, refund, payout; get operation; handle verified partner events; chargeback intake; payout accounts use | `payment.captured`, `payment.failed`, `release.settled`, `release.failed`, `refund.settled`, `refund.failed`, `payout.settled`, `payout.failed`, `chargeback.opened`, `chargeback.closed` | none (command driven; partner events arrive through `gateway`) |
| `wallet` | Get balances and history; request top-up instructions; quote and execute conversion; set auto-payout; freeze and unfreeze | `wallet.topup.settled`, `wallet.conversion.completed`, `wallet.frozen`, `wallet.unfrozen` | `kyc.level.changed`, `reconciliation.mismatch`, `chargeback.opened`, `payout.settled` |
| `cards` | Issue; freeze, unfreeze, terminate, replace; set limits; secret session; decide authorization; confirm 3-D Secure | `card.issued`, `card.state.changed`, `card.authorization.decided`, `card.spend.settled` | `kyc.level.changed`, `wallet.frozen` |
| `links` | Create, update, disable; public link data; reserve and release quantity | `link.created`, `link.updated`, `link.expired`, `link.disabled` | `order.created`, `order.expired`, `order.cancelled`, `order.refunded` |
| `shipping` | Submit proof; get shipment; process carrier update; declare delivery | `shipment.proof.submitted`, `shipment.tracking.updated`, `shipment.delivered` | `order.paid`, `order.cancelled` |
| `fees` | Quote fee for an amount and version | none | none |
| `fx` | Indicative rate; create and validate quote | none | none |
| `reporting` | Dashboard; transaction list and detail; receipt and invoice documents; exports | none | `order.*`, `payment.*`, `payout.*`, `refund.*`, `link.*`, `shipment.*`, `wallet.*`, `card.spend.settled`, `dispute.*` |
| `notifications` | Send by template and recipient; in-app list; preferences; delivery receipts | `notification.sent`, `notification.failed` | Most `order.*`, `payment.*`, `payout.*`, `dispute.*`, `kyc.*`, `card.*`, `wallet.*`, `link.expired`, `inventory.stock.low`, `passport.generated` |
| `books` | Create, version and void entries; attach evidence; counterparties and their ledger; summaries; batch sync | `books.entry.created`, `books.entry.voided` | `order.released`, `order.refunded`, `card.spend.settled`, `chargeback.opened` |
| `inventory` | Items, movements, stock levels | `inventory.stock.low` | `books.entry.created`, `order.paid`, `order.cancelled`, `order.refunded` |
| `passport` | Generate and sign; verify; consent grant and withdraw; partner share | `passport.generated`, `consent.granted`, `consent.withdrawn`, `partner.share.created` | none |
| `scores` | Compute and read BHS and FRS; plan; Academy pick | `score.computed` | `books.entry.created`, `kyc.decided`, `passport.generated`, `dispute.decided` |
| `agents` | Conversations, proposals, confirmation, transcription jobs, collections batches, helper runs | `agent.proposal.created`, `agent.proposal.confirmed`, `agent.proposal.rejected`, `agent.recommendation.created` | `kyc.submitted`, `dispute.opened`, `dispute.seller.responded` |
| `disputes` | Open; add evidence; seller response; decide; appeal; read; deadlines | `dispute.opened`, `dispute.seller.responded`, `dispute.decided`, `dispute.appealed`, `dispute.closed` | `order.delivery.signalled`, `order.released`, `order.refunded`, `shipment.tracking.updated`, `agent.recommendation.created` |
| `audit` | Record entry; query (compliance only); export; verify chain | none | none |
| `gateway` | Idempotency interceptor; rate limiter; API key guard; request context; webhook intake and dispatch; outbound webhook delivery; environment descriptor | `webhook.endpoint.disabled` | Selected `order.*`, `payout.*`, `dispute.*` for outbound webhooks (S-05) |

## 5. Transaction boundaries

One rule shapes everything: **a database transaction never waits on the outside world.** A partner, SMS or model call takes unbounded time and cannot be rolled back.

### 5.1 The command pattern

Every state-changing use case follows these steps in one transaction:

1. Gateway checks the idempotency key (`BR-SEC-08`). A known key returns the stored response and stops.
2. The use case loads the aggregate with its version number.
3. Authorization and limit checks run (`kyc.checkLimits`, `risk.assessRisk`, ownership).
4. The pure transition function of `packages/domain` decides the new state or rejects the command.
5. The new state is written with a check on the version number.
6. An immutable order event is appended.
7. If money moves, a ledger posting is written through a template, in the same transaction.
8. Outbox rows are appended for every event to be published.
9. An audit entry is written where a rule requires it (ops access, agent action, sensitive change).
10. The idempotency record is completed with the response.
11. Commit. After commit, the outbox relay delivers events and workers perform side effects.

### 5.2 Intent first, execution after

Calls to the partner follow a two-transaction pattern:

| Step | Transaction | What happens |
|---|---|---|
| 1 | T1 (caller's command) | Write a `payment_operations` row in `PENDING`, with a unique reference that is also used as the partner's idempotency reference. Commit with the state change. |
| 2 | none | The `partner-ops` worker claims the operation and calls the partner. No lock is held. |
| 3 | T2 | Record the result: `SUBMITTED`, `SUCCEEDED`, or `FAILED`. Publish the matching event. An unclear result (timeout) becomes `UNKNOWN` and is resolved by status lookup and, at the latest, by reconciliation. |
| 4 | T3 (consumer) | `orders` consumes the event and applies the state change and the ledger posting. Consumers are idempotent by event identifier. |

Because the same reference is used on every retry, the partner cannot execute an operation twice.

### 5.3 Where the ledger posting happens

| Moment | Who posts | In which transaction |
|---|---|---|
| Payment captured | `orders`, on `payment.captured`, together with the move to `PAID_HELD` | T3 |
| Release settled | `orders`, on `release.settled`, with the move to `RELEASED` (`BR-WAL-03`) | T3 |
| Refund settled | `orders`, on `refund.settled`, with the move to a refunded state | T3 |
| Payout requested | `payments`, `AVAILABLE` to `PENDING_OUT`, with the operation | T1 |
| Payout settled or failed | `payments`, `PENDING_OUT` cleared or returned | T2 |
| Top-up, conversion | `wallet` | Same command as the operation |
| Card authorization and settlement | `cards` | Authorization decision transaction; settlement event |

The posting templates and the chart of accounts are defined in [Wallet and ledger rules](../01-business-logic/04-wallet-and-ledger-rules.md). The physical tables are in [04-data-model.md](04-data-model.md).

## 6. Timers and jobs

Order timers follow `ADR-007`: a row in `order_timers` is the truth; a delayed job is an optimisation; a periodic reconciler is the safety net. Handlers re-read the order and act only if the state still matches, so late or duplicate firing is harmless.

| Job | Trigger | Queue | Source rule |
|---|---|---|---|
| Payment abandon (return to `CREATED`) | 30 min after payment start | `timers` | `BR-ORD-02` |
| Link expiry | 7 days after link creation | `timers` | `BR-ORD-01` |
| Ship reminder, buyer cancel right, automatic cancel and refund | 5 days and 10 days after `PAID_HELD` | `timers` | `BR-ORD-03` |
| Automatic confirmation | 5 days after `DELIVERED_PENDING` | `timers` | `BR-ORD-04` |
| Ask buyer, then manual review | 21 days after shipping, then 5 more | `timers` | `BR-ORD-05` |
| Maximum hold alert | 45 days after payment | `timers` | `BR-ORD-07` |
| Dispute deadlines | Seller response, ops decision, appeal | `timers` | `BR-DSP-02` to `BR-DSP-04` |
| KYC review SLA warning | 24 hours after submission | `timers` | `BR-KYC-01` |
| Timer reconciler | Every 60 seconds real time (every 2 seconds in accelerated mode) | `scheduled` | `BR-NFR-03` |
| Outbox relay | Continuous poll, 500 ms interval, plus a nudge after commit | `outbox-relay` | `ADR-008` |
| Partner operation executor and status poller | On new operation; poll `SUBMITTED` and `UNKNOWN` every 60 seconds | `partner-ops` | [06](06-partner-bank-integration.md) |
| Partner reconciliation | Daily, 02:00 UTC `[PROPOSED]` | `reconciliation` | `BR-WAL-10` |
| Ledger integrity check | Hourly: all postings balanced, balances equal sums | `scheduled` | Money correctness target ([01](01-system-overview.md)) |
| Outbound webhook delivery and retries | On event; retry schedule in the API file | `webhooks-out` | `BR-SEC-09` |
| Notification delivery and fallback | On event | `notifications` | `ADR-012` |
| Document generation (PDF) | On request | `documents` | S-01, S-13 |
| Agent and speech jobs | On request | `agents`, `speech` | [07](07-ai-architecture.md) |
| Collections batch preparation | Daily 08:00 Africa/Tunis | `agents` | `BR-AI-09` |
| Score recompute | Weekly and after new entries | `scheduled` | `BR-SCR-01` |
| Dormant wallet reminder | Daily scan | `scheduled` | `BR-WAL-11` |
| Retention and cleanup | Daily | `scheduled` | [04](04-data-model.md) |

Retry policy for all jobs: exponential backoff with jitter, a maximum number of attempts per queue (money queues 12, others 5), then a dead-letter queue that raises an alert. A dead-lettered money job is never deleted automatically.

Queue isolation: money queues (`timers`, `partner-ops`, `outbox-relay`, `reconciliation`) run in a worker group separate from AI and document queues, so a spike in speech or PDF work cannot delay a release.

## 7. Concurrency control

| Concern | Mechanism |
|---|---|
| Two actions on one order | Optimistic locking with a version number. The loser reloads and retries up to 3 times for system-originated work, or receives a conflict error for user-originated work |
| Same request twice | Idempotency record with a unique key per caller; a second arrival while the first runs gets an "in progress" error |
| Same timer fired twice | Timer row claimed with a compare-and-set on status; the second claim finds nothing |
| Same partner webhook twice | Unique partner event identifier in the inbox; second insert is a no-op |
| Two postings touching one balance | Balance rows locked in a fixed order (by account identifier) to prevent deadlock; the no-negative-balance check runs under the lock (`BR-WAL-04`) |
| Double release | A release operation has a natural key per order; a unique constraint allows exactly one |
| Refund racing a release | Both go through the same order version check; whichever commits first wins and the other is rejected by the state machine |
| Outbox relay in several workers | Rows are claimed in batches with row locks that skip rows already locked; each row has a status and attempt count |
| Long-running consumers | Handlers are short; heavy work is queued as a new job |

Isolation level is the database default (read committed) with explicit locks where listed above. Serializable isolation is not used, because lock rules are explicit and testable.

## 8. Error model

Errors have three layers.

| Layer | Kind | Example | Handling |
|---|---|---|---|
| Domain | Rule violation, deterministic | Invalid transition, limit exceeded, quote expired | Typed error with a stable code; no retry; mapped to a 4xx |
| Dependency | Provider or infrastructure | Partner timeout, SMS provider down, model unavailable | Classified `retriable`, `terminal` or `unknown`; money paths treat `unknown` as "ask, do not assume" |
| Defect | Bug | Null access, constraint violation we did not expect | Logged with trace identifier, generic 500 to client, alert if rate rises |

Every error has a stable machine code, an HTTP status, a safe human message key (translated by clients), and a trace identifier. Codes and the response shape are in [05-api-and-events.md](05-api-and-events.md). Internal details, stack traces and partner error text are never returned to clients and never contain personal data (`BR-SEC-06`).

Partner errors are normalised once inside the adapter, so nothing outside it knows partner-specific codes (`ADR-009`).

## 9. Feature flags

Flags are rows in a configuration table with environment defaults, readable by clients through the app-config endpoint. They hide unfinished or risky features. They never relax a rule.

| Flag | Default | Controls |
|---|---|---|
| `wallet` | off in `local`, on in `sandbox` once S-08 is stable | S-08 screens and endpoints |
| `cards` | off until C-01 is stable | C-01, C-13 |
| `voice` | on after benchmark | S-06 |
| `assistant` | on after evaluation targets met | S-09 |
| `collections` | off until approved batches work | S-10 |
| `dispute_helper`, `kyc_precheck` | off by default | S-11, S-12 |
| `risk_rules_enforce` | `shadow` (log only) then `enforce` | S-03 |
| `books`, `inventory`, `passport`, `scores` | per cut line | S-02, S-07, S-13, C-07, C-08 |
| `public_api` | off | S-05 |
| `clock_controls` | on in `local`, `sandbox`, `staging`; absent in production | Sandbox clock endpoints |
| `ai_kill_switch` | off | Disables all model calls at once (`BR-AI-12`) |

Rules for flags: a flag is owned by one module; a flag that guards money behaviour changes only by an audited ops action; the order state machine and ledger have no flags.

## 10. Criteria for splitting a module out later

`ADR-004` lists the criteria. In practice, this is the likely order and the reasoning.

| Candidate | Likely trigger | Preconditions already in place |
|---|---|---|
| `agents` and the speech pipeline | CPU and latency profile differs; cost spikes; model-provider outages | Own queues; no inbound calls from other modules; tools call public interfaces only |
| `notifications` | Provider outages, high volume | Event driven; own tables |
| `reporting` | Heavy read load, PDF generation | Event-fed projections, no cross-table reads |
| `kyc` document handling | Compliance isolation of identity documents `[CONFIRM]` | Separate bucket and key; own tables |
| `payments` with `bank-adapter` | Partner requires an isolated integration zone `[CONFIRM]` | Port boundary; operations table; outbox |
| `orders` with `ledger` | Not recommended. They share a transaction by design; splitting needs sagas | n/a |

Before any split: the module must have no shared tables, all its calls must already be through public interfaces, and a contract test must exist for each interface.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-OPS-01 | Timer reconciler period | Every 60 seconds real time; every 2 seconds in accelerated mode | Supports `BR-NFR-03` |
| BR-OPS-02 | Optimistic-lock retries for system-originated commands | 3 attempts, then dead-letter | Defines behaviour under contention |
| BR-OPS-03 | Job retry policy | Exponential backoff with jitter; 12 attempts for money queues, 5 for others; dead-letter with alert; money jobs never auto-deleted | Reliability |
| BR-ORD-21 | A seller may cancel an order in `PAID_HELD` before shipping | Full refund; no fee (`BR-FEE-06`) | Needed for a seller who cannot fulfil; not in catalog |
| BR-ORD-22 | Delivery evidence attached by Ops during manual review (`BR-ORD-05`, `BR-ORD-07`) counts as delivery proof for `BR-ORD-08` | Evidence reference stored on the order event | Makes manual-review release possible without weakening `BR-ORD-08` |
| BR-OPS-04 | Hourly ledger integrity check | All postings balanced; cached balances equal sums; any failure freezes withdrawals and alerts | Extends `BR-WAL-10` between daily reconciliations |

## Open questions

1. Is the `bank-adapter` a separate module or a sub-package of `payments`? This file treats it as a sub-package with an exported port. The team split lists it separately.
2. Can a seller refund voluntarily after release, from `AVAILABLE`? `BR-WAL-04` forbids negative balances, so it would need a sufficient balance. Needs a rule from [Disputes, refunds and chargebacks](../01-business-logic/06-disputes-refunds-and-chargebacks.md).
3. Should the ledger posting for release wait for the partner's confirmation (this file) or be written when the order becomes `CONFIRMED` with the partner step following? The first keeps the ledger a mirror of reality; the second shows sellers the balance sooner.
4. Who owns `checkLimits`: `kyc` (this file) or `risk`? The team split names P2 for both.
5. Do we want a read replica for ops queries from the start, or after the first performance test?
