# @wassla/monitoring

Alert rules for the money path. **Owner:** P2 Trust & Platform (`P2-028`).

## Alerts

| Kind | Condition | Severity |
|---|---|---|
| Reconciliation mismatch | Any unexplained mismatch | S1 |
| Stuck order | `CONFIRMED` for 15 minutes | S2 |
| Outbox lag | 30 seconds or more | S2 |
| Timer lag | 60 seconds or more | S2 |
| Queue lag | 1,000 waiting or oldest job 5 minutes | S2 |
| Failed webhook | No successful delivery after 15 minutes | S2 |

Every alert carries a stable fingerprint, the order/webhook correlation id and
a runbook URL. `diffAlerts` emits opens and clears once, so a persistent alert
does not spam the on-call person.

```ts
import { diffAlerts, evaluateAlerts } from "@wassla/monitoring";

const current = evaluateAlerts({
  now: new Date(),
  orders: confirmedOrders,
  queue: { waiting: 1200, oldestAgeSeconds: 90 },
  failedWebhooks,
});
const { opened, resolved } = diffAlerts(previous, current);
```

The on-call rota and the runbook index are in `infra/on-call.md`.
