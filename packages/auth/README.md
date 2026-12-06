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
| Request limits | 5 per phone per hour; 20 per phone per 24 hours; 10 per device per hour |
| Abuse signals | Device burst at 5 per hour; optional alert sink for phone/device limits |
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

## Sessions and tokens

`SessionsService` implements `P2-010`:

- Access token: HS256 JWT, 15 minutes, issuer `wassla`, audience `wassla-api`, claims `sub`, `sid`, `typ=access`.
- Refresh token: 32 random bytes, opaque, 30 days; only its SHA-256 hash is stored.
- Refresh rotates the refresh hash; the previous token is rejected immediately.
- `logout(sessionId, userId)` revokes one session; `logoutAll(userId)` revokes every session.
- A revoked or expired refresh token forces a new OTP sign-in.
- Access tokens are short-lived; server-side revocation is enforced on refresh. Mobile secure storage is the P3 implementation detail.

```ts
const sessions = new SessionsService(database, {
  jwtSecret: process.env.JWT_SIGNING_KEY!,
});
const tokens = await sessions.issueForUser(user.id, deviceId);
const claims = await sessions.verifyAccessToken(tokens.accessToken);
const rotated = await sessions.refresh(tokens.refreshToken);
await sessions.logoutAll(user.id);
```

## Device binding (`P2-041`)

`DeviceBindingService` supports biometric re-login after the first OTP sign-in:

```ts
const bound = await devices.bind({ userId, name: "iPhone", platform: "ios" });
// Return bound.deviceKey once; the client stores it in secure storage.
const verified = await devices.verify(deviceKey);
const list = await devices.list(userId);
await devices.revoke({
  userId,
  deviceId: bound.deviceId,
  revokedBy: userId,
  actorType: "seller",
});
```

- Only a SHA-256 hash of the device key is stored.
- A revoked or unknown key fails with `device_not_found`; the caller falls back
  to OTP.
- Sellers can list and revoke their own devices; staff can revoke any device.
- Bind and revoke actions are audited.

## Access control

`P2-011` adds the least-privilege matrix and ownership helpers:

| Role | Can do |
|---|---|---|
| `support` | Read orders, disputes and seller summaries |
| `ops_agent` | Read orders/disputes/KYC/risk/seller summaries |
| `ops_reviewer` | Decide orders/disputes, review appeals, suspend sellers |
| `compliance` | Decide KYC, read/export audit, read risk |
| `admin` | Every named permission, including config |
| `sandbox_operator` | Sandbox controls only |

- `assertPermission(role, permission)` throws a safe 403.
- `assertOwnership(actorId, ownerId)` throws a 404 for a mismatch so another
  user's row never leaks.
- `assertDifferentReviewer(first, appeal)` enforces AT22.
- `recordRoleChange(audit, input)` writes `ops.staff.role.changed` to the audit
  log with actor, subject, from/to, reason and trace id.

The API keeps `API_ROUTE_ACCESS` in `apps/api/src/http/access.ts`; the server's
route-name type is derived from it, so a new route cannot ship without an access
rule.

## Step-up proofs (`P2-043`)

`StepUpService` asks for a fresh OTP before a sensitive action:

```ts
const started = await stepUp.request({
  userId,
  phoneNumber,
  action: "WITHDRAWAL",
  amountMinor: 50_000,
  currency: "EUR",
  biometricRequired: true,
});

const proof = await stepUp.complete({
  challengeId: started.challengeId,
  code,
  biometricVerified: true,
});

await stepUp.consume({
  proofToken: proof.proofToken,
  action: "WITHDRAWAL",
  amountMinor: 50_000,
  currency: "EUR",
});
```

- A proof is bound to one action, amount and currency.
- It expires after five minutes and can be consumed once.
- Withdrawals, card reveal, consent and auto-payout map to the OTP purpose.
- Request, issue and consume results are audited.
- A biometric requirement blocks issuance until the caller confirms it.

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

## Business accounts (`P2-046`)

- `BusinessAccountService` keeps members in `auth.account_members`: `owner`,
  `operator` (create links) and `viewer` (read only).
- The seller account keeps its KYC level and limits; roles only decide who may
  act, so adding a member never changes the limits.
- `assertCan()` returns the role or a 403 for `create_link`/`withdraw`;
  withdrawals and member management stay owner-only, and the owner step-up
  remains the separate P2-043 check.
- Invite, role change and removal are audited as `account.member.*`.
