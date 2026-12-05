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

- `submitCase()` opens or resubmits an L1 case.
- `reviewDocument()` is Ops-only; a rejection requires a reason and leaves the
  case **open** with `reason_code` readable by the seller.
- `approveL1()` grants L1 only when all four required documents are `APPROVED`.
  It updates `auth.users`, writes `kyc.level_history` and audits the decision.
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
rejection, missing documents and quarantined documents.
