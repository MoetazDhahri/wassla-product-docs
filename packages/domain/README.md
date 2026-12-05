# @wassla/domain

**Purpose:** the single source of truth for money arithmetic: integer minor units, the 4% fee engine and the FX quote rules. Every fee in the product comes from `computeFee`; no other module may multiply by 4%.
**Owner:** Hadyl (P4 Business core)
**Tickets:** `P4-001`, `P4-002`, `P4-003`, `P4-020`
**Reviewer:** P3
**Related:** [Fees, FX and limits](../../01-business-logic/03-fees-fx-and-limits.md) · [Rules catalog](../../01-business-logic/00-business-rules-catalog.md) · [Wallet and ledger](../../01-business-logic/04-wallet-and-ledger-rules.md) · [ADR-006](../../04-decisions/ADR-006-double-entry-ledger-and-integer-money.md) · [Testing and quality](../../02-architecture/10-testing-and-quality.md)

---

> **Status:** pure functions only. No database, no HTTP, no partner call, no clock read unless a caller passes one in. A caller that needs "now" supplies it, so tests are deterministic and the accelerated clock of `P1-004` works.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Money primitives | `src/money.ts` | Safe-integer assertions and `bigint` half-up division; no floating point |
| Fee engine | `src/fee.ts` | `computeFee`, `computeFeeBreakdown`, `computeFeeAfterRefund` per `BL03` §1 |
| FX quotes | `src/fx.ts` | `quoteFx`, `isExpired`, the planning rate and the 30-second expiry |
| Seller preview | `src/preview.ts` | `previewSellerAmounts` (fee + net + TND estimate) and `buyerTotal` (total only) |
| Tests | `test/*.test.ts` | The 16 fee fixtures, the F1–F6 FX fixtures, 1,000+ random property cases and the buyer-api snapshot |
## 2. Fee contract (`BL03` §1)

| Rule | Behaviour |
|---|---|
| Rate | 4% of the order total, where the total is `price × quantity + shipping` (`BR-FEE-01`, `BR-ORD-10`) |
| Payer | The seller, deducted at release; the buyer pays the displayed total (`BR-FEE-02`) |
| Minimum | €1.00 per order (`BR-FEE-03`) |
| Rounding | Once, on the total, half up to the cent (`BR-FEE-04`) |
| Fully refunded | Fee is zero (`BR-FEE-06`) |
| Partially refunded | Fee applies to the amount actually kept (`BR-FEE-06`, `BR-FEE-11`) |
| Cap | The fee never exceeds the amount it applies to (`BR-FEE-10`) |

Worked numbers used as fixtures:

| Amount | Fee | Net |
|---|---|---|
| €80.00 | €3.20 | €76.80 |
| €25.00 | €1.00 | €24.00 |
| €0.50 released | €0.50 | €0.00 |
| €0.00 | €0.00 | €0.00 |

## 3. FX contract (`BL03` §2)

| Rule | Behaviour |
|---|---|
| Rate storage | Integer with six decimals, so 3.4 is `3_400_000` (`BR-FX-07`) |
| EUR → TND | `cents × rate / 100_000`, half up to the millime |
| TND → EUR | `millimes × 100_000 / rate`, half up to the cent |
| Planning rate | `1 EUR = 3.4 TND`, flagged `estimate` (`BR-FX-06`) |
| Quote life | 30 seconds from the server issue time (`BR-FX-04`) |
| Direction | Every quote states `EUR_TO_TND` or `TND_TO_EUR` |

```ts
const quote = quoteFx({ direction: "EUR_TO_TND", amountMinor: 7_680, issuedAt: new Date() });
quote.targetMinor; // 261_120 millimes
quote.rateSource;  // "planning"
quote.isEstimate;  // true
isExpired(quote, new Date(Date.now() + 31_000)); // true
```

## 4. Seller preview (`P4-020`)

`previewSellerAmounts` is the read-only calculator behind the link screen. It returns the total, the fee, the net, and for a TND seller the converted net with the rate and its estimate flag.

```ts
previewSellerAmounts({ unitPriceMinor: 7_000, shippingMinor: 1_000 });
// { totalMinor: 8000, feeMinor: 320, netMinor: 7680, settlement: { currency: "EUR", amountMinor: 7680 } }
```

`buyerTotal` is a separate shape with only `totalMinor` and `currency`, built from an allow-list so a change to the seller preview cannot leak the fee to the buyer (`BR-FEE-02`).

### Release-screen preview (`P4-015`)

`previewReleaseAmounts` is the same calculator for an existing order. It starts from the order total, not a link price, because the total may have changed after a partial refund (`BR-FEE-11`).

```ts
previewReleaseAmounts({ totalMinor: 8_000 });
// { totalMinor: 8000, feeMinor: 320, netMinor: 7680, settlement: { currency: "EUR", amountMinor: 7680 } }
```

It calls `computeFeeBreakdown` and `quoteFx`, the functions the release posting uses, so the preview and the posting differ only by the rate on release day (`BR-FX-03`). The `P4-015` test asserts that equality directly: a partially refunded €80 order previews €2.40 / €57.60, the same numbers the posting computes.

## 5. Tests

```powershell
cd packages/domain
node --test
```

The suite is deterministic: the FX tests construct quotes from a fixed `issuedAt`, and the property tests use a seeded generator rather than `Math.random`.

## 6. Known divergences

| Document | Status values | Resolution here |
|---|---|---|
| `BL12` §2.3 (business logic) | `DRAFT`, `ACTIVE`, `PAUSED`, `EXPIRED`, `DISABLED` | Followed, since `BL12` outranks the backlog |
| `P4-004` acceptance criteria | "active, used, expired, cancelled" | Not followed: those are order-side words for link outcomes |
| Data model §3.3 (architecture) | `DRAFT`, `ACTIVE`, `EXPIRED`, `DISABLED`, `SOLD_OUT` | Not followed: `SOLD_OUT` is derived from `quantity_remaining`, not stored |

The three docs disagree; see the review notes on `P4-004`. The catalog is the tie-breaker per the README source-of-truth order, and it has no link-status rule yet, so `BL12` wins by default and a catalog entry should settle it.

## Open questions

1. `BL03` §1.3 says a half-cent tie can never occur at 4%. The rule is still implemented half up, so a future rate change does not silently change behaviour.
2. Is the €1.00 minimum inclusive of any tax on the fee? `[CONFIRM]` with the accountant (`BL03` open question 2).
