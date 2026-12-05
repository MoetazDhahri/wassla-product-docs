# Infrastructure Spec

**Purpose:** specify the concrete accounts, regions, services, versions, sizing, networking, secrets, pipelines, backup, scaling and cost for the sandbox and the first pilot, at the level an engineer can provision from.
**Owner:** P2 (Trust & Platform)
**Related:** [Tech stack BOM](01-tech-stack-bill-of-materials.md) · [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Partner integration](../02-architecture/06-partner-bank-integration.md) · [Accounts and setup checklist](06-accounts-vendors-and-setup-checklist.md) · [Decision closure register](11-decision-closure-register.md) · [Data residency](../04-decisions/ADR-015-data-residency-and-privacy.md)

---

> **Status:** the sandbox values are `[v1]` where they match the BOM. AWS sizing, costs and the region are `[PROPOSED]`; provider choices and legal residency are `[CONFIRM]`. Do not provision production from this file until the pilot gate in the roadmap is passed.

## 1. Scope and non-goals

| In scope | Out of scope |
|---|---|
| Sandbox on Vercel, Railway and Cloudflare | Multi-region active-active |
| Pilot on AWS `eu-west-3` | Kubernetes |
| One PostgreSQL primary per environment | Sharding, data warehouse |
| Container images for API and worker | A service mesh |
| IaC for every environment | A dedicated network team |
| Backup and restore drill | A 15-minute RTO |

The goal is a reproducible, observable, single-region pilot that can be rebuilt from code and restored from a backup.

## 2. Accounts and regions

| Account | Purpose | Region | Owner |
|---|---|---|---|
| GitHub organisation | Source, CI, packages | n/a | P2 |
| Vercel team | Checkout and ops static | Global edge | P3 |
| Railway project | Sandbox API, worker, PostgreSQL, Redis | EU `[CONFIRM]` | P2 |
| Cloudflare | DNS, TLS, WAF, R2 | Global edge | P2 |
| AWS root | Billing and organisation | `eu-west-3` | P2 |
| AWS `shared` | ECR, KMS shared? No: per-env keys; logging | `eu-west-3` | P2 |
| AWS `staging` | Staging stack | `eu-west-3` | P2 |
| AWS `production` | Pilot and launch | `eu-west-3` | P2 |
| Partner sandbox | Bank APIs | Partner | P1 |
| AI, email, push, SMS, STT | Provider accounts | Per provider | P4 |

Rules: one billing owner per account, MFA enforced, no personal root keys, production access through SSO and a break-glass role. AWS accounts are created under an organisation with SCPs that deny region use outside the approved list.

## 3. Environments

| Environment | URL pattern | Database | Object storage | Partner | Clock | Data |
|---|---|---|---|---|---|---|
| local | `localhost` | Docker PostgreSQL 17 | Local S3 | Mock | Real | Fixtures |
| sandbox | `app.sandbox.*`, `pay.sandbox.*`, `ops.sandbox.*`, `api.sandbox.*` | Railway PostgreSQL 17 | R2 bucket `sandbox-*` | Sandbox | Accelerated | Synthetic |
| staging | `*.staging.*` | RDS `staging` | S3 `staging-*` | Sandbox | Real | Synthetic |
| production | `app.*`, `pay.*`, `ops.*`, `api.*` | RDS `production` Multi-AZ | S3 `production-*` | Production | Real | Real |

Each environment has its own secrets, KMS key, buckets, database and partner credentials. Cross-environment access is denied by network and IAM, not by convention.

## 4. Sandbox topology

| Service | Plan / size | Notes |
|---|---|---|
| Vercel | Pro `[CONFIRM]` | Checkout and ops; preview deploys per pull request |
| Railway API | 1 replica, 0.5 vCPU / 512 MB | Scale to 1 GB if the demo needs it |
| Railway worker | 1 replica, 0.5 vCPU / 512 MB | Outbox, timers, notifications, reconciliation |
| Railway PostgreSQL | 1 GB storage start | Daily backup; PITR if available |
| Railway Redis | 256 MB, `noeviction` | Separate DB indexes for queues, cache, rate limits |
| Cloudflare R2 | 10 GB start | Private buckets, signed URLs, lifecycle rules |
| Cloudflare DNS/WAF | Free or Pro `[CONFIRM]` | Rate limits, bot fight, TLS |

Sandbox controls: `SIMULATION_MODE=true`, accelerated clock, scenario switch, reset. All behind ops SSO and audited. The sandbox API is public but rate-limited; no real personal data.

## 5. Pilot topology (AWS `eu-west-3`)

### 5.1 Network

| Item | Value |
|---|---|
| VPC CIDR | `10.40.0.0/16` `[PROPOSED]` |
| AZs | 3 (`eu-west-3a`, `3b`, `3c`) |
| Public subnets | `/24` per AZ, ALB and NAT only |
| Private app subnets | `/24` per AZ, ECS tasks |
| Private data subnets | `/24` per AZ, RDS and ElastiCache |
| NAT | One NAT gateway per AZ for HA `[PROPOSED]` |
| VPC endpoints | S3, ECR, Secrets Manager, KMS, CloudWatch Logs |
| Flow logs | Enabled to CloudWatch, 30 days |

Security groups:

| Group | Inbound | Outbound |
|---|---|---|
| `alb` | 443 from Cloudflare IP ranges | `api` on the app port |
| `api` | App port from `alb` only | `rds`, `redis`, `s3` via endpoint, partner and providers on 443 |
| `worker` | None | `rds`, `redis`, `s3`, partner and providers on 443 |
| `rds` | 5432 from `api` and `worker` | None |
| `redis` | 6379 from `api` and `worker` | None |

No database or cache has a public IP. Egress from the app is restricted to the partner, provider and AWS endpoints where the platform supports it.

### 5.2 Compute and data

| Service | Configuration | Sizing `[PROPOSED]` |
|---|---|---|
| ECR | One repository per image, scan on push, immutable tags | n/a |
| ECS cluster | Fargate, two services | n/a |
| API service | 2 tasks minimum, target tracking at 60% CPU | 0.5 vCPU / 1 GB |
| Worker service | 2 tasks, one queue family per task if needed | 0.5 vCPU / 1 GB |
| ALB | HTTPS only, idle timeout 60 s, health check `/health` | n/a |
| RDS PostgreSQL 17 | Multi-AZ, gp3 20 GB, PITR 7 days, performance insights | `db.t4g.medium` |
| ElastiCache Valkey 8 | `cache.t4g.small`, one primary, `noeviction` | n/a |
| S3 | Versioning, SSE-KMS, block public access, lifecycle | n/a |
| KMS | One key per environment, rotation on | n/a |
| Secrets Manager | DB, partner, providers, signing keys | n/a |
| CloudWatch | Logs, metrics, alarms | 30-day logs |
| Grafana Cloud | Dashboards and alerts via OTel | Free or paid tier `[CONFIRM]` |
| Sentry | Errors per service | Team plan `[CONFIRM]` |
| Route 53 | Hosted zone, alias to ALB | n/a |
| ACM | TLS certificate for the API and ops hostnames | n/a |
| WAF | Managed rules + rate rules + IP reputation | n/a |

## 6. Service versions

Match the BOM exactly; do not drift.

| Component | Version |
|---|---|
| Node.js | 24 LTS, minimum 24.3 |
| pnpm | 12.26.0 |
| Turborepo | 2.11.13 |
| TypeScript | 6.0.3, not 7.x |
| NestJS | 12.6.3 |
| Expo SDK | 58 (React Native 0.88.1, React 19.3.0) |
| Next.js | 16.5.0 |
| PostgreSQL | 17 |
| BullMQ | 6.7.12 |
| Kysely | 0.29.9 |
| Prism | BOM version |
| Playwright / Chromium | BOM version |

A version change needs a BOM update and a CI run. The runtime image is pinned by digest, not by a floating tag.

## 7. Configuration and secrets

Environment variables, names only; values live in the platform secret store.

| Group | Variables |
|---|---|
| Runtime | `NODE_ENV`, `APP_ENV`, `PORT`, `LOG_LEVEL`, `TZ=UTC` |
| Database | `DATABASE_URL`, `DATABASE_POOL_MAX` |
| Redis | `REDIS_URL`, `QUEUE_PREFIX` |
| Auth | `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `OTP_PEPPER` |
| Encryption | `FIELD_KEY_ID`, `FIELD_KEY` (from KMS/secret manager) |
| Partner | `PARTNER_BASE_URL`, `PARTNER_CLIENT_ID`, `PARTNER_SECRET`, `PARTNER_WEBHOOK_SECRET`, `PARTNER_ACCOUNT_ID` |
| Providers | `EMAIL_API_KEY`, `PUSH_*`, `SMS_*`, `WHATSAPP_*`, `AI_API_KEY`, `STT_API_KEY` |
| Storage | `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` |
| Observability | `OTEL_EXPORTER_OTLP_ENDPOINT`, `SENTRY_DSN`, `RELEASE` |
| Flags | `SIMULATION_MODE`, `AI_ENABLED`, `VOICE_ENABLED`, `PAYOUTS_ENABLED`, `CARDS_ENABLED` |

Rules: no secret in the repo, a build log or a client bundle; `.env.example` lists names with fake values; rotation is documented per secret; the app fails fast at boot if a required secret is missing; the sandbox and production secrets are different.

## 8. Storage buckets

| Bucket | Content | Public | Lifecycle |
|---|---|---|---|
| `kyc-*` | ID front/back, selfie | No | Keep per legal period; delete on account closure plus the hold |
| `evidence-*` | Dispute photos, shipping proof | No | Keep with the order; 24 months after closure `[PROPOSED]` |
| `exports-*` | User data exports | No | Delete after 7 days |
| `voice-*` | Voice recordings | No | Delete within 24 hours |
| `backups-*` | Database and config exports | No | 30 days |
| `public-*` | Product images and static assets | Yes, through CDN | Keep while the link exists |

Signed URLs are short-lived (10 minutes for KYC, 60 minutes for evidence). Objects are encrypted with SSE-KMS. Public product images are re-encoded and stripped of metadata.

## 9. CI/CD pipeline

| Step | Tool | Output | Gate |
|---|---|---|---|
| Checkout | GitHub Actions | Source at a commit | Signed commits where possible |
| Setup | pnpm + cache | Dependencies from lockfile | Lockfile unchanged |
| Static | ESLint, `tsc --noEmit` | Report | Zero errors |
| Unit | Vitest | Coverage | Thresholds in the testing file |
| Contract | OpenAPI lint + Prism | Valid contract | No breaking change |
| Build | Turbo | API, worker, web images and bundles | Reproducible |
| Scan | Trivy, secret scan, dependency scan | Report | No new critical |
| Integration | Docker services | Report | All pass |
| Push | ECR / Vercel | Immutable image and deployment | Only from main |
| Deploy staging | ECS / Vercel | Staging URL | Automatic |
| Smoke staging | Script + Playwright subset | Report | Required |
| Deploy production | ECS / Vercel | Production | Manual approval |
| Post-deploy | Smoke + reconciliation check | Report | Rollback on failure |

AWS authentication uses GitHub OIDC with a role limited to the target account. No long-lived AWS keys. Production deploys are allowed only from `main`, with a protected environment and a required reviewer.

## 10. Deployment strategy

- Rolling deploy for the API and worker with a health check and a minimum healthy percentage.
- Database migrations run as a one-off ECS task before the new tasks take traffic; forward-only and backward compatible for one release.
- A rollback is an image rollback plus a flag change if needed; a database rollback only when the migration is explicitly reversible.
- A deploy is blocked if the error budget is exhausted or if a reconciliation mismatch is open.
- Feature flags are changed separately from the deploy and are audited.
- The demo build is frozen in the week before the demo; only green fixes are allowed.

## 11. Backup and disaster recovery

| Asset | Mechanism | Frequency | Retention | RPO | RTO |
|---|---|---|---|---|---|
| RDS | Automated backup + PITR | Continuous | 7 days | 5 min | 4 h |
| S3 | Versioning + cross-region replication | Continuous | 30 days | 15 min | 4 h |
| Secrets | Secrets Manager versions | On change | 30 versions | 0 | 1 h |
| IaC state | S3 backend with lock | On change | 90 days | 0 | 1 h |
| Container images | ECR immutable tags | On build | 90 days | 0 | 1 h |

Restore procedure: provision a clean stack from IaC, restore the latest snapshot or PITR to a target time, replay the outbox, run reconciliation, compare counts, then switch traffic. A drill must record the actual RTO and the reconciliation result.

## 12. Scaling

| Dimension | First move | Next move |
|---|---|---|
| API CPU | Add tasks | Larger task size |
| API latency | Index and query tuning | Read replica for read-heavy endpoints |
| Worker backlog | Add worker tasks | Split queues by domain |
| Database | Vertical size | Read replica, then partitioning |
| Redis | Larger node | Separate clusters for queues and cache |
| Storage | Lifecycle and compression | Move old evidence to colder storage |
| Partner rate limits | Queue and backoff | Negotiate limits |

Design load for the pilot is 20 requests per second at peak; the system is tested at 10× (`BR-NFR-01`). Autoscaling is target tracking on CPU and ALB request count, with a minimum of two tasks for availability.

## 13. Cost estimate

| Line | Sandbox / month | Pilot / month `[PROPOSED]` |
|---|---|---|
| Compute | €20–40 (Railway) | €70–140 (Fargate) |
| PostgreSQL | €10–20 | €60–120 (Multi-AZ `db.t4g.medium`) |
| Redis | €5–10 | €25–50 |
| Object storage | €1–5 | €10–30 |
| Load balancer + WAF | Included in Cloudflare | €25–40 |
| DNS/TLS | €0–20 | €5 |
| Logs, metrics, traces | €0–30 | €40–100 |
| Sentry, Grafana | €0–30 | €30–80 |
| AI, SMS, WhatsApp | €20–100 | €100–400 |
| **Total** | **€60–225** | **€365–965** |

Assumptions: small pilot, one region, no committed-use discount, AI usage bounded by the per-user budget, SMS only for critical events. Re-cost at the pilot review. Budget alerts at 80% and 100% in every account.

## 14. Switch criteria: sandbox to AWS pilot

Provision AWS only when all are true:

1. Legal and partner rows that block pilot are `Answered`.
2. The staging stack is provisioned entirely from IaC and rebuilt from zero in a drill.
3. The same artefact passes the acceptance subset on staging.
4. Reconciliation is clean for 14 sandbox days and 7 staging days.
5. Restore and secret-rotation drills pass within RTO.
6. Load test at 10× design load passes within SLO.
7. Penetration test criticals and highs are fixed.
8. Runbooks, dashboards and on-call exist.
9. Data residency is confirmed (ADR-015).
10. The promotion is recorded in the decision closure register.

## 15. Observability configuration

| Item | Configuration |
|---|---|
| OTel SDK | API and worker, resource attributes `service.name`, `deployment.environment`, `release` |
| Trace sampling | 10% normally, 100% on error `[PROPOSED]` |
| Log format | JSON, request ID, order ID when present, redacted fields |
| Metrics | HTTP, DB pool, queue depth, outbox lag, timer lag, partner latency, AI cost |
| Dashboards | Money, reliability, trust, growth, AI, notifications (architecture file) |
| Alerts | Thresholds in the architecture file; every alert links to a runbook |
| Uptime | External check on checkout, API health and the partner mock |

## 16. Runbooks

The operational runbooks live in the engineering runbook set and are linked from every alert. Minimum set before pilot:

1. Partner outage and webhook backlog.
2. Reconciliation mismatch and suspense account.
3. Stuck order and release replay.
4. Database failover and restore.
5. Secret rotation and webhook secret overlap.
6. KYC and dispute queue SLA breach.
7. Notification provider failure.
8. Security incident and token revocation.
9. Rollback and bad deploy.
10. Sandbox reset and demo recovery.

Each runbook has an owner, a last-tested date and a rollback step.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-INF-09 | AWS resources are provisioned only through IaC; console changes are drift and must be reconciled | Rule | Reproducibility |
| BR-INF-10 | Production deploy requires a manual approval, a green staging smoke and no open reconciliation mismatch | Rule | Safe money path |
| BR-INF-11 | Secrets are per environment, rotated on a schedule and on any suspected leak | Rule | Limits blast radius |
| BR-INF-12 | The pilot runs in one region with RPO 5 minutes and RTO 4 hours | 5 min / 4 h | Matches the infrastructure file |
| BR-INF-13 | The sandbox costs under €250 per month and the pilot under €1,000 until the first review | €250 / €1,000 | Cost discipline |
| BR-INF-14 | A stack must be rebuilt from zero in a drill before it is trusted for the pilot | Rule | Proves IaC and backups |

## Open questions

1. Is `eu-west-3` allowed by the partner and the Tunisian regulator, or is another region required?
2. Is Railway acceptable for the sandbox, or does the team want everything on AWS from day one?
3. Is OpenTofu available in the team's toolchain, or is Terraform required?
4. Does the partner require static egress IPs or mTLS, and does that change the NAT and security-group design?
5. Is a Multi-AZ RDS instance justified for a 10-producer pilot, or is a single-AZ with snapshots enough?
6. Are the cost estimates inside the available budget, and who approves overages?
7. Is `db.t4g.medium` enough for the load test, or does the pilot need a larger class?
8. Which runbook owner covers nights and weekends during the pilot?
