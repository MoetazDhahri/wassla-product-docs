# Security baseline checklist

**Owner:** P2 Trust & Platform (`P2-032`). **Scope:** the Must features on `main`
at the M2 freeze (2026-12-06). **Reviewer:** P1.

| Area | Control | Evidence | Status |
|---|---|---|---|
| Authentication | Phone OTP, hashed codes, 5 attempts, hourly/daily/device limits, SMS-pumping signal | `@wassla/auth`, P2-009/P2-027, `packages/auth/test` | Pass |
| Sessions | 15-minute HS256 access token, rotating hashed refresh, server-side revoke | P2-010, `packages/auth/test/unit/sessions.test.ts` | Pass |
| Step-up | OTP proof with purpose and short expiry | `feat/p2-043-step-up-otp` (in review) | Pending merge |
| Authorization | Least-privilege Ops matrix, ownership 404, different appeal reviewer, route manifest | P2-011, `packages/auth/src/access.ts`, `apps/api/src/http/access.ts` | Pass |
| Input validation | Zod env/config, typed link/dispute/profile validators, size caps | `packages/config`, `packages/links`, `apps/api/src/money/disputes` | Pass |
| Secrets | No tracked `.env`, start-up placeholder rejection, secret scan in `pnpm check`, dependency audit gate | P2-005, P2-051, `scripts/check-secrets.mjs`, `scripts/check-audit.mjs` | Pass |
| Logging | Structured logs, phone/name/document redaction, trace IDs | P2-006, `packages/observability` | Pass |
| Storage | Private bucket contract, signed URLs capped at 10 minutes, scan quarantine, Ops read audit | P2-014, `packages/storage` | Pass |
| Field encryption | ID number and RIB encrypted with an application key | `feat/p2-026-field-encryption` (in review) | Pending merge |
| Rate limits | OTP limits, link/checkout guards, queue backpressure | P2-027, P1 guards | Pass |
| Backup | Encrypted daily backups, verified manifest, restore drill record | P2-029 (`packages/backups`, `infra/backup`) | Pass |
| Dependency risk | High/critical advisories blocked; owners and expiry recorded | P2-051, `security/audit-exceptions.json` | Pass |
| Personal data | Minimisation, masked fields, retention schedule, audited reveal | P2-049 review, `packages/audit` | Pass with open questions |

## Findings

| # | Severity | Finding | Owner | Decision |
|---|---|---|---|---|
| 1 | High | Field-level encryption is in a separate PR and not enforced by the API yet | P2 / `P2-026` | Merge `P2-026` before the M2 exit; no other high finding |
| 2 | Medium | Four dev-only advisories are accepted until 2027-06-30 | P2 | Dependabot updates; expiry enforced by CI |
| 3 | Low | Retention values marked `[CONFIRM]` still need legal input | P2 + legal | Carried into the decision register |

No unfixed high finding other than the in-flight field-encryption work is known.
