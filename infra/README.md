# Local infrastructure

**Owner:** P2 Trust & Platform (`P2-007`)
**Services:** PostgreSQL 17, Redis 8 (BullMQ requires `maxmemory-policy noeviction`).

## Start

```bash
docker compose -f infra/docker-compose.yml up -d
cp .env.example .env
pnpm install
pnpm build
pnpm db:migrate
pnpm db:seed
```

The PostgreSQL container runs `infra/postgres/init/01-app-role.sql` on first
start. It creates the non-owner `wassla_app` role used by the API. Migrations and
seeds connect as `wassla_migrator`.

To apply the same bootstrap to an existing database:

```bash
pnpm db:bootstrap
```

## Reset

```bash
docker compose -f infra/docker-compose.yml down -v
docker compose -f infra/docker-compose.yml up -d
```

Migrations are forward-only. Resetting the volume is the local development
reset; production and sandbox restores use backups (`P2-029`), not `down`
migrations.

## Diagnostics

```bash
docker compose -f infra/docker-compose.yml ps
docker compose -f infra/docker-compose.yml logs postgres redis
```

The same images are started as GitHub Actions service containers in the
`Database and queues` CI job. No Docker is required to run the unit tests or the
OpenAPI checks.
