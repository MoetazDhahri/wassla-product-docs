# Privacy review and retention (P2-049)

**Owner:** P2 Trust & Platform. **Reviewed:** 2026-12-06. **Lawyer input:** open
items are marked `[CONFIRM]` and carried in the decision register.

## Data inventory

| Data | Class | Where | Purpose | Retention |
|---|---|---|---|---|
| Phone number | Personal | `auth.users`, sessions | Login and support | Account life + legal hold |
| Display name, activity, governorate, language, currency | Personal | `auth.users` | Profile and limits | Account life |
| ID number | Sensitive | KYC storage / encrypted field | Identity verification | `[CONFIRM]` (proposal: 5 years after closure) |
| KYC document images, selfie | Sensitive | Private object storage | Verification | `[CONFIRM]` (proposal: 5 years) |
| RIB and holder name | Sensitive financial | `kyc.payout_accounts` | Payout | `[CONFIRM]` (proposal: 10 years) |
| Orders, disputes, evidence | Personal/financial | `money.*`, `disputes.*` | Contract and dispute handling | `[CONFIRM]` (proposal: 10 years) |
| Audit entries | Staff/personal references | `audit.entries` | Security and accountability | 24 months, append-only |
| Logs and traces | Minimised | Observability sinks | Operations | 30 days |
| Tickets and help text | Personal | `ops.tickets` (P2-047) | Support | 24 months |

## Controls verified

- **Minimisation** — phone masked in Ops, no card data anywhere, document views
  only through signed links, audit summaries omit names, RIB and free text.
- **Purpose limitation** — each table has a single owning module and the audit
  actions name the purpose (KYC review, dispute decision, seller review).
- **Access** — least-privilege matrix; support cannot decide KYC/disputes/risk;
  every Ops read is audited; reveal of a masked value requires a reason.
- **DSR** — export and erasure are routed through the account closure flow;
  financial records outlive erasure with an explanation (`BR-PRV-02`).
- **Retention** — daily backup retention is 30 days; the legal retention table
  above is the current proposal.
- **Consent** — sharing consents are time-boxed and withdrawable (`BR-CON-01`).

## Open questions

1. Confirm the document and RIB retention periods with the lawyer.
2. Confirm whether closed-account audit entries can be kept 24 months.
3. Confirm the buyer-link retention (90 days proposed) under GDPR advice.
4. Add the privacy notice and lawful-basis text to the seller onboarding copy.

## Sign-off

P2 has completed the technical review. The privacy notice and the retention
numbers need legal confirmation before the pilot; no Must feature depends on an
unreviewed data flow.
