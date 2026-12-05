# @wassla/risk

Risk verdict contract and explainable rules engine. **Owner:** P2 Trust &
Platform (`P2-015`, `P2-033`).

## Contract

```ts
import { assessRisk } from "@wassla/risk";

const verdict = await assessRisk({
  sellerId,
  orderId,
  totalMinor,
  currency: "EUR",
  level: "L1",
  signals: {
    destinationCountry: "FR",
    failedPaymentAttempts15m: 1,
  },
});
// { verdict: "ALLOW", reasons: [], rulesVersion: 1 }
```

- The **signature stays stable** so P1 wires `assessRisk` once.
- The verdict is the strongest rule action: `BLOCK` beats `REVIEW` beats `ALLOW`.
- `reasons` lists one stable reason code per fired rule, in rule order, so Ops can
  explain the decision without reading logs.
- `RiskRuleConfig` owns every threshold. Replace the object to tune the engine
  without changing callers; the default is `DEFAULT_RISK_CONFIG`.
- `rulesVersion` is `1` from P2-033. Record it on every assessment.

## Rules

| Rule | Signal | Action |
|---|---|---|
| RK-04 | 3+ accounts on one device | REVIEW |
| RK-09 | Price above 3x historical average, 5+ releases | REVIEW |
| RK-16 | Buyer matches seller (email, device or card) | BLOCK |
| RK-17 | 4+ failed payment attempts in 15 minutes | BLOCK |
| RK-18 | Card used by more than 3 sellers in 24 hours | REVIEW |
| RK-19 | Destination outside FR, IT or DE | BLOCK |
| RK-20 | Billing and shipping countries differ above €200 | REVIEW |
| RK-21 | Disposable email domain | REVIEW |
| RK-22 | Buyer on the block list | BLOCK |
| RK-23 | Card with a previous lost chargeback | BLOCK |
| RK-24 | Buyer country changed within the last hour | REVIEW |
| RK-25 | 3+ orders near the per-order limit in 24 hours | REVIEW |
| RK-28 | 5+ card payments in 10 minutes | REVIEW |
| RK-31 | Sanctions, PEP or watch-list match | BLOCK |
| RK-32 | New device then withdrawal or RIB change within an hour | REVIEW |

`StubRiskAssessor` adapts the engine to the `RiskAssessor` port used by the money
module, so the API can swap it without changing the order service.

## Test

```bash
pnpm --filter @wassla/risk test
```
