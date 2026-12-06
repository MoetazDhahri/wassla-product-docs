# @wassla/kyc

KYC L0/L1 model. **Owner:** P2 Trust & Platform (`P2-013`).

## Rules

| Level | Required | Limit per order | Limit per month |
|---|---|---|---|
| L0 | Phone only | Cannot receive payment | — |
| L1 | ID front/back, selfie, RIB | €300 | €1,000 |
| L2 | L1 + activity proof + 3 released orders | €1,000 | €5,000 |
| L3 | L2 + company/tax ID | €3,000 | €25,000 |

Limits are exposed as `KYC_LEVEL_CONFIG` and mirror BL00 section D. The catalog
remains the source of truth if a number changes.

- `submitCase()` opens or resubmits an L1 case; pass `L2` or `L3` for the next
  level's evidence case.
- `reviewDocument()` is Ops-only; a rejection requires a reason and leaves the
  case **open** with `reason_code` readable by the seller.
- `approveL1()` grants L1 only when all four required documents are `APPROVED`.
  It updates `auth.users`, writes `kyc.level_history` and audits the decision.
- `evaluateL2Upgrade()` grants L2 only when the activity proof is approved and
  there are three released orders with no dispute (`BR-KYC-03`). It runs
  automatically when Ops approves an `ACTIVITY_PROOF`, and is safe to call after
  every release.
- `approveL3()` grants L3 only from L2 with an approved company document.
- `reduceLevel()` lets Ops downgrade with a written reason; every level change
  is written to history and audited.
- A document must have `scan_status = CLEAN` before it can be reviewed.

## Use

```ts
import { PgKycDatabase, KycService } from "@wassla/kyc";
import { Pool } from "pg";

const kyc = new KycService(
  new PgKycDatabase(new Pool({ connectionString: process.env.DATABASE_URL })),
);

const { caseId } = await kyc.submitCase(sellerId);
await kyc.reviewDocument({
  documentId,
  reviewerId,
  decision: "APPROVED",
});
await kyc.approveL1({ caseId, reviewerId, traceId });
const status = await kyc.getStatus(sellerId);
```

## Test

```bash
pnpm --filter @wassla/kyc test
pnpm --filter @wassla/kyc test:integration
```

The integration suite covers full L1 approval, level history, readable document
rejection, missing documents, quarantined documents, L2 automatic upgrade and
the L3/downgrade path.

## Limits (`P2-015`)

```ts
import { checkLimits } from "@wassla/kyc";

const verdict = checkLimits({
  level: "L1",
  amountMinor: 30_000,
  usedThisMonthMinor: 8_000,
  currency: "EUR",
});
// allowed, reasonCode: null, remainingThisMonthMinor: 62_000
```

- L0 is refused for any positive payment (`kyc_level_too_low`).
- L1/L2/L3 use the catalog table: per-order and monthly limits.
- Refusals carry `per_order_limit_exceeded` or `monthly_limit_exceeded` plus the
  remaining per-order and monthly amounts.
- TND amounts are compared at the planning rate (`BR-FX-06`) and the result is
  expressed back in the seller's currency.
- The OpenAPI internal contract is `POST /v1/internal/limits/check`.


## RIB ownership (`P2-021`)

```ts
import { checkRibOwnership } from "@wassla/kyc";

const check = checkRibOwnership({
  verifiedName: "Amel Ben Salah",
  ribHolderName: "SALAH, Amel",
});
// { decision: "MATCH", score: 1, ... }
```

- Name comparison follows `BR-KYC-07`: accents, punctuation, particles and word
  order are ignored, and Arabic letters are transliterated.
- `>= 0.90` matches, `0.75` to `< 0.90` goes to Ops review, `< 0.75` is rejected
  (`BR-KYC-02`).
- `registerPayoutAccount()` stores the encrypted RIB and the holder name, sets
  `VERIFIED` / `PENDING` / `REJECTED`, records the score and audits
  `kyc.payout_account.checked` without names or the RIB.
- `assertPayoutAllowed()` allows a payout only when the latest account is
  `VERIFIED`.
