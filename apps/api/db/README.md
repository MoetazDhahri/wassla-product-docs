# Database migrations

**Owner:** P2 Trust & Platform (`P2-007`)
**Tool:** `node-pg-migrate` 9 with plain SQL files, forward-only in shared environments.

## Layout

```text
db/
  migrations/
    platform/   app_metadata, seed_runs
    auth/       users, otp challenges (device, purpose, lock), sessions
    kyc/        cases, documents, payout_accounts
    risk/       rules, cases
    money/      ledger, escrow orders, payouts, cards, Passport and partner operations
    disputes/   disputes, events
    documents/  private object metadata
    audit/      append-only entries plus agent tool/model fields
    ops/        staff, notes
    billing/    reserved schema
  grants/       runtime-role grants
```

Each folder has its own migration table (`migrations_<module>`), its own schema
and its own owner. Cross-schema foreign keys are intentional: `kyc` references
`auth.users`, so module order in `src/db/migrations.ts` is deployment order.

## Add a migration

1. Create the next timestamped SQL file in the owning module folder.
2. Use the node-pg-migrate markers:

   ```sql
   -- Up Migration
   CREATE TABLE auth.example (...);

   -- Down Migration
   DROP TABLE IF EXISTS auth.example;
   ```

3. CI runs the migrations from an empty PostgreSQL 17 database, then runs them
   again to prove idempotence.
4. A schema change that affects an API contract updates OpenAPI in the same PR.

Shared environments do not run `down`; fixes are forward migrations. The local
reset is `docker compose -f infra/docker-compose.yml down -v`.

## Roles

| Role | Used by | Rights |
|---|---|---|
| `wassla_migrator` | migrations, seeds | schema owner and DDL |
| `wassla_app` | API and workers | `USAGE` on schemas plus `SELECT/INSERT/UPDATE/DELETE`; no `CREATE`, `ALTER`, `DROP` or `TRUNCATE` |

The app role is created by `infra/postgres/init/01-app-role.sql`. Grants and
default privileges are applied by `db/grants/20261205180009_app_role.sql`.
`audit.entries` has a trigger that rejects `UPDATE` and `DELETE` for every role,
including the app.

## Seed

`pnpm db:seed` upserts synthetic demo data into `platform`, `auth`, `kyc`,
`disputes` and `audit`. It is safe to run repeatedly and never contains real
personal data.
