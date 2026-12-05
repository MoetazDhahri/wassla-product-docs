# @wassla/domain

Pure domain package owned by **P1 (Khalil)**. It has no framework, database or
network imports, so it can be reused by `apps/api`, the worker, the mobile app
and the buyer checkout.

## What is in it

| File | Purpose | Ticket |
|---|---|---|
| `money.ts` | Integer minor-unit money type (EUR cents, TND millimes) | P1-001 |
| `currency.ts` | Currency exponents and the single source of currency metadata | P1-001 |
| `fees.ts` | `computeFee` / `computeNet` — 4%, min €1, rounded half up, capped | P4-001 (temporary home for the pure function) |
| `fx.ts` | Six-decimal integer rates, EUR↔TND conversion | P4-002 (temporary home) |
| `errors.ts` | Stable machine codes for every refusal | P1-035 |
| `order-state.ts` | The 12 states, all 31 transitions, guards, events and posting templates | P1-002, P1-034 |
| `ledger.ts` | Chart of accounts, posting validation and the P-01…P-14 templates | P1-006 |

## Money rules

1. Amounts are **integers** in the smallest unit: EUR cents, TND millimes.
2. `Money.of()` rejects floats, negative values and unsafe integers.
3. Adding or subtracting different currencies throws `MONEY_CURRENCY_MISMATCH`.
4. `Money.parse('80.00', 'EUR')` parses a decimal string exactly; no `parseFloat`.
5. The customer-facing API uses `{ "minor": 8000, "currency": "EUR" }`, never a
   formatted string.

## Commands

```bash
npm install          # from the repository root
npm run build        # type-check and emit dist/
npm test             # build, then run node:test over dist/
```

The test suite includes the 16 published fee fixtures and property tests for
money arithmetic, fee monotonicity, fee/net balance and FX round trips.
