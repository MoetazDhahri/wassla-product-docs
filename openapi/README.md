# OpenAPI v0

**Owner:** P2 Trust & Platform (`P2-003`, `P2-004`)
**Ticket:** contract-first API skeleton, mock server and generated client
**Related:** [API and events](../02-architecture/05-api-and-events.md) · [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md) · [Repository conventions](../08-engineering-spec/07-repository-conventions.md)

The single contract is [`wassla-v1.yaml`](wassla-v1.yaml), OpenAPI **3.1.0**.
No endpoint is implemented before it appears here (`M-30`, `ADR-017`).

## Conventions enforced by this file

| Topic | Rule |
|---|---|
| Base path | `/v1` is part of every path; `servers` contains the host only |
| Money | `amount_minor` integer + `currency` enum, always together |
| Errors | `Problem` shape with `code`, `message_key`, safe `detail`, `trace_id` |
| Idempotency | `Idempotency-Key` required on every POST/PUT/PATCH/DELETE |
| Pagination | `limit` (default 25, max 100), `cursor`, `items`, `next_cursor` |
| Language | `Accept-Language`: `ar-TN`, `fr`, `en` |
| Tracing | `X-Trace-Id` returned; environment metadata endpoint drives the banner |
| Tags | One tag per module (`meta`, `auth`, `profile`, `links`, `orders`, `disputes`, `ops`) |

## Commands

```bash
# Validate the contract and its examples
pnpm openapi:lint
pnpm openapi:examples

# Run the generated mock server on http://localhost:4010
pnpm mock

# Regenerate the typed client after editing the YAML
pnpm openapi:generate
pnpm openapi:check-generated
```

The mock returns the documented example for every response, including errors,
so P3 can build screens before the API exists. Prism reads the same YAML; there
is no hand-written mock data to drift.

## Adding an endpoint

1. Edit `wassla-v1.yaml` first.
2. Add a success example **and** the relevant error responses.
3. Add `Idempotency-Key` for state-changing methods.
4. Run `pnpm openapi:lint`, `pnpm openapi:examples` and `pnpm openapi:generate`.
5. Commit the regenerated `packages/api-client/src/schema.d.ts` in the same PR.
6. Ask P2 to review within one working day.

## Proposals

Drafts that are **not** part of the live contract live in
[`proposals/`](proposals/README.md). The first one covers wallet, cards, books,
chat, bill payments and the assistant. A proposal moves into `wassla-v1.yaml`
only after its owners approve it.

## Deliberate v0 limits

- This is the skeleton plus the first money and trust paths, not the full
  endpoint catalog in `02-architecture/05-api-and-events.md`.
- Breaking-change detection (`P2-030`) and runtime request/response validation
  arrive with the API ticket. For now, CI checks structure, examples and
  generated-client drift.
- Business rules live in the docs; this file only carries wire shapes.
