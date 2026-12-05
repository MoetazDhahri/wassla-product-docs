# @wassla/auth

Phone OTP sign-up and login for the Wassla seller app. **Owner:** P2 Trust &
Platform (`P2-009`).

## Rules implemented

| Rule | Value |
|---|---|
| Code | 6 digits, generated with `crypto.randomInt` |
| Lifetime | 5 minutes |
| Attempts | 5, then a 15-minute lock |
| Resend cooldown | 60 seconds |
| Request limits | 5 per phone per hour; 10 per device per hour |
| Storage | HMAC-SHA256 with `OTP_HASH_PEPPER`; plaintext code never stored |
| Reuse | One active code per phone and purpose; consumed on success |
| New user | Created at KYC level `L0` |
| Logging | Codes are passed only to the `OtpSender`; never logged |

The lock duration and hourly limits are `[PROPOSED]` defaults from the security
design; `P2-027` hardens them with SMS-pumping detection.

## Use

```ts
import { PgAuthDatabase, OtpService } from "@wassla/auth";
import { Pool } from "pg";

const database = new PgAuthDatabase(new Pool({ connectionString: process.env.DATABASE_URL }));
const service = new OtpService(database, {
  pepper: process.env.OTP_HASH_PEPPER!,
  sender: providerSmsSender, // Twilio adapter in the API runtime
});

const challenge = await service.requestOtp({
  phoneNumber: "+21620000000",
  deviceId,
});

const session = await service.verifyOtp({
  challengeId: challenge.challengeId,
  code,
});
// session.userId, session.kycLevel === "L0" for a new user, session.isNewUser
```

`MemoryOtpSender` is for tests only. A production sender must never log the code.

## Errors

| Code | Status | Meaning |
|---|---|---|
| `validation_failed` | 400 | Bad phone or purpose |
| `rate_limited` | 429 | Cooldown or hourly limit |
| `otp_locked` | 429 | Five failures; wait for the lock |
| `otp_invalid` | 422 | Wrong, consumed or unknown challenge (no existence leak) |
| `otp_expired` | 422 | The five-minute window passed |

## Test

```bash
pnpm --filter @wassla/auth test                # no database
pnpm --filter @wassla/auth test:integration    # PostgreSQL with migrations applied
```
