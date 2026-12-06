# @wassla/api

**Owner:** P2 Trust & Platform (runtime), P1/P4 for module handlers.
**Status:** platform runtime with the `P2-006` telemetry layer and the `P2-007`
database/queue layer. The full NestJS module graph, OpenAPI runtime validation
and contract tests land with `P2-030`.

## Run

```bash
pnpm --filter @wassla/api build
pnpm --filter @wassla/api start
```

The server exposes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/meta/health` | Liveness and version |
| GET | `/v1/meta/environment` | Environment, simulation flag and clock mode |
| GET | `/v1/me` | Signed-in seller profile and notification settings |
| PATCH | `/v1/me` | Update the seller profile with the KYC name-change guard |
| GET | `/v1/limits` | Current KYC level limits and Africa/Tunis monthly usage |

Every response carries `X-Trace-Id` and `X-Environment`. The same trace id is in
the JSON log line, the error report and the error response.

## Access rules

`src/http/access.ts` is the route access manifest. The server route names are
typed from it, and the unit test fails if a route is missing an access rule.
Public routes cover meta and telemetry. Seller routes use the `@wassla/auth`
session token and ownership guard; staff routes must also name a permission from
the access matrix.

## Telemetry

The shared [`@wassla/observability`](../../packages/observability/README.md)
package provides:

- Pino structured logs with a central redaction formatter.
- OpenTelemetry `http.request` spans; OTLP export when `OTEL_EXPORTER_OTLP_ENDPOINT` is set.
- Sentry error capture when `SENTRY_DSN` is set; no-op otherwise.
- `trace_id`/`span_id` on every log written inside a request.

Bodies, query strings and headers are never logged. The unit test sends a probe
with a phone number and document number and asserts they are absent from the
log while the tracker receives the trace id.

## Database and queues

```bash
# from the repository root, with infra/docker-compose.yml running
cp .env.example .env
pnpm build
pnpm db:migrate
pnpm db:seed
pnpm test:integration
```

| Environment variable | Role |
|---|---|
| `MIGRATION_DATABASE_URL` | schema owner for migrations and seeds |
| `DATABASE_URL` | DML-only app role used by the API |
| `REDIS_URL` | BullMQ and caches |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | optional OTLP/HTTP trace sink |
| `SENTRY_DSN` | optional Sentry error sink |

`pnpm db:migrate` runs each module's SQL folder and then the role grants. It is
idempotent. `pnpm db:seed` upserts synthetic demo data. See
[`db/README.md`](db/README.md) for the module layout.

## Queues

`src/platform/clock.ts` exposes `RealClock` and `AcceleratedClock`; the
accelerated factor is 1440 (one real minute = one simulated day).
`src/platform/queue.ts` converts a simulated delay into the BullMQ delay with
`clock.toRealDelay(...)`. The integration test proves a delayed job fires on the
accelerated clock. The clock contract is the one `P1-004` owns for money timers.

## Test layers

| Command | Needs services | Covers |
|---|---|---|
| `pnpm --filter @wassla/api test` | no | clock, HTTP telemetry, trace/error correlation, redaction |
| `pnpm --filter @wassla/api test:integration` | PostgreSQL + Redis | module schemas, role DDL refusal, append-only audit, idempotent seed, BullMQ delay |
