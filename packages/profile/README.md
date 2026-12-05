# @wassla/profile

Seller profile read/update service. **Owner:** P2 Trust & Platform (`P2-012`).

## Fields

| Field | Rule |
|---|---|
| `displayName` | 1–80 characters; changing it after KYC approval requires re-verification |
| `activityType` | Optional text, at most 80 characters |
| `governorate` | Optional text, at most 80 characters |
| `language` | `ar-TN`, `fr` or `en` |
| `currency` | `EUR` or `TND`, default `EUR` |
| `notificationPreferences` | `push`, `sms`, `email` booleans |
| `kycLevel` | Read-only, from `auth.users` |

Every successful update writes `seller.profile.updated` to the audit log with the
changed field names (never their values). A name change on an L1+ account is
refused with `reverification_required` until the KYC flow records a new verified
name.

## Use

```ts
import { PgProfileDatabase, ProfileService } from "@wassla/profile";
import { Pool } from "pg";

const profiles = new ProfileService(
  new PgProfileDatabase(new Pool({ connectionString: process.env.DATABASE_URL })),
);

const profile = await profiles.getProfile(sellerId);
const updated = await profiles.updateProfile(
  sellerId,
  {
    language: "fr",
    currency: "TND",
    notificationPreferences: { push: true, sms: false, email: true },
  },
  { traceId },
);
```

The HTTP `/v1/me` and `/v1/limits` routes remain wiring work for the protected
API layer; the mobile settings screen already consumes those shapes from OpenAPI.

## Test

```bash
pnpm --filter @wassla/profile test
pnpm --filter @wassla/profile test:integration
```
