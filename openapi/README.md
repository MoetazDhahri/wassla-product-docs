# Money API contract

`money-v1.json` is the OpenAPI 3.1 contract for the P1 money endpoints
(`P1-005`). It is the file the buyer checkout, seller app and ops console build
against; the mock server and generated client come from it.

## Why JSON, not YAML

The contract test (`apps/money-api/src/contract.test.ts`) parses it with
`JSON.parse` in CI. That keeps the check dependency-free. If the team prefers
YAML, convert this file once and add a YAML parser; the content is the same.

## What the contract test checks

- The document is OpenAPI 3.1 and lists every implemented path.
- `Order.state` matches `ORDER_STATES` from `packages/domain` exactly, so the
  contract and the state machine cannot drift.
- Every state-changing order command declares the `Idempotency-Key` header.
- The capture webhook is deduped by `chargeRef` and deliberately has no client
  key.
- Every operation has a unique `operationId` and at least one response.
- Errors always carry `code`, `messageKey` and `message`.

Run it with the normal suite:

```bash
npm test
```

## Using it

```bash
# Mock server (Prism is pinned in the BOM)
npx @stoplight/prism-cli@5.16.0 mock openapi/money-v1.json --port 4010

# Generate TypeScript types for a client
npx openapi-typescript@7.13.0 openapi/money-v1.json -o packages/api-types/src/money.d.ts
```

The `chargeRef`, `signature` and `redirectUrl` in the sandbox are deterministic
fake values; no card data ever reaches this service.
