# @wassla/risk

Risk verdict contract. **Owner:** P2 Trust & Platform (`P2-015`).

## v0 contract

```ts
import { assessRisk } from "@wassla/risk";

const verdict = await assessRisk({
  sellerId,
  orderId,
  totalMinor,
  currency: "EUR",
  level: "L1",
});
// { verdict: "ALLOW", reasons: [], rulesVersion: 0 }
```

- The **signature is frozen** so P1 wires `assessRisk` once; the rules engine
  (`P2-033`/`P2-034`) changes only the implementation and bumps `rulesVersion`.
- v0 always returns `ALLOW` with no reasons.
- `StubRiskAssessor` adapts it to the `RiskAssessor` port used by the money
  module, so the API can swap it without changing the order service.
- The OpenAPI internal contract is `POST /v1/internal/risk/assess`
  (`X-Internal-Key`, never exposed to seller or buyer clients).

## Test

```bash
pnpm --filter @wassla/risk test
```
