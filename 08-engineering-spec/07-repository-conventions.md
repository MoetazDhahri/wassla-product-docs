# Repository Conventions and Platform Foundation

**Purpose:** the operating rules for the Wassla monorepo: layout, commands, branch and PR flow, required checks, environments, secrets and ownership.
**Owner:** P2 Trust & Platform (Chochane)
**Tickets:** `P2-001` monorepo · `P2-002` CI · `P2-003` OpenAPI · `P2-004` mock and client · `P2-005` environments and secrets
**Related:** [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md) · [Tech stack](01-tech-stack-bill-of-materials.md) · [API and events](../02-architecture/05-api-and-events.md) · [OpenAPI v0](../openapi/README.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md)

---

## 1. Layout

```text
apps/
  api/            API runtime, telemetry, database and queues (P2-006, P2-007, P2-030)
  mobile/         Expo seller app slot (P3-003)
  checkout-web/   Next.js buyer checkout slot (P3-007)
  ops-console/    Ops shell, order/KYC/dispute queues, sellers and risk (P2-016/P2-017/P2-019/P2-024/P2-025/P2-034)
packages/
  agents/         Agent backends (P4, already on main)
  ai/             AI runtime foundation (P4, already on main)
  audit/          Append-only audit writer and query service (P2-008)
  auth/           Phone OTP sign-up/login service (P2-009)
  api-client/     Typed client generated from OpenAPI (P2-004)
  bill-payments-sim/ Bill-payment simulation (P4, already on main)
  config/         Shared TypeScript base, env validation (P2-001, P2-005)
  design-tokens/  Design tokens (P3, already on main)
  domain/         Shared money, fee, FX and preview domain (P1/P4)
  links/          Link domain and checkout guards (P4)
  notifications/  Notification template registry (P4)
  kyc/            KYC L0/L1 model and level history (P2-013)
  observability/  Structured logs, traces and error tracking (P2-006)
  risk/           Risk verdict contract and allow-all v0 stub (P2-015)
  storage/        Private documents, signed links and scan quarantine (P2-014)
  profile/        Seller profile read/update and KYC name guard (P2-012)
  ui/             Shared UI slot (P3)
  voice/          Darija voice backend (P4)
openapi/
  wassla-v1.yaml  The single API contract (P2-003)
scripts/
  check-*.mjs     CI guards for examples, secrets and import boundaries
```

**Import boundaries:** an app may import packages but never another app. A package never imports an app. `pnpm boundaries:check` fails the build on a violation. This keeps `apps/mobile` from reaching into `apps/api` and lets any app be deployed on its own.

**Generated files:** `packages/api-client/src/schema.d.ts` is generated from the OpenAPI file and committed. Edit the YAML, run `pnpm openapi:generate`, and commit both in the same PR. Design-token `dist/` stays committed for the docs repo; other build output is not.

## 2. Commands

From the repository root, on Node 24.3 or newer:

```bash
pnpm install
pnpm build
```

That is the two-command fresh-clone gate for `P2-001`. The full local gate:

```bash
pnpm check          # lint, format, typecheck, test, build, OpenAPI, secrets, boundaries
pnpm test           # unit tests through Turborepo
pnpm mock           # Prism mock at http://localhost:4010 (paths include /v1)
pnpm openapi:lint   # Redocly validation
pnpm openapi:examples
pnpm openapi:generate

# local services and database
docker compose -f infra/docker-compose.yml up -d
pnpm db:setup       # build, migrate and seed
pnpm db:migrate
pnpm db:seed
pnpm test:integration
```

Turborepo caches build, typecheck and test results; the second unchanged run is fast. `pnpm install --frozen-lockfile` is mandatory in CI.

## 3. Branches, commits and pull requests

| Item | Rule |
|---|---|
| Branch | `feat/p2-001-...`, `fix/...`, `docs/...`, `chore/...`; one ticket or one coherent slice per branch |
| Commit | Conventional commits: `feat(p2-001): ...`, `fix(p2-004): ...`, `docs(p2-003): ...` |
| PR size | Prefer under 500 changed lines; split a larger ticket before starting |
| Reviewer | The paired owner from the roster (`P1` reviews P2, `P2` reviews P1); never self-merge |
| Contract | OpenAPI changes come first in the PR; P2 reviews within one working day |
| Merge | Squash merge; the PR title becomes the main commit |
| WIP | Two open tickets per person |

## 4. Required checks on `main`

The CI workflow `.github/workflows/ci.yml` runs:

1. install with a frozen lockfile;
2. lint and format check;
3. typecheck;
4. unit tests;
5. build;
6. OpenAPI lint and response-example check;
7. generated-client drift check;
8. secret scan;
9. import-boundary check;
10. database and queues: migrations run twice from an empty PostgreSQL 17 database, the seed runs twice, and integration tests prove role restrictions, append-only audit and a BullMQ delayed job on the accelerated clock;
11. dependency review on pull requests when the `ENABLE_DEPENDENCY_REVIEW` repository variable is `true` (high severity fails). The private repository does not have GitHub Advanced Security yet, so the job is skipped until `P2-051` enables it.

A branch administrator enables **branch protection** on `main` with `Verify` as a required status check, one approval, stale-approval dismissal and no direct pushes. This repository file cannot configure GitHub settings; the checklist is recorded here and in the decision closure register.

When the OpenAPI file changes, CI uploads the `wassla-api-client` artifact (dist plus generated schema) for P3 and P4 to consume.

## 5. Environments

Production is **disabled**. `@wassla/config` refuses to start when `ENVIRONMENT=production`; enabling it is a reviewed code change, not a flag.

| Environment | Purpose | Data | Secrets | Deploy |
|---|---|---|---|---|
| `local` | Laptop development | Synthetic | `.env` only, never committed | Developer machine |
| `test` | CI and unit tests | Synthetic, in-memory where possible | CI-injected, ephemeral | CI runner |
| `sandbox` | Shared demo and integration | Synthetic only | Sandbox secret store | Automatic from `main` (P2-018) |
| `staging` | Pre-pilot rehearsal | Synthetic or anonymised | Separate secret store | Manual approval (later) |
| `production` | Not enabled | — | — | Blocked by code |

Each environment has its own database, Redis, JWT signing key, OTP provider key and document bucket. Copy the matching template (`.env.example`, `.env.sandbox.example`, `.env.staging.example`) and fill it from the secret store. Templates contain no usable secret.

### Secret rules

1. `.env` and every `.env.*` file is ignored except `*.example`.
2. A secret scan runs in CI and fails on tracked env files, private keys and known token prefixes.
3. Secrets are injected at deploy time; no secret is baked into an image, a client bundle or the repository.
4. Test fixtures use obviously fake values and never a real provider key.
5. Rotate a secret immediately if it appears in a log, screenshot or commit; deleting the commit is not enough.
6. Operational secrets have an owner and a rotation date in the provider account table.

### Provider accounts and owners

| Provider | Use | Environment | Owner | Rotation |
|---|---|---|---|---|
| GitHub | Source, Actions, packages | all | Moetaz | Per person, 2FA required |
| Twilio | SMS and WhatsApp sandbox | sandbox | P2 (Chochane) | 90 days |
| Resend | Transactional email sandbox | sandbox | P2 (Chochane) | 90 days |
| Sentry | Errors and crash reports | sandbox, staging | P2 (Chochane) | 90 days |
| Grafana Cloud | Metrics, traces, logs | sandbox, staging | P2 (Chochane) | 90 days |
| Anthropic | Model calls for agents | sandbox | P4 (Moetaz/Hajer) | 90 days |
| Cloudflare R2 | Private documents | sandbox | P2 (Chochane) | 90 days |
| Railway | API, worker, PostgreSQL, Redis | sandbox | P2 (Chochane) | Per deploy token |
| Vercel | Checkout and ops web apps | sandbox | P2 (Chochane) | Per project |
| Partner bank sandbox | Payments and payouts | sandbox | P1 (Khalil) | Per partner process |

No real personal data belongs in any environment. The demo is synthetic and every surface says so.

### Database and queue foundation

`P2-007` provisions PostgreSQL 17 and Redis 8 through `infra/docker-compose.yml`. Migrations use `node-pg-migrate` with plain SQL files, one migration table and one folder per module: `platform`, `auth`, `kyc`, `risk`, `disputes`, `documents`, `audit`, `ops`, `billing`, then the shared `grants` folder.

| Rule | Detail |
|---|---|
| Migration owner | `MIGRATION_DATABASE_URL` uses `wassla_migrator`; only deploy jobs and local setup receive it |
| Runtime role | `DATABASE_URL` uses `wassla_app`; no `CREATE`, `ALTER`, `DROP` or `TRUNCATE` |
| Forward-only | Shared environments never run `down`; reset locally by deleting the Docker volume |
| Seed | `pnpm db:seed` upserts synthetic demo rows and is safe to repeat |
| Queue clock | `AcceleratedClock` maps domain delays to BullMQ delays; factor 1440 means one real minute is one simulated day |
| CI | The `Database and queues` job starts PostgreSQL and Redis service containers, migrates twice, seeds twice and runs the integration suite |

The schema and queue commands are documented in [`apps/api/db/README.md`](../../apps/api/db/README.md) and [`infra/README.md`](../../infra/README.md).

### Audit log

`P2-008` provides `@wassla/audit` as the only writer to `audit.entries`. The database trigger rejects `UPDATE` and `DELETE`. Agent actions require `tool` and `model_version` at both the service and database levels (`BR-AI-11`). Summaries pass through the observability redactor; subject ids are opaque. Ops reads and sandbox controls must call `recordOpsRead()` and `recordSandboxControl()` (or `record()`) before returning data or applying the change. The module test inserts 100,000 rows and asserts the indexed subject-period query is under one second.

### Logging, tracing and errors

`P2-006` puts the shared implementation in [`@wassla/observability`](../../packages/observability/README.md) so the mobile app, checkout, ops console and worker can use the same contract.

| Concern | Rule |
|---|---|
| Logs | Pino JSON; `service`, `environment`, ISO time, `trace_id`, `span_id` |
| Redaction | Central sensitive-key list plus free-text scanning for phones, emails, cards, RIBs and long digits; bodies, query strings and headers are never logged |
| Traces | OpenTelemetry `TracerProvider`; one `http.request` span per request; OTLP/HTTP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set |
| Errors | `ErrorTracker` port; Sentry when `SENTRY_DSN` is set, no-op otherwise; every report carries the request `trace_id` |
| Local default | No OTLP/Sentry endpoint; the no-op tracker and in-memory exporters are used, so tests need no services |
| Test evidence | `apps/api/test/unit/server.test.ts` asserts the response header, log line, span and tracker all share one trace id, and that a probe phone/document number never appears in the log |

## 6. Test and evidence rules

- Unit tests use Node's test runner or Vitest; a failing test blocks merge.
- The OpenAPI checker requires an example for every documented response, including errors.
- A state-changing operation without `Idempotency-Key` fails the checker.
- Contract tests against the running API arrive with `P2-030`; until then the generated client drift check protects the contract.
- Screens or acceptance evidence go in the PR description or the ticket, not in chat only.

## 7. Ticket evidence for this slice

| Ticket | Acceptance evidence in this PR |
|---|---|
| `P2-001` | pnpm workspace + Turborepo; buildable apps and packages; shared `packages/config`; import-boundary check; `pnpm install` then `pnpm build` |
| `P2-002` | `.github/workflows/ci.yml` with lint, format, typecheck, test, build, OpenAPI and security checks; artifact upload; branch-protection checklist |
| `P2-003` | `openapi/wassla-v1.yaml` OpenAPI 3.1 with conventions, tags, error shape, pagination, idempotency and examples; Redocly validation |
| `P2-004` | `pnpm mock` Prism server; generated `packages/api-client`; client tests; example completeness check; drift check |
| `P2-005` | env schema with start-up refusal; environment templates; secret scan; provider ownership table; production blocked |
| `P2-006` | shared `packages/observability`; Pino logs with central redaction; OpenTelemetry `http.request` spans; Sentry error-tracker port; request trace header/log/report correlation; redaction and telemetry unit tests |
| `P2-008` | shared `@wassla/audit`; append-only trigger; agent `tool`/`model_version` columns and DB check; redacted summaries; Ops-read and sandbox-control helpers; indexed subject-period query with a 100,000-row under-one-second integration test |
| `P2-007` | PostgreSQL 17 + Redis 8 compose; per-module SQL migrations and migration tables; idempotent seed; app-vs-migrator role grants; DDL-refusal and append-only audit tests; BullMQ delayed job on the accelerated clock; CI database job |
| `P2-009` | shared `@wassla/auth`; 6-digit/5-minute hashed OTPs; 5-attempt lock; 60-second cooldown; per-phone and per-device hourly limits; one active code; L0 user creation; integration tests for sign-up, replay, lockout, expiry and rate limits |
| `P2-010` | shared session service; HS256 15-minute access tokens; rotating opaque 30-day refresh tokens stored as hashes; server-side sessions; single-session and all-session logout; integration tests for refresh rotation, revoked refresh and logout-all |
| `P2-011` | least-privilege Ops permission matrix; ownership checks return 404; different-reviewer appeal rule; audited role changes; API route access manifest that fails the build when a route lacks a rule |
| `P2-012` | shared `@wassla/profile`; read/update of name, activity, governorate, language, currency and notification preferences; enum defaults; KYC name-change re-verification guard; audited updates; integration tests |
| `P2-013` | shared `@wassla/kyc`; L0/L1 limits; required ID front/back, selfie and RIB; Ops review; rejected document keeps the case open with a readable reason; L1 only when all four are approved; level history and audit; integration tests |
| `P2-014` | shared `@wassla/storage`; private `ObjectStore` with SigV4 signed links capped at 10 minutes; per-kind MIME/size policy and magic-byte sniffing; SHA-256 checksum; quarantine until scanned; infected uploads rejected; Ops read audited before the link is returned; local MinIO service; integration tests |
| `P2-015` | shared domain limit and risk types; `checkLimits` enforces the catalog for L0-L3 with EUR/TND at the planning rate, a reason code and remaining amounts; `assessRisk` v0 always allows with a frozen signature; OpenAPI `internal` operations; table-driven tests |
| `P2-016` | Ops shell: phone OTP plus TOTP second factor, 15-minute idle lock with a one-minute warning, role-filtered sidebar from the permission matrix, non-dismissible simulation banner on every page, OP-xx layout and no seller data until a case is opened; unit tests |
| `P2-016` | Ops shell: phone OTP plus TOTP second factor, 15-minute idle lock with a one-minute warning, role-filtered sidebar from the permission matrix, non-dismissible simulation banner on every page, OP-xx layout and no seller data until a case is opened; unit tests |
| `P2-017` | Ops order queue and detail: state/seller/amount/date filters, paginated newest-first list, full event timeline with actor and time, ledger postings, an audited detail read, and a 1,000-order query under two seconds; unit and integration tests |
| `P2-019` | Ops KYC review: oldest-first queue with a 24-hour age timer and overdue highlight, document images through 10-minute signed links, reason codes required for approve and reject, audited document/case reads and decisions, L1 grant and seller notification; unit and integration tests |
| `P2-021` | RIB ownership check: normalized name comparison with Arabic transliteration, 0.90/0.75 thresholds (`BR-KYC-07`), stored score/decision, verified/pending/rejected account state, an audit entry without names or RIB, and `assertPayoutAllowed`; unit and integration tests |
| `P2-023` | Minimal dispute backend: buyer can open a dispute only on `SHIPPED`/`DELIVERED_PENDING`; the dispute row and the `DISPUTED` transition commit in one transaction; reason, text, time and buyer contact stored; `dispute.opened` audited; open queue query; integration tests |
| `P2-024` | Ops dispute queue: oldest-first with the five-working-day deadline and overdue marker, audited case view, reviewer-only decisions with a reason code, release/full/partial refund through the P1 action in the same transaction, and `dispute.decided` audit; unit and integration tests |
| `P2-025` | Ops seller management: lookup with masked phone, internal notes, suspend/restore with a reason, every action audited, suspended sellers blocked from links while open orders continue, and a sandbox panel visible only when simulation is on and the role allows it; unit and integration tests |
| `P2-046` | Business accounts: owner/operator/viewer members, viewer cannot create links or withdraw, member management and withdrawals owner-only, limits stay on the account KYC level, and invite/role/removal audits; unit and integration tests |
| `P2-018` | Sandbox CD: build an immutable artifact on merge, deploy through a provider hook, verify health plus the simulation flag within 15 minutes, roll back the image on failure, and record the deployment; gated by `SANDBOX_DEPLOY_ENABLED` |
| `P2-031` | Ops console language and accessibility: English/French resources for shell, login and navigation, document `lang`, skip link and focus-visible outlines, contrast targets, and Africa/Tunis dates with the UTC value on hover; unit tests |
| `P2-047` | Help and ticketing: user/language/screen context, PII-safe text, owner-only reads, Ops reply/close with notification ports, append-only audit, and a simple Ops inbox; unit and integration tests |
| `P2-035` | Dispute evidence and seller response: 72-hour seller window, buyer/seller/Ops notes and file ids until decision, seller response stamping, no-response marking and audit, and a notifier port; integration tests |
| `P2-036` | Dispute decision table: default outcome and required evidence per buyer reason, decision reason/evidence/reviewer/note stored, overdue cases alerted once to the lead and audited; unit and integration tests |
| `P2-034` | Ops risk screens: flagged-order queue with the fired rules, audited case view, clear/block with a reason code and `risk:write`, P1 clear/block call in the same transaction, `risk.case.*` audit and average time-to-open; unit and integration tests |
| `P2-028` | Alert contract in `@wassla/observability`: reconciliation mismatch (S1), stuck `CONFIRMED` order (15 min), queue lag (30 s) and failed webhook; correlation id and runbook on every alert; fire-once/clear-once gate; on-call rota and response runbook; unit tests |
| `P2-037` | Dispute appeal: one appeal per side within 48 hours, a late or duplicate appeal refused, the appeal reviewer must differ from the first decider (403 otherwise), and both request/assignment audited; integration tests |
| `P2-042` | AI helper panels: dispute evidence summary and KYC pre-check labelled AI-generated, read-only escaped data, accept/edit/ignore audited, no pre-fill of the decision, and the case opens normally when the model is unavailable; unit tests |
| `P2-053` | Ops demo seed: five staff phones matching the sandbox gateway (`+21650000001`–`05`), the demo seller, an open KYC case, a money dispute in the Ops queue and a legacy dispute, all idempotent and synthetic; seed integration assertions |
| `P2-050` | Timer and queue resilience: concurrent claim fires once, a killed worker rolls back and retries, three failures park the timer, and no event survives a rollback; local integration results and the staging drill runbook |
| `P2-032` | Security baseline checklist across authentication, authorization, validation, secrets, logs, storage, encryption, backups and dependencies, with findings and owners |
| `P2-048` | Security review: threat-by-threat controls, residual risk and the field-encryption finding that must close before M2 exit |
| `P2-049` | Privacy review: data inventory, retention proposal, minimisation/access/DSR controls and open legal questions |
| `P2-052` | Environment freeze and rotation: named deployers, rotation order, health/banner checks and rotation log |
| `P2-054` | Trust acceptance-test run log: AT3/5/10/11/13/22/25/27/29 evidence, run rules, defect table and real-phone pending state |
| `P2-055` | Failure drill playbook: partner down, network loss, stuck queue and bad deploy, with owners, targets and recovery log |
| `P2-056` | Documentation upkeep: evidence table, review documents, proposed catalog deviations and carried-forward questions |
| `P2-044` | Ops wallet and reconciliation: mismatches show amount/date/account, the withdrawal freeze state is visible, support roles are read-only, unfreezing needs the admin role, a reason and a second different admin, and reads/requests/approvals are audited; unit tests |
| `P2-051` | Dependency and secret scanning: high/critical audit gate with dated owner exceptions, policy tests, weekly Dependabot PRs, secret scan already in `pnpm check`, and visible CI/Dependabot results |
| `P2-039` | Chargeback queue: order/amount/status with the attached buyer confirmation log, the seller receivable and withdrawal-block state (`BR-CHB-03`), an exported evidence pack, and audited queue/detail/export reads; unit tests |
| `P2-038` | Seller review and buyer block: seller review at 3 lost disputes or >10% over >10 orders, buyer block after 3 contradicted not-received disputes, `risk.cases` visibility, plain-language explanations, reputation delta and audit; unit and integration tests |

## 8. Deliberate limits of this slice

- The mobile, checkout and ops entries are **buildable stubs**; their real frameworks arrive with the owning tickets (`P3-003`, `P3-007`, `P2-016`). The API has a minimal native HTTP runtime for telemetry and health; the full NestJS module graph arrives with `P2-030`.
- The database contains the initial P2 schema areas only. P1 money tables, P4 business tables and business handlers arrive with their tickets. The `billing` schema is reserved.
- No OTLP collector or Sentry project is provisioned locally. Sandbox/staging sinks and the on-call alert routing remain `P2-018` and `P2-028`.
- The audit service and helpers exist, but the Ops routes and sandbox control UI that must call them arrive with `P2-016`, `P2-017` and `P2-025`. Those tickets must add the call sites and their own audit assertions.
- OTP and session issuance are backend services in this slice. The `/auth/otp/*` and `/auth/token/*` HTTP routes, secure mobile storage and the OTP-to-session HTTP flow are wiring work still owned by `P2-010`/P3; the SMS/WhatsApp adapter is `P4-010` and must never log a code.
- The access policy and route-access manifest exist, but the API currently exposes only public meta routes. Seller/staff routes added by later tickets must use `assertOwnership`/`assertPermission` and add their access rule; the manifest test is the build gate.
- KYC and document storage are backend services in this slice. The protected seller/Ops HTTP routes and the review screen are `P2-019`; the API layer can already create uploads and issue signed links through `@wassla/kyc` and `@wassla/storage`.
- RIB ownership v0 uses name similarity at the planning thresholds; the reviewer queue for `REVIEW` accounts and the field-level encryption at rest are `P2-026` and later Ops work.
- Seller suspension blocks new links and activations; the HTTP binding of the seller pages and the sandbox control handlers are adapter work.
- The risk screens read the P2-033 reasons on the order; the HTTP bindings and the P1 `clear`/`block` implementation are the remaining adapter work.
- The Ops console ships the shell, the read-only order queue/detail and the KYC review path. The in-memory demo gateway is sandbox-only; the API OTP/MFA adapter, Ops actions (notes, flags, refunds), the HTTP route adapter and the production web framework arrive with `P2-025`, `P2-030` and later Ops tickets. KYC notification delivery stays with the notifications module (`P4-010`).
- `checkLimits` v0 covers the catalog table for all levels and both currencies at the planning rate; live partner FX, per-entry-point usage aggregation and the full rules engine are `P2-022`, `P2-033` and `P2-034`. The internal OpenAPI operations are documented but not yet mounted in the API runtime.
- The dispute service and Ops queue/decision path exist; the buyer HTTP route and the API action adapter that binds the P1 release/refund calls are the remaining wiring.
- The seller profile service exists; the protected `GET/PATCH /v1/me` and `GET /v1/limits` HTTP wiring is still owned by the protected API layer. The mobile settings screen already consumes the OpenAPI shapes.
- Sandbox and staging provisioning (managed PostgreSQL/Redis, backups, restore drill) remains `P2-018` and `P2-029`.
- Alert rules and the on-call rota exist; the provider routing (Slack/PagerDuty) and the canned synthetic probes are wired with the sandbox deployment (`P2-018`).
- Breaking-change detection and the runtime contract test are `P2-030`, after the real API exists.
- The dependency review job is wired but opt-in: it needs GitHub Advanced Security plus the `ENABLE_DEPENDENCY_REVIEW` repository variable. The broader dependency and secret scanning ticket is `P2-051`.
- The AI/backend packages already on `main` (`ai`, `agents`, `voice`, `bill-payments-sim`) and `design-tokens` predate the shared ESLint/Prettier config. They are excluded from the style checks so this foundation PR does not mix a repository-wide reformat into feature work; their tests still run through Turborepo. A later formatter-only PR adopts them.

## Open questions

1. Which GitHub team slug owns the branch-protection bypass list?
2. Who is the named backup for the sandbox provider accounts when P2 is unavailable?
3. Does the team accept buildable stubs in `apps/` before the real frameworks land, or should each app be created only with its owning ticket?
4. Should the generated client artifact be published to a package registry or only uploaded from CI?
