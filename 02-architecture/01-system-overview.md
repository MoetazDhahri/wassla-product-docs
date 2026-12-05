# System Overview

Purpose: show the whole Wassla system on one page: who uses it, what it is made of, what it talks to, how the happy path flows, and which quality targets it must meet.
Owner: P2
Related: [Backend architecture](02-backend-architecture.md) · [Mobile architecture](03-mobile-architecture.md) · [Data model](04-data-model.md) · [API and events](05-api-and-events.md) · [Partner bank integration](06-partner-bank-integration.md) · [AI architecture](07-ai-architecture.md) · [Security and privacy](08-security-and-privacy.md) · [Infrastructure and observability](09-infrastructure-and-observability.md) · [Testing and quality](10-testing-and-quality.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [ADR-004](../04-decisions/ADR-004-modular-monolith.md) · [ADR-005](../04-decisions/ADR-005-partner-held-funds-wallet-and-cards.md)

This file is the map. Detail lives in the other nine architecture files. Where a number comes from the rules catalog it is named by rule ID. Numbers that are new here are tagged `[PROPOSED]` and listed in "Proposed catalog additions" at the end.

---

## 1. Scope and reading guide

Wassla lets a Tunisian seller (Hamdi, olive-oil producer in Kef) sell to a buyer abroad (Claire, in Lyon). Claire pays by card on a page hosted by the partner bank. The partner holds the money. Hamdi ships. Claire confirms, or the clock confirms for her, and the money is released (`BR-ORD-08`). Around this core sit the wallet (S-08), virtual cards (C-01), bookkeeping (S-02), Passport (S-13) and AI agents (S-06, S-09 to S-12).

Everything runs against a **sandbox bank** until a partner agreement and legal review exist. The `production` environment is not enabled (see section 8).

| Question | Go to |
|---|---|
| What are the parts and who talks to whom? | this file |
| How is the server organised inside? | [02-backend-architecture.md](02-backend-architecture.md) |
| How is the phone app organised? | [03-mobile-architecture.md](03-mobile-architecture.md) |
| What is stored where? | [04-data-model.md](04-data-model.md) |
| What does the API look like? | [05-api-and-events.md](05-api-and-events.md) |
| How do we talk to the bank? | [06-partner-bank-integration.md](06-partner-bank-integration.md) |

## 2. Context diagram

```mermaid
flowchart LR
  Seller["Seller (Hamdi)<br/>phone only"]
  Buyer["Buyer (Claire)<br/>mobile browser, no account"]
  Ops["Ops and admin staff"]
  Lender["Lender or bank<br/>(consent-based view, C-06)"]
  DevClient["Seller's own systems<br/>(API key and webhooks, S-05)"]

  subgraph W["Wassla platform"]
    Sys["Wassla system<br/>(mobile app, checkout web, ops console, API, worker)"]
  end

  Partner["Partner bank<br/>(sandbox in v1)"]
  Msg["SMS, WhatsApp and email providers"]
  Push["Push services<br/>(FCM and APNs via Expo push)"]
  STT["Speech-to-text provider"]
  LLM["LLM provider<br/>(Anthropic API)"]
  Carrier["Carrier tracking provider"]

  Seller --> Sys
  Buyer --> Sys
  Ops --> Sys
  Lender --> Sys
  DevClient <--> Sys
  Sys <--> Partner
  Sys --> Msg
  Sys --> Push
  Sys --> STT
  Sys --> LLM
  Carrier --> Sys
  Sys --> Carrier
```

## 3. Actors

| Actor | Who | Channel | Authentication | Notes |
|---|---|---|---|---|
| Seller | Tunisian producer or artisan, KYC level L0 to L3 | Mobile app | Phone number and OTP (M-01), optional biometric and device binding (S-14) | Primary user; sees only own data (`BR-SEC-05`) |
| Buyer | Person abroad paying through a link | Checkout web page, emailed or WhatsApp links | None. A signed, order-scoped link token | No account, no install (`ADR-003`) |
| Ops agent | Operations staff deciding disputes and verifications | Ops console | Staff sign-in with multi-factor | Every access audited (`BR-SEC-05`) |
| Ops reviewer | Second reviewer for appeals and four-eyes actions | Ops console | As above | Must differ from the first decider (`BR-DSP-04`) |
| Admin | Technical or compliance user | Ops console | As above, narrower population | Configuration and audit export |
| Seller integration | Seller's own software | Public API | API key with scopes (S-05) | Same endpoints as the app, reduced scope |
| Lender | Bank or financing partner receiving a consented file | Shared file view | Time-limited token (`BR-CON-01`) | Read-only, expires in 30 days |
| AI agent | Assistant, Collections, Dispute helper, KYC pre-check | Inside the API | Delegated principal, never above the user | See [07-ai-architecture.md](07-ai-architecture.md) |

## 4. Containers

A container here is a deployable or runnable unit. The first six are code we write. The last three are managed services.

| Container | Technology | Responsibility | Owner | Scales by |
|---|---|---|---|---|
| Mobile app (`apps/mobile`) | React Native, Expo, TypeScript | Seller experience, offline queue, voice and camera capture | P3 | Not applicable (runs on phones) |
| Checkout web (`apps/checkout-web`) | Next.js with server rendering | Buyer page in `ar`, `fr`, `en`; link preview for chat apps; buyer actions | P3 | Stateless instances |
| Ops console (`apps/ops-console`) | Next.js | Queues for orders, verification, disputes, risk, reconciliation, audit | P2 | Stateless instances (low load) |
| API (`apps/api`, HTTP process) | NestJS modular monolith on Node.js | All synchronous requests, inbound webhooks, authentication | P1 to P4 | Stateless instances behind a load balancer |
| Worker (`apps/api`, worker process) | Same code base, different entry point | Timers, outbox relay, partner operations, notifications, documents, AI jobs, reconciliation | P1 to P4 | Per queue, by depth |
| PostgreSQL 16 | Managed database | System of record: orders, ledger, events, outbox, audit | P1 and P2 | Vertical first, then read replica |
| Redis | Managed cache and queue store | BullMQ queues, rate-limit counters, short-lived caches | P2 | Vertical |
| Object storage | S3-compatible, private | KYC documents, parcel and receipt photos, evidence, PDFs, voice audio (short-lived) | P2 | Managed |

Shared packages (`packages/domain`, `packages/api-client`, `packages/ui`, `packages/design-tokens`, `packages/config`) are libraries, not containers. `packages/domain` contains the money type, the order state machine, the fee and FX functions and the shared types. It has no framework dependency (`ADR-004`).

```mermaid
flowchart TB
  subgraph Clients
    M["Mobile app"]
    C["Checkout web"]
    O["Ops console"]
  end
  subgraph Server["apps/api"]
    A["API process<br/>(NestJS modules)"]
    Wk["Worker process<br/>(same modules)"]
  end
  DB[("PostgreSQL 16")]
  R[("Redis<br/>BullMQ")]
  S[("Object storage<br/>private")]
  M -->|"HTTPS REST"| A
  C -->|"HTTPS REST"| A
  O -->|"HTTPS REST"| A
  A --> DB
  A --> R
  A --> S
  Wk --> DB
  Wk --> R
  Wk --> S
  A -->|"adapter"| P["Partner bank"]
  Wk -->|"adapter"| P
  P -->|"signed webhooks"| A
```

## 5. External systems

| System | Used for | Direction | Failure behaviour | Detail |
|---|---|---|---|---|
| Partner bank | Hosted card page, escrow holding, release, refund, payout, wallet, cards, statements, FX rate | Both (inbound webhooks verified) | Money operations retry with the same partner reference; nothing is assumed settled until confirmed; reconciliation finds the rest | [06](06-partner-bank-integration.md) |
| SMS provider | OTP and fallback notifications | Outbound, delivery receipts inbound | Second provider fallback `[PROPOSED]`; OTP request fails visibly | [05](05-api-and-events.md), [08](08-security-and-privacy.md) |
| WhatsApp provider | Buyer and seller notifications, template messages | Outbound, receipts inbound | Fall back to email or SMS (`ADR-012`) | [05](05-api-and-events.md) |
| Email provider | Receipts, buyer links, invoices | Outbound | Retry, then show in-app status | [05](05-api-and-events.md) |
| Push services | Seller notifications through Expo push, then FCM or APNs | Outbound | In-app list always has the item | [03](03-mobile-architecture.md) |
| Speech-to-text | Darija transcription (S-06) | Outbound | Second provider, then typed input (`BR-AI-12`) | [07](07-ai-architecture.md) |
| LLM provider | Assistant, agents, parsing and classification (S-09 to S-12) | Outbound | Manual entry keeps working (`BR-AI-12`) | [07](07-ai-architecture.md) |
| Carrier tracking | Delivery signal (`BR-ORD-09`) | Inbound updates and outbound lookups | Buyer "It arrived" and the clock remain as signals | [06](06-partner-bank-integration.md) and [05](05-api-and-events.md) |
| Error tracking and telemetry backend | Traces, metrics, errors | Outbound | Telemetry loss never blocks a request | [09](09-infrastructure-and-observability.md) |

## 6. Happy path, end to end

The sequence below follows Hamdi and Claire from link to released money, with the 80 euro example of `BR-FEE-08`. Each arrow that changes state writes an order event, a ledger posting where money moves, and an outbox row in one database transaction (`ADR-007`, `ADR-008`).

```mermaid
sequenceDiagram
  autonumber
  actor H as Hamdi (mobile app)
  participant API as API
  participant W as Worker
  participant DB as PostgreSQL
  actor Cl as Claire (checkout web)
  participant P as Partner bank
  participant N as Notification providers
  participant T as Carrier tracking

  H->>API: Create payment link (idempotency key)
  API->>DB: Check limits, save link, outbox link.created
  API-->>H: Link URL, QR, preview data
  H->>Cl: Share link in WhatsApp
  Cl->>API: Open link page, create order (email, address)
  API->>DB: Risk check, create order CREATED, event
  Cl->>API: Start payment
  API->>DB: Order AWAITING_PAYMENT, payment operation PENDING, timer 30 min
  W->>P: Create charge (partner reference = operation id)
  P-->>Cl: Hosted card page (redirect)
  Cl->>P: Enters card details on partner page
  P->>API: Signed webhook charge succeeded
  API->>DB: Verify signature, dedupe, record payment captured, outbox
  W->>DB: Order consumes event: PAID_HELD, ledger posting held, outbox
  W->>N: Notify Hamdi (push, WhatsApp) and Claire (email)
  H->>API: Submit shipping proof (carrier, tracking, 2 photos)
  API->>DB: Order SHIPPED, timer 21 days, event
  T->>API: Tracking says delivered
  API->>DB: Order DELIVERED_PENDING, timer 5 days
  W->>N: Ask Claire to confirm
  Cl->>API: It arrived
  API->>DB: Order CONFIRMED, payment operation release PENDING
  W->>P: Release instruction
  P->>API: Webhook release succeeded
  API->>DB: Record release settled, outbox
  W->>DB: Order RELEASED, ledger posting release (net to AVAILABLE, fee to revenue)
  W->>N: Notify Hamdi: money available
  H->>API: Request payout to own RIB (step-up)
  API->>DB: AVAILABLE to PENDING_OUT, payment operation payout
  W->>P: Payout instruction
  P->>API: Webhook payout settled
  API->>DB: PENDING_OUT cleared, outbox payout.settled
```

Alternative branches at the same points:

| Branch | Trigger | Result | Rule |
|---|---|---|---|
| Payment abandoned | Started payment not completed in 30 minutes | Back to `CREATED` | `BR-ORD-02` |
| Link unpaid | 7 days after link creation | `EXPIRED` | `BR-ORD-01` |
| Seller does not ship | 5 days, then 10 days | Buyer may cancel, then automatic cancel and refund | `BR-ORD-03` |
| Buyer silent after delivery | 5 days | Automatic confirmation | `BR-ORD-04` |
| No delivery signal | 21 days, then 5 more | Buyer asked, then manual review | `BR-ORD-05` |
| Buyer reports a problem | Dispute opened | Release frozen | `BR-DSP-01` |
| Maximum hold reached | 45 days from payment | Human decision required | `BR-ORD-07` |
| Seller chose TND | Release day | Conversion at the partner rate, shown before release | `BR-FX-02`, `BR-FX-03` |

## 7. Quality attributes

All targets below are `[PROPOSED]`, grouped under `BR-NFR-*` in the catalog additions. They apply to the pilot design load: 1,000 sellers, 200 orders per day, a peak of 20 requests per second, and are verified at ten times that load in the performance tests ([10-testing-and-quality.md](10-testing-and-quality.md)).

| Attribute | Target | How it is measured | Primary mechanism |
|---|---|---|---|
| Money correctness | 100% of postings balanced; 0 negative customer balances; 0 unexplained reconciliation differences | Property tests, nightly integrity job, daily reconciliation | Double-entry ledger, database constraints (`BR-WAL-04`, `BR-WAL-10`) |
| Idempotency | A repeated state-changing request never repeats its effect | Replay tests at every endpoint | Idempotency keys (`BR-SEC-08`) |
| Timer accuracy | Real clock: fires within 60 seconds of due. Accelerated clock: within 5 seconds real time | Timer lag metric | Delayed jobs plus periodic reconciler |
| API latency (excluding partner calls) | Reads p95 at most 300 ms; writes p95 at most 600 ms, at the edge | Traces at the load balancer | Indexed queries, no partner call inside a transaction |
| Event delivery | Outbox publish lag p95 at most 5 seconds, p99 at most 30 seconds | Outbox lag metric | Polling relay with batch claim |
| Checkout page | Largest paint at most 2.5 s at p75 on a mid-range phone over 4G; first-load script at most 150 KB compressed | Synthetic and field measurement | Server rendering, no tracking scripts |
| Mobile start | Cold start at most 3 s at p75 on the reference low-end Android | Device-lab run each release | Budgets in [03-mobile-architecture.md](03-mobile-architecture.md) |
| Voice to draft link | At most 8 s at p75 after recording stops, so that `BR-DEM-04` (60 seconds in total) is met | Speech pipeline traces | Fast model for parsing, short audio |
| Availability | Sandbox and staging: 99.5% monthly. Production target set before launch `[CONFIRM]` | Uptime probes | Stateless instances, managed database with standby |
| Recovery | Data loss at most 5 minutes; service back within 4 hours | Restore drill each month | Point-in-time recovery, infrastructure as code |
| Privacy | 0 personal data in logs (`BR-SEC-06`); 0 secrets in repository | Log sampling test, secret scanning | Logger allow-list, scanning in CI |
| Security | No open critical or high finding at demo freeze | Scans and penetration test | See [08-security-and-privacy.md](08-security-and-privacy.md) |
| Accessibility | Checkout meets WCAG 2.2 level AA `[PROPOSED]`; text scales to 200% in all three languages | Automated and manual tests | Design system |
| Observability | Every request carries a trace identifier from client to database | Trace completeness check | OpenTelemetry |
| AI cost | At most 0.50 EUR per active seller per month at pilot usage `[PROPOSED]` | Cost meter per run | Fast model for parsing, prompt caching, budgets |

## 8. Deployment view (summary)

| Environment | Purpose | Data | Clock | Banner | Bank |
|---|---|---|---|---|---|
| `local` | Developer machine, containers for database, cache, storage | Fixtures | Real or manual | Yes | Sandbox bank in process |
| `sandbox` | Demo and pilot rehearsals | Synthetic only | Accelerated (`BR-DEM-02`) | Yes (`BR-DEM-01`, M-26) | Sandbox bank |
| `staging` | Release candidate checks, penetration test, load test | Synthetic only | Real, with manual advance for tests | Yes | Sandbox bank, later partner test environment |
| `production` | Not enabled until the partner agreement and legal review exist `[CONFIRM]` | n/a | Real | No | Real partner |

Hosting is containers on a managed cloud in an EU region, pending legal advice on data location (`BR-SEC-10`, `[CONFIRM]`). The API and worker run as separate container groups from one image. PostgreSQL, Redis and object storage are managed services in the same region. The full topology, pipelines and runbooks are in [09-infrastructure-and-observability.md](09-infrastructure-and-observability.md).

The simulation banner is driven by the environment descriptor returned by the API, not by a client build flag, so a client can never forget to show it (M-26, `ADR-020`).

## 9. Cross-cutting principles

| Principle | Where it is enforced |
|---|---|
| Money is integers in minor units, with a currency | `packages/domain` money type; database checks ([04](04-data-model.md)) |
| Every money movement is a balanced posting; every state change is an immutable event | Ledger module; order events ([02](02-backend-architecture.md)) |
| Every state-changing request carries an idempotency key | Gateway module ([05](05-api-and-events.md)) |
| Events leave through the outbox only | Transactional outbox ([05](05-api-and-events.md)) |
| AI never moves money; a human confirms on a screen | Tool registry and confirmation gate ([07](07-ai-architecture.md)) |
| Card details never reach Wassla servers | Partner hosted page and secure widget ([06](06-partner-bank-integration.md)) |
| Everything simulated says so | Environment descriptor and banner ([03](03-mobile-architecture.md)) |
| The product name lives in one configuration | `packages/config` brand configuration ([03](03-mobile-architecture.md)) |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-NFR-01 | Pilot design load | 1,000 sellers, 200 orders per day, peak 20 requests per second; tests at 10 times | Gives every performance target a basis |
| BR-NFR-02 | API latency at the edge, excluding partner calls | Reads p95 at most 300 ms; writes p95 at most 600 ms | Testable target |
| BR-NFR-03 | Timer accuracy | Real clock: within 60 seconds of due; accelerated clock: within 5 seconds real time | Makes `BR-ORD-01` to `BR-ORD-07` checkable |
| BR-NFR-04 | Outbox publish lag | p95 at most 5 seconds; p99 at most 30 seconds | Alerts and tests |
| BR-NFR-05 | Checkout page speed | Largest paint at most 2.5 s at p75, mid-range phone on 4G; first-load script at most 150 KB compressed | Buyers arrive from chat apps on mobile data |
| BR-NFR-06 | Availability | 99.5% monthly in sandbox and staging; production target `[CONFIRM]` | No production yet |
| BR-NFR-07 | Recovery objectives | Data loss at most 5 minutes; recovery time at most 4 hours | Drives backup design |
| BR-NFR-08 | Voice to draft link latency | At most 8 seconds at p75 after recording stops | Supports `BR-DEM-04` |
| BR-NFR-09 | AI cost ceiling | At most 0.50 EUR per active seller per month at pilot usage | Cost control |
| BR-NFR-10 | Checkout accessibility | WCAG 2.2 level AA; text scales to 200% | Accessibility target |
| BR-ORD-20 | When an order is created | An order is created when the buyer submits details on the checkout page (state `CREATED`), not when the seller creates the link. A link expires 7 days after its creation (`BR-ORD-01`); orders still in `CREATED` at that moment move to `EXPIRED`; an order already in `AWAITING_PAYMENT` may finish within the 30-minute window of `BR-ORD-02` | The catalog and glossary read differently ("order created when a buyer pays" versus a `CREATED` state and a 7-day expiry); this fixes one reading |

## Open questions

1. Is the order created at link creation or at checkout? This file assumes checkout (`BR-ORD-20`). The escrow lifecycle file should confirm.
2. Does the partner offer a real-time decision webhook for card authorizations, or does it hold the card balance itself? This changes the card availability target ([06-partner-bank-integration.md](06-partner-bank-integration.md)).
3. Which EU region and cloud provider? Depends on the data-location advice (`BR-SEC-10`).
4. Which SMS and WhatsApp providers can reach Tunisian numbers at acceptable delivery rates? Needs a short trial.
5. Is a 99.5% availability target acceptable for the demo, given that the demo has fixed time slots? A freeze window may be better than a percentage.
