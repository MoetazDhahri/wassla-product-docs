# @wassla/ops-console

Internal operations console. **Owner:** P2 Trust & Platform (`P2-016`), with P3
for UI review.

## What is implemented

| Concern | Behaviour |
|---|---|
| Sign-in | Phone OTP **then** a TOTP second factor (RFC 6238). No session exists after the OTP alone. |
| Session | 15-minute idle lock, warning at 14 minutes, sign-out clears the session (`BR-OPS-04`). |
| Navigation | Sidebar is derived from `ROLE_PERMISSIONS` in `@wassla/auth`; a forbidden URL renders a 403 layout and the content is not rendered. |
| Simulation banner | Full-width, non-dismissible on every page outside production (`BR-DEM-01`). |
| Seller data | `OpsCaseContext` returns `null` until a case is opened and clears on close. The overview and every shell page load no seller data. |
| Layout | Top bar, environment indicator, role-filtered sidebar, OP-02 to OP-12 placeholders. |

## Demo credentials (sandbox only)

`createDemoOpsAuthGateway()` is an in-memory adapter for the shell. It is
**never** used in staging or production; `P2-019` replaces it with the API
adapter.

| Phone | Role |
|---|---|
| `+21650000000` | support |
| `+21650000001` | ops agent |
| `+21650000002` | ops reviewer |
| `+21650000003` | compliance |
| `+21650000004` | admin |
| `+21650000005` | sandbox operator |

- OTP code: `246810`
- TOTP secret: `JBSWY3DPEHPK3PXP` (any authenticator app)

## Use

```ts
const sessions = new OpsSessionManager();
const flow = new OpsLoginFlow(createDemoOpsAuthGateway(), sessions);

await flow.submitPhone("+21650000001");
await flow.submitOtp("246810");
await flow.submitSecondFactor(generateTotp(DEMO_TOTP_SECRET, new Date()));

const html = renderOpsSectionPage({
  session: sessions.current()!,
  environment: "sandbox",
  activeSection: "verification",
  caseContext,
});
```

## Test

```bash
pnpm --filter @wassla/ops-console test
pnpm --filter @wassla/ops-console typecheck
```

The tests cover the idle policy, role navigation, the two-step login, the
banner, forbidden sections and the no-seller-data rule.

## Not in this slice

The real OTP/MFA gateway, the queues (OP-03 to OP-11) and the production web
framework are later tickets (`P2-017`, `P2-019`, `P2-030`). This package is the
shell and its policy layer.
