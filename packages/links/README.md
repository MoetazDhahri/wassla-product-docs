# @wassla/links

**Purpose:** the payment-link domain of `P4-004`: the fields a link owns, its states, the reuse rule of `BR-ORD-13` and the checkout guards of `BL12` §5. Pure functions only; the API and the database arrive in `P4-007`.
**Owner:** Hadyl (P4 Business core)
**Ticket:** `P4-004`
**Reviewer:** P3
**Related:** [Payment link and checkout rules](../../01-business-logic/12-payment-link-and-checkout-rules.md) · [Data model §3.3](../../02-architecture/04-data-model.md) · [Escrow and order lifecycle](../../01-business-logic/02-escrow-and-order-lifecycle.md) · [Fees and FX](../domain/README.md)

---

> **Status:** domain model only. No HTTP, no persistence, no slug generator. The caller passes the public id, the slug, the expiry and the clock in.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Types | `src/types.ts` | `PaymentLink`, `LinkStatus`, `DestinationCountry`, `ReceiveCurrency`, `LinkGuard` |
| Creation | `src/link.ts` | `createPaymentLink` validates `BL12` §2.1/§2.2 and returns a `DRAFT` |
| Reuse | `src/link.ts` | `isReusable` — quantity above 1 is reusable (`BR-ORD-13`) |
| Totals | `src/link.ts` | `orderTotalMinor` and `linkTotalMinor` — price × quantity + shipping (`BR-ORD-10`) |
| States | `src/link.ts` | `activateLink`, `pauseLink`, `disableLink`, `effectiveStatus` |
| Guards | `src/link.ts` | `checkLink`, `isPayable` — not found, paused, expired, sold out, country not served |
| Creation rules | `src/validation.ts` | `collectLinkIssues` — prohibited goods, per-order limit and the L0 rule (`P4-008`) |
| Tests | `test/*.test.ts` | 26 tests across fields, states, reuse, totals, guards and creation rules |

## 2. States

`BL12` §2.3 is the authority here, not the backlog and not the data-model table:

| State | Meaning |
|---|---|
| `DRAFT` | Private; never payable; the seller is still editing |
| `ACTIVE` | Payable until expiry or until stock reaches zero |
| `PAUSED` | Seller paused it; open orders continue, new checkouts blocked |
| `EXPIRED` | Past `expiresAt`; derived by `effectiveStatus` even before a timer writes it |
| `DISABLED` | Ops takedown; reads as "not found" to the buyer, so the reason is not leaked |

`SOLD_OUT` is **not** a stored state: it is derived from `quantityRemaining` and returned by `checkLink` as the `OUT_OF_STOCK` guard.

## 3. Checkout guards (`BL12` §5)

`checkLink` evaluates in the documented order and returns one code:

| Result | When |
|---|---|
| `LINK_NOT_FOUND` | Missing, still a `DRAFT`, or `DISABLED` |
| `LINK_PAUSED` | Seller paused it |
| `LINK_EXPIRED` | Past `expiresAt` |
| `OUT_OF_STOCK` | `quantityRemaining` is zero |
| `COUNTRY_NOT_SERVED` | Buyer's country is not in `allowedCountries` |
| `OK` | Payable |

## 4. Validation (`BL12` §2.2)

| Field | Rule |
|---|---|
| `id` | At least 128 bits of randomness, base64url (`BR-CHK-01`) |
| `title` | 3 to 80 characters |
| `description` | Up to 500 characters |
| `refundPolicyText` | Up to 300 characters |
| `unitPriceMinor` | Integer EUR cents, at least €1.00 |
| `shippingMinor` | Integer EUR cents, zero allowed |
| `quantityTotal` | 1 to 999 |
| `allowedCountries` | At least one of France, Italy, Germany (`BR-ORD-12`) |
| `expiresAt` | Between 1 and 30 days away, default 7 (`BR-CHK-02`) |
| `imageFileIds` | At most 5 |

A failure raises `LinkValidationError` with the field name, so the screen can highlight the field without naming the person.

### Creation rules (`P4-008`)

`collectLinkIssues(link, context)` returns every reason the link cannot go live for this seller, in screen order. The context is injected, so the package does not reach into P2's limit service:

| Code | Rule |
|---|---|
| `PROHIBITED_GOODS` | Title, description or goods category matches an Ops-managed rule (`BR-GDS-02`) |
| `LIMIT_ORDER` | Price × quantity + shipping exceeds the seller's per-order limit, inclusive (`BR-KYC-04`) |
| `SELLER_NOT_ELIGIBLE` | The seller is L0; drafting is allowed, publishing is not (`BL12` §2.2) |
| `COUNTRY_NOT_SERVED` | A destination outside France, Italy or Germany (`BR-ORD-12`) |

`DEFAULT_PROHIBITED_GOODS` covers the eight groups of `BL12` §9.2: weapons, counterfeit goods, protected wildlife, medicines, adult content, gambling, crypto and cash-like instruments. The list is data: pass `prohibitedGoods` in the context to replace it, so Ops can update it without a deploy.

Latin terms are matched as whole words, so "cachemire" is not caught by a `cash` rule; non-Latin terms are matched as substrings because word boundaries do not exist for them. The default list is deliberately narrow — it does not block "médicament" in general, only prescription and controlled substances — because over-blocking a legitimate seller is the worse failure.

## 5. Service (`P4-007`)

`LinkService` owns the API behaviour: create, read, list, activate, pause, cancel and expire. Persistence is an injected `LinkRepository`, so the rules are tested without a database; `apps/api` supplies the Postgres implementation and the routes.

```ts
const service = new LinkService({ repository, now, publicBaseUrl, idFactory, pricingVersion });
const { link, publicUrl, buyerTotalMinor } = await service.create({
  sellerId, request, eligibility, idempotencyKey,
});
await service.activate(sellerId, link.id, eligibility);
```

| Rule | Behaviour |
|---|---|
| Ownership | Another seller's id returns `LinkNotFoundError`, never "forbidden" (`P2-011`) |
| Idempotency | Same key and body returns the first link; same key and different body raises `IdempotencyConflictError` (`BR-SEC-08`) |
| Drafting | An L0 seller may save a draft; the L0 rule only blocks activation |
| Publishing | Activation runs the `P4-008` checks and raises `LinkStateError` with the issues |
| Limit and goods | Prohibited goods and the per-order limit block the save itself (`BL12` §2.2) |
| Cancel | Maps to `DISABLED`, because `BL12` §2.3 offers pause and expiry rather than deletion |
| Expiry | `expire(id)` and the `expireDue()` sweep move an active link past its time to `EXPIRED` |
| Preview | The view returns the public URL and `price × quantity + shipping`; the fee is added by the Fee preview endpoint |

`InMemoryLinkRepository` backs the tests and the demo server; it is single-process by design.

## 6. Tests

```powershell
cd packages/links
node --test
```

## 7. Divergence from the other documents

| Document | Status list | This package |
|---|---|---|
| `BL12` §2.3 (business logic) | `DRAFT`, `ACTIVE`, `PAUSED`, `EXPIRED`, `DISABLED` | **Followed** |
| `06-workstreams/p4-...` `P4-004` | "active, used, expired, cancelled" | Not followed: those are order outcomes, not link states |
| `02-architecture/04-data-model.md` §3.3 | `DRAFT`, `ACTIVE`, `EXPIRED`, `DISABLED`, `SOLD_OUT` | Data model updated to match `BL12`, with `SOLD_OUT` documented as derived |

The README source-of-truth order puts the business-logic file above the architecture file and the backlog, so `BL12` wins. A catalog entry in `01-business-logic/00-business-rules-catalog.md` should settle the link status list for good.

## Open questions

1. Does a reusable link decrement `quantityRemaining` at checkout start or at capture? `BL12` §7 only says a sold-out link fails at `BY-01` and `BY-03`. `P4-007` must pick one and `P1-010` must agree.
2. Is the per-order limit checked against `linkTotalMinor` (worst case) or the buyer's chosen quantity? CP-1 is a creation-time check, so this package exposes both.
