# @wassla/api

**Owner:** P2 Trust & Platform (runtime), P1/P4 for module handlers.
**Status:** buildable foundation stub (`P2-001`). The HTTP server, logging,
database migrations, Redis and queues land in `P2-006`, `P2-007` and `P2-030`.

```bash
pnpm --filter @wassla/api build
pnpm --filter @wassla/api start
```

Startup validates the environment through `@wassla/config` and refuses
production while production is disabled.
