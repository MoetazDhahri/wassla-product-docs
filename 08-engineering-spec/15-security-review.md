# Security review (P2-048)

**Owner:** P2 Trust & Platform. **Scope:** buyer checkout, seller API, Ops console
and the money/trust services. **Status:** completed by P2; independent P1 sign-off
is recorded on the PR.

| Threat | Attack path | Control | Residual risk |
|---|---|---|---|
| Spoofing | Stolen seller token or fake partner webhook | 15-minute access token, rotating refresh, HMAC webhooks with 5-minute tolerance (P2-040) | Device binding / step-up is `P2-041`/`P2-043` |
| Tampering | Edited amount, replayed request | Server-side minor-unit math, immutable events, idempotency keys | None known |
| Repudiation | "Ops never decided" | Append-only audit, reviewer and reason on disputes/KYC/risk | None known |
| Information disclosure | KYC files, RIB/ID, card data in logs | Private bucket + 10-minute signed links, field encryption (`P2-026`), redaction, masking | Field encryption must merge |
| Denial of service | OTP flooding, checkout spam, card testing | OTP limits and abuse signals, rate-limit ports, queue backpressure | Provider-side bot protection is P4 |
| Elevation of privilege | Ops grants Admin, buyer reads another order | Permission matrix, ownership 404, four-eyes appeal, route manifest | None known |
| Supply chain | Vulnerable dependency | Audit gate with dated exceptions, Dependabot, secret scan | Dev-only exceptions until 2027-06-30 |
| Prompt injection | Product text asks the assistant to move money | No money tools, fixed allow-list, data-not-instructions rule | AI helper panels (`P2-042`) must keep it |

## Review method

1. Walked each threat in `02-architecture/08-security-and-privacy.md`.
2. Checked the code path and the regression test that proves the control.
3. Opened a finding when the control is missing or only in an unmerged branch.

## Findings

| # | Severity | Finding | Owner | Status |
|---|---|---|---|---|
| S1 | High | Field-level encryption for ID/RIB is in `P2-026` | P2 | Open until that PR merges |
| S2 | Medium | Production CD and provider secrets are not exercised yet | P2 / `P2-018` | Carried to M2 exit |
| S3 | Low | Public help/ticket text filter needs the same PII filter as chat | P2 / `P2-047` | Open |

No critical finding. S1 must be closed before the M2 exit.
