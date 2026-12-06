# On-call rota and alert runbooks

The rota has four engineers. The Ops console is the primary alert board; S1/S2
alerts also go to the current on-call person and their backup.

| Week | Primary  | Backup   |
| ---- | -------- | -------- |
| A    | Chochane | Khalil   |
| B    | Khalil   | Hadyl    |
| C    | Hadyl    | Moetaz   |
| D    | Moetaz   | Chochane |

Product escalation: Hajer. Handover is every Monday at 10:00 Africa/Tunis.

## Runbooks

| Alert                   | Runbook                                                 |
| ----------------------- | ------------------------------------------------------- |
| Reconciliation mismatch | https://runbooks.wassla.example/reconciliation-mismatch |
| Stuck order             | https://runbooks.wassla.example/stuck-order             |
| Outbox lag              | https://runbooks.wassla.example/outbox-lag              |
| Timer lag               | https://runbooks.wassla.example/timer-lag               |
| Queue lag               | https://runbooks.wassla.example/queue-lag               |
| Failed webhook          | https://runbooks.wassla.example/failed-webhook          |

Every alert includes its correlation id. The runbook must contain the first
three checks, the escalation point and the safe state to leave the system in.
