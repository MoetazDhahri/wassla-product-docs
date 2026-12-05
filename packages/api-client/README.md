# @wassla/api-client

Typed TypeScript client generated from [`openapi/wassla-v1.yaml`](../../openapi/wassla-v1.yaml).

| Item | Value |
|---|---|
| Owner | P2 Trust & Platform (`P2-004`) |
| Generator | `openapi-typescript` 7.13.0 |
| Runtime | `openapi-fetch` 0.17.0 |
| Generated types | `src/schema.d.ts` (committed) |

## Build

```bash
pnpm --filter @wassla/api-client generate
pnpm --filter @wassla/api-client build
```

`build` regenerates the schema first. CI runs `pnpm openapi:check-generated`
and fails when the committed schema differs from the YAML.

## Use

```ts
import { createWasslaClient } from "@wassla/api-client";

const client = createWasslaClient({
  baseUrl: "http://localhost:4010", // Prism mock
  accessToken: () => getAccessToken(),
});

const { data, error, response } = await client.GET("/public/links/{slug}", {
  params: { path: { slug: "hamdi-shirt-80" } },
});

if (error) {
  console.error(error.code, error.trace_id);
}
```

The client carries the bearer token, `Accept: application/json` and the typed
path, parameter and response shapes. It does not contain business rules.
