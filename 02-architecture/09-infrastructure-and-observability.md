# Infrastructure and Observability

**Purpose:** define the environments, topology, deployment, scaling, backup and disaster recovery, and the observability and alerting model that keep the money path trustworthy, from the hackathon sandbox to the first AWS pilot.
**Owner:** P2 (Trust & Platform)
**Related:** [System overview](01-system-overview.md) · [Backend architecture](02-backend-architecture.md) · [API and events](05-api-and-events.md) · [Partner integration](06-partner-bank-integration.md) · [Security and privacy](08-security-and-privacy.md) · [Testing and quality](10-testing-and-quality.md) · [Tech stack BOM](../08-engineering-spec/01-tech-stack-bill-of-materials.md) · [Infrastructure spec](../08-engineering-spec/05-infrastructure-spec.md) · [Decision closure register](../08-engineering-spec/11-decision-closure-register.md) · [Data residency](../04-decisions/ADR-015-data-residency-and-privacy.md) · [Idempotency and outbox](../04-decisions/ADR-008-idempotency-and-outbox.md)

---

> **Status:** the sandbox topology is `[v1]`. The pilot topology and all SLO numbers are `[PROPOSED]`; provider choices and regions are `[CONFIRM]`. No production workload runs until the pilot gate is passed.

## 1. Environments

| Environment | Purpose | Data | Bank | Clock | Access | Public |
|---|---|---|---|---|---|---|
| **Local** | Developer loop | Seed fixtures | Mock adapter | Real | Developer | No |
| **Sandbox** | Demo, testing, integration | Synthetic only (`BR-DEM-03`) | Partner sandbox, simulated | Accelerated `BR-DEM-02` | Team, invited testers | Yes, with banner |
| **Staging** | Pre-pilot rehearsal | Synthetic, reset weekly | Partner sandbox | Real or controlled | Team | Restricted |
| **Production** | Pilot and launch | Real | Partner production | Real | Ops with MFA | Yes |

Rules:

1. Production data never moves down. Sandbox and staging use synthetic data only.
2. Each environment has its own secrets, database, storage buckets and partner credentials.
3. The simulation banner and the sandbox controls exist only in sandbox; production has no clock control, no scenario switch and no reset button.
4. A build is promoted by artefact, not rebuilt, so staging tests the same image as production.
5. Staging must run the full acceptance suite before a production deploy.

## 2. Topology

```mermaid
flowchart TB
    subgraph Edge
        CF[Cloudflare DNS, TLS, WAF, rate limits]
    end
    subgraph Sandbox
        V[Vercel: checkout web and ops static]
        R[Railway: API, worker, PostgreSQL, Redis]
        O[Object storage: R2]
    end
    subgraph Pilot["Pilot (AWS eu-west-3)"]
        ALB[Application Load Balancer + WAF]
        API1[API tasks 2+]
        WK1[Worker tasks 2+]
        RDS[(RDS PostgreSQL 17 Multi-AZ)]
        EC[(ElastiCache Valkey 8)]
        S3[(S3 private buckets)]
        KMS[KMS + Secrets Manager]
    end
    CF --> V
    CF --> R
    CF --> ALB
    ALB --> API1
    API1 --> RDS
    API1 --> EC
    API1 --> S3
    WK1 --> RDS
    WK1 --> EC
    WK1 --> S3
    API1 --> KMS
    API1 -->|signed| Partner[Partner bank]
    Partner -->|signed webhook| ALB
    API1 --> Providers[Email, push, SMS, WhatsApp, AI, STT]
    R --> O
```

The API is stateless. The worker runs the outbox, timers, notifications, reconciliation and scheduled jobs. PostgreSQL is the source of truth; Redis holds queues, locks and rate-limit counters, never money. Object storage holds KYC files, evidence photos and exports, private and encrypted.

## 3. Sandbox

| Service | Choice | Notes |
|---|---|---|
| DNS, TLS, WAF | Cloudflare | Proxy, rate limits, bot rules, cache for static assets |
| Seller app | Expo builds; API hosted | Push via Expo |
| Buyer checkout | Next.js on Vercel | Server-rendered first paint; no ad scripts |
| Ops console | Static web app behind SSO | Restricted by IP allow-list if possible |
| API and worker | Railway containers | One API service, one worker service |
| Database | Railway PostgreSQL 17 | Daily snapshot; PITR if the plan allows |
| Queue | Railway Redis 8, `noeviction` | Separate logical namespaces |
| Object storage | Cloudflare R2 | Private buckets, signed URLs |
| AI, email, push, SMS | Provider APIs | Sandbox keys; no real recipients |

The sandbox is allowed to be simple. It must still isolate environments, keep secrets out of the repo, and prove the same code path as production.

## 4. Pilot target (AWS, eu-west-3)

| Layer | Choice | Sizing `[PROPOSED]` |
|---|---|---|
| Accounts | Root, `shared`, `staging`, `production` | Separate accounts, billing alerts |
| Region | `eu-west-3` (Paris) | ADR-015 `[CONFIRM]` |
| Network | VPC, 3 AZs, public + private subnets, NAT | No database in a public subnet |
| Load balancer | ALB + WAF | TLS via ACM, HTTP to HTTPS redirect |
| Compute | ECS Fargate | API 2 tasks, 0.5 vCPU / 1 GB; worker 2 tasks, 0.5 vCPU / 1 GB |
| Database | RDS PostgreSQL 17, Multi-AZ | `db.t4g.medium` start, gp3, PITR |
| Cache | ElastiCache Valkey 8 | One small node, Multi-AZ if available |
| Storage | S3 buckets, versioning, SSE-KMS | KYC, evidence, exports, backups |
| Keys | KMS + Secrets Manager | Per-environment keys |
| Observability | CloudWatch + Grafana Cloud + Sentry | OTel export |
| CDN/DNS | Cloudflare in front of ALB | WAF rules and rate limits |

Scaling starts vertically, then by task count. The first pilot does not need autoscaling beyond a target-tracking rule on CPU and request count. The database is the first bottleneck; read replicas and query tuning come before sharding.

## 5. Configuration and feature flags

| Flag | Purpose | Production |
|---|---|---|
| `APP_ENV` | local, sandbox, staging, production | Required |
| `SIMULATION_MODE` | Banner, clock control, scenario switch | Always off |
| `PARTNER_ADAPTER` | mock or sandbox or production | production |
| `AI_ENABLED` | Assistant and helpers | On, with fallback |
| `VOICE_ENABLED` | Voice capture | On, with fallback |
| `PAYOUTS_ENABLED` | Withdrawals | On after the pilot gate |
| `CARDS_ENABLED` | Card surface | Off until the Could wave |
| `NOTIFICATIONS_FALLBACK` | WhatsApp or SMS chain | Per provider approval |

Rules: flags are read from the environment, default to the safest value, and are never used to hide a broken release. A flag change is logged. Secrets are injected by the platform, never committed.

## 6. CI/CD and deployment

| Stage | What | Gate |
|---|---|---|
| 1 | Install from lockfile, lint, typecheck | Every push |
| 2 | Unit and property tests, OpenAPI lint | Every push |
| 3 | Build API, worker, checkout, ops | Every push |
| 4 | Contract and integration tests with services | Every pull request |
| 5 | E2E on the demo path | Before merge to main |
| 6 | Staging deploy from the main artefact | Automatic |
| 7 | Smoke and acceptance subset on staging | Required |
| 8 | Production deploy, canary or rolling | Manual approval |
| 9 | Post-deploy smoke, reconciliation check | Required; rollback on failure |

Rules: forward-only migrations; a migration is backward compatible for one release; rollback is an image rollback, not a database rollback unless the migration is explicitly reversible; a deploy is blocked if the error budget is exhausted.

## 7. Backup and disaster recovery

| Asset | Backup | Frequency | Retention | RPO | RTO |
|---|---|---|---|---|---|
| PostgreSQL | Automated snapshot + PITR | Continuous WAL | 7 days `[PROPOSED]` | 5 minutes | 4 hours |
| Object storage | Versioning + cross-region copy `[PROPOSED]` | Continuous | 30 days | 15 minutes | 4 hours |
| Redis | Not a source of truth | n/a | n/a | Rebuild from DB | 1 hour |
| Secrets | Secrets manager versioning | On change | 30 versions | 0 | 1 hour |
| IaC state | Remote state with locking | On change | 90 days | 0 | 1 hour |
| Configuration | IaC + secret versions | On change | Git history | 0 | 1 hour |

Drills: restore the database into a clean environment and run reconciliation; verify the object copy; rotate a secret; measure the actual RTO. A drill that has not been run in the last quarter is treated as failed.

## 8. Observability

| Signal | What | Tool | Retention |
|---|---|---|---|
| Logs | Structured JSON, request ID, redacted | CloudWatch / Grafana Loki | 30 days `[PROPOSED]` |
| Metrics | Counters, histograms, gauges | OTel → Grafana Cloud | 13 months |
| Traces | API, worker, partner calls, DB spans | OTel → Grafana Tempo | 7 days `[PROPOSED]` |
| Errors | Exceptions with release and user context, redacted | Sentry | 90 days |
| Audit | Actor, action, object, outcome | PostgreSQL + ops viewer | 24 months |
| Business | Orders, releases, disputes, reconciliation | Dashboards | 13 months |

Every request carries a request ID and, where relevant, an idempotency key and an order ID. Logs never contain OTP, card data, full RIB, full ID number or message bodies.

## 9. SLOs and alerts

| SLO | Target | Measurement |
|---|---|---|
| API availability | 99.9% monthly `[PROPOSED]` | Successful non-5xx / total |
| Checkout page availability | 99.9% | Successful first paint / total |
| Checkout p95 latency | Under 2.5 s | Server response + first paint |
| API read p95 | Under 300 ms | Server-side |
| API write p95 | Under 600 ms | Server-side |
| Outbox lag p95 | Under 5 s | Oldest unpublished event |
| Timer lag p95 | Under 60 s | Oldest due timer |
| Release after confirmation | Under 5 minutes p95 | Confirmed → posted |
| Notification delivery | 99% within 5 minutes for critical | Provider and in-app |
| Reconciliation | 100% of days match or explained | Daily job |

| Alert | Condition | Severity | Route |
|---|---|---|---|
| Reconciliation mismatch | Any unexplained difference | S1 | Ops + lead, freeze currency |
| Stuck order | `CONFIRMED` over 15 min | S2 | Ops + lead at 30 min |
| Outbox lag | Over 30 s | S2 | Ops |
| Timer lag | Over 60 s | S2 | Ops |
| Queue depth | Over 1,000 waiting or age over 5 min | S2 | Ops |
| Partner errors | Over 5% for 5 min or 3 timeouts | S2 | Ops + lead |
| API 5xx | Over 1% for 5 min | S2 | On-call |
| p95 latency | Above SLO for 10 min | S3 | On-call |
| KYC queue | 80% / 100% / 150% of 24 h | S2/S1 | Reviewer, lead, Admin |
| Dispute queue | 80% / 100% / 150% of 5 days | S2/S1 | Reviewer, lead, Admin |
| Chargeback deadline | 48 h before | S2 | Reviewer |
| AI budget | 80% / 100% of month | S3 | Lead |
| Notification failure | Over 10% in 15 min | S3 | Ops |
| Security anomaly | Card testing, replay, credential stuffing | S1 | Compliance |
| Backup failure | Any failed backup or drill | S2 | Lead |

Alert routing: the Ops console is the primary board; email and phone are for S1/S2. Every alert links to a runbook. An alert without a runbook is a bug in the alert.

## 10. Dashboards

1. **Money:** orders by state, held and released amounts, refunds, fees, suspense, reconciliation status.
2. **Reliability:** availability, latency, 5xx, outbox, timers, queues, DB and Redis health.
3. **Trust:** KYC queue, disputes by age, chargebacks, freezes, risk rule hits.
4. **Growth:** sellers, links, checkout conversion, activation, repeat use.
5. **AI:** calls, latency, cost, refusal rate, eval pass, fallback count.
6. **Notifications:** sent, delivered, failed, fallback, per channel and template.

Each dashboard shows the last 24 hours, 7 days and 30 days, and names its owner.

## 11. Cost and guardrails

| Environment | Estimated monthly `[PROPOSED]` | Guardrail |
|---|---|---|
| Sandbox | €100 to €200 | Budget alert at 80% |
| Staging | €100 to €250 | Scale to zero when idle where possible |
| Pilot | €400 to €900 | Budget alert; no oversized instances |
| Production after launch | Re-cost at pilot review | Unit cost per order tracked |

Biggest variable costs: AI tokens, SMS and WhatsApp, database size, and egress. AI has a per-user budget and a monthly cap. SMS is limited to critical events. Logs are sampled and retained briefly.

## 12. Sandbox controls

| Control | Purpose | Audit |
|---|---|---|
| Advance clock | Show timers and deadlines without waiting | Yes |
| Force partner outcome | Paid, declined, delayed, refunded | Yes |
| Reset scenario | Repeat the demo | Yes |
| Seed data | Known sellers, orders, disputes | Yes |
| Reconciliation view | Show the daily match | Yes |

Controls are behind the ops SSO, available only when `SIMULATION_MODE` is on, and every use is logged. Production builds remove the routes, not just the buttons.

## 13. Promotion to AWS (sandbox → pilot)

A checklist, not a date:

1. Legal and partner rows that block pilot are `Answered`.
2. The AWS account structure, VPC, RDS, S3, KMS and secrets exist through IaC.
3. The same artefact passes acceptance on staging on AWS.
4. Reconciliation runs clean for 14 days in sandbox and 7 days on staging.
5. Backup restore and secret rotation drills pass.
6. Load test at 10× design load passes within SLO.
7. Security review and penetration test criticals are fixed.
8. Runbooks and on-call are in place.
9. Data residency is confirmed.
10. The decision closure register records the promotion.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-INF-01 | Environments are isolated by account, database, bucket and secrets; production data never moves down | Rule | Prevents cross-contamination |
| BR-INF-02 | A build is promoted by immutable artefact, never rebuilt for production | Rule | Reproducibility |
| BR-INF-03 | Migrations are forward-only and backward compatible for one release | Rule | Safe rollback |
| BR-INF-04 | RPO is 5 minutes for the database and RTO is 4 hours for the money path | 5 min / 4 h | Pilot commitment |
| BR-INF-05 | A restore drill runs before pilot and quarterly after | Quarterly | Backup that is never tested is not a backup |
| BR-INF-06 | Every alert links to a runbook and names an owner | Rule | Actionable operations |
| BR-INF-07 | Simulation controls are compiled out of production builds, not only hidden | Rule | Prevents accidental control |
| BR-INF-08 | AI, SMS and WhatsApp have monthly budgets with alerts at 80% and 100% | 80 / 100% | Cost control |

## Open questions

1. Is `eu-west-3` the right region, or does the partner require a Tunisian or another EU region?
2. Does the pilot run on Railway longer than planned, or move to AWS before the first real order?
3. Is OpenTofu available and acceptable to the team, or is Terraform required by a provider?
4. What is the real RPO the partner can support for statements and payouts, independent of our database RPO?
5. Do we need a read replica before launch, or is a vertical database enough for the first 1,000 sellers?
6. Which provider handles SMS and WhatsApp, and what is the per-message cost that the budget must assume?
7. Is a status page public during the pilot, or internal only?
8. Who is on call, and does the team accept a 4-hour RTO at night?
