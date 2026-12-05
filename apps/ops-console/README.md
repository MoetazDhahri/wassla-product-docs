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
pnpm --filter @wassla/ops-console test:integration
pnpm --filter @wassla/ops-console typecheck
```

The tests cover the idle policy, role navigation, the two-step login, the
banner, forbidden sections and the no-seller-data rule. The order suite adds
filters, timeline ordering, ledger postings, the audited detail read and a
1,000-order query under two seconds.

## Order queue and detail (`P2-017`)

- `PgOpsOrderRepository` reads `money.orders`, `money.order_events` and the
  ledger postings; the in-memory repository is for the shell and tests.
- Filters: state, seller id, min/max total and a date range. The page is
  newest-first, 25 per page by default and capped at 100.
- `getDetail()` writes `ops.order.viewed` **before** returning the timeline, so
  an Ops read is never unaudited. A missing order returns `null` and writes
  nothing.
- The timeline is ordered by `occurredAt` then `orderSeq`; each row shows the
  actor, the transition and the reason code when present.


## KYC review (`P2-019`)

- `OpsKycService` lists open cases oldest-first with the age timer; `overdue`
  is true at 24 hours (`BR-KYC-01`) and the row/header is highlighted.
- Document images are only rendered from `@wassla/storage` signed links; a
  quarantined document shows a "not available" message instead. Every link is
  a 10-minute URL and every view writes an audit entry.
- `reviewDocument()` requires an approval (`A01`–`A03`) or rejection (`R01`–`R10`)
  reason code; both are audited with the code.
- `approveCase()` grants L1 only when all four required documents are approved,
  writes `kyc.case.approved` and `ops.kyc.case.approved`, and calls the
  `SellerNotifier` port (`kyc.approved.seller`).
- `handleKycReviewAction()` is the server action used by the HTML forms and
  returns a safe success/error message.

## Not in this slice

The real OTP/MFA gateway, the queues (OP-03 to OP-11) and the production web
framework are later tickets (`P2-017`, `P2-019`, `P2-030`). This package is the
shell and its policy layer.

## Disputes (`P2-024`)

- `OpsDisputeService.listOpen()` shows open disputes oldest-first with the
  five-working-day deadline and an overdue marker.
- `getDetail()` audits `ops.dispute.viewed`; the page shows the reason, text,
  buyer contact and the order timeline.
- A decision requires `disputes:decide` and a reason code (`D01`�`D05`).
  `RELEASE`, `FULL_REFUND` and `PARTIAL_REFUND` call the P1 order action inside
  the same transaction, then write `dispute.decided`.
- Partial refunds must be above zero and below the order total.
