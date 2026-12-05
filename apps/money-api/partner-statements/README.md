# Sandbox partner statements `[PROPOSED]`

P1-044 uses a local JSON file per currency. It is a sandbox stand-in for the
partner statement, not the final partner format.

```json
{ "currency": "EUR", "cutoff": "2026-12-05", "balanceMinor": 8000 }
```

- File name defaults to `<currency>.json` under `PARTNER_STATEMENT_DIR`.
- `balanceMinor` is the partner's closing client-funds balance in minor units.
- A mismatch of one cent freezes withdrawals for that currency.
- A matching run does not lift a freeze; Ops must call
  `POST /v1/ops/reconciliation/{currency}/unfreeze` with an operator id.
