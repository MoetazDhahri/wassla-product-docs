# @wassla/config

Shared platform configuration for the Wassla monorepo.

| Item | Value |
|---|---|
| Owner | P2 Trust & Platform (`P2-001`, `P2-005`) |
| Base TypeScript config | `tsconfig.base.json` |
| Runtime environment loader | `src/env.ts` |
| Test | `pnpm --filter @wassla/config test` |

## Use the base TypeScript config

```json
{
  "extends": "../../packages/config/tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src"]
}
```

## Validate the environment

```ts
import { loadEnv } from "@wassla/config";

const env = loadEnv();
console.log(env.ENVIRONMENT, env.API_PORT);
```

`loadEnv` fails with a list of field-level problems when a required value is
missing or still a placeholder. It also refuses to start with
`ENVIRONMENT=production` while `PRODUCTION_ENABLED` is `false`. Enabling
production is a reviewed code change, not an environment toggle.

Copy `.env.example` to `.env` for local work. Never commit `.env`.
