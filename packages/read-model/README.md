# @wassla/read-model

The seller read models of `P4-012` and `P4-013`: transaction history and the dashboard, folded from the order event log, plus the filters, receipt data and pagination of `P4-019`. Pure functions over events — no database, no HTTP, no clock.

**Owner:** Hadyl (P4 Business core) · **Reviewer:** P3
**Related:** [Payment link and checkout rules](../../01-business-logic/12-payment-link-and-checkout-rules.md) · [Escrow and order lifecycle](../../01-business-logic/02-escrow-and-order-lifecycle.md) · [Contract](../../openapi/wassla-v1.yaml) · [@wassla/domain](../domain/README.md)

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Fold | `src/fold.ts` | `foldOrderEvents` — one projection per order, sorted by sequence, idempotent on replay |
| Transactions | `src/transactions.ts` | `buildTransactions`, `filterTransactions`, `paginateTransactions`, `receiptFor` |
| Dashboard | `src/dashboard.ts` | `buildDashboard` — held, in transit and released, per currency |
| Wire shapes | `src/views.ts` | Snake-case mappers that match `openapi/wassla-v1.yaml` exactly |
| Tests | `test/*.test.ts` | 33 tests, including the `P4-026` replay and performance properties |

## 2. The fold

```ts
const projections = foldOrderEvents(eventLog);
const rows = buildTransactions(projections.values());
const dashboard = buildDashboard(projections.values());
```

Three properties, all tested:

| Property | Why it matters |
|---|---|
| Sorted by `sequence` | An event that arrives out of order is placed correctly, not appended |
| Replayed sequence skipped | Delivering the same event twice changes nothing |
| Missing `order.created` skip | A partial log must not invent facts |

A refund larger than the order total, a non-positive sequence, or a creation event that carries another order's snapshot raises `ReadModelError` rather than producing a wrong number.

## 3. Dashboard buckets

The three buckets are disjoint, so `held + inTransit + released` equals the sum of the matching order totals (`P4-013`).

| Bucket | States | Amount |
|---|---|---|
| Held | `PAID_HELD`, `CONFIRMED`, `DISPUTED` | order total |
| In transit | `SHIPPED`, `DELIVERED_PENDING` | order total |
| Released | `RELEASED`, `PARTIALLY_REFUNDED` | the recorded net |

`CREATED`, `AWAITING_PAYMENT`, `EXPIRED`, `CANCELLED` and `REFUNDED` count in `countsByState` but add nothing to a bucket, because no money is at stake.

An order in another currency is skipped, never converted: the dashboard shows one currency at a time (`BR-FX-02`).

## 4. The writer's contract

The read model folds events; it does not recompute money. Two facts must therefore be on the log:

1. `order.created` carries the `OrderSnapshot` (price, quantity, shipping, total, buyer first name).
2. `order.released` carries `feeMinor` and `netMinor`; a refund event carries the **new** `netMinor` and the **cumulative** `refundedTotalMinor`.

The second matters for `BR-FEE-11`: after a €20 refund on an €80 order the seller keeps €57.60, not €76.80, because the fee is recomputed on the retained amount. The read model cannot derive that without the fee engine, so the writer records it. When a refund event omits `netMinor`, the dashboard falls back to `total − refunded`, which is fee-ignorant; that path is documented and tested so the gap is visible.

## 5. Postgres adapter (`P4-012`)

`apps/api/db/migrations/money` keeps the facts on `money.orders` and the history on `money.order_events`. `src/adapters.ts` feeds this package from those rows.

```ts
const projections = fromMoneyOrders(orderRows); // live path
// or, to replay:
const replay = foldOrderEvents(moneyOrderEvents(orderRows));
```

| Function | Use |
|---|---|
| `fromMoneyOrders(rows)` | Projects the live table; parses `pg`'s bigint strings with a safe-integer check |
| `moneyOrderEvents(rows)` | Rebuilds a replay log from the order timestamps and its final state |

A test asserts both produce identical transaction rows and dashboard, which is the concrete form of the `P4-026` replay property against the real schema. `buyer_first_name` comes from `buyer_contacts.full_name`, first token only.

## 6. Contract mapping

`toTransactionView`, `toTransactionListView` and `toDashboardView` produce exactly the JSON of `openapi/wassla-v1.yaml`:

```ts
toTransactionView(rows[0]);
// { order_id, public_ref, state, total_minor, fee_minor, net_minor, currency,
//   counterparty_first_name, created_at, updated_at, released_at?, receipt_url }
```

The tests assert the key sets, so a change to the contract and a change to the mapper cannot drift apart silently.

## 7. Tests

```sh
pnpm --filter @wassla/read-model test
```

The `P4-026` block proves: replay into an empty model gives identical figures; a shuffled log gives identical totals; duplicate delivery changes nothing; and 10,000 orders build a dashboard in well under the 500 ms budget (about 27 ms here).

## 8. Known gaps

1. No incremental apply: the model is rebuilt from the log each time. That is correct and fast enough for 10k orders; a real deployment adds a checkpointed reducer.
2. `receiptUrl` points at a base that no endpoint serves yet; `P4-019` adds the route.
3. The fold trusts the `state` recorded on each event rather than re-deriving it from the transition id. Re-deriving would catch a writer that records an illegal transition; it needs `TRANSITIONS_BY_ID` at runtime, which this package cannot import without loading TypeScript sources from `node_modules`.
