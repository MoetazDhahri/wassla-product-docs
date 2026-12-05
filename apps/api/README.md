# @wassla/api

**Owner:** P2 Trust & Platform (runtime), P1/P4 for module handlers.
**Status:** foundation stub plus the `P2-007` database and queue layer. The HTTP
server, logging and OpenAPI runtime validation land with `P2-006` and `P2-030`.

## Run

```bash
pnpm --filter @wassla/api build
pnpm --filter @wassla/api start
```

Startup validates the environment through `@wassla/config` and refuses
production while production is disabled.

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
| `pnpm --filter @wassla/api test` | no | clock and pure platform logic |
| `pnpm --filter @wassla/api test:integration` | PostgreSQL + Redis | module schemas, role DDL refusal, append-only audit, idempotent seed, BullMQ delay |
