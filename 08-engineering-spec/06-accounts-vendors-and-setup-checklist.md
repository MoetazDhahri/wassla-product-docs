# Accounts, Vendors and Setup Checklist

**Purpose:** list every external account and vendor needed to build, demo and pilot Wassla, who owns it, what it costs, what it unblocks, the exact "ready when" test, and where the credentials and secrets live.
**Owner:** P2 (Trust & Platform)
**Related:** [Tech stack BOM](01-tech-stack-bill-of-materials.md) · [Infrastructure spec](05-infrastructure-spec.md) · [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) · [Partner integration](../02-architecture/06-partner-bank-integration.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Decision closure register](11-decision-closure-register.md) · [Notification channels](../04-decisions/ADR-012-notification-channels.md)

---

> **Status:** the account list follows BOM section 7. Costs are indicative and marked `[CONFIRM]`; free tiers change. A vendor is not "ready" until the ready-when test passes and the credentials are in the shared vault.

## 1. How to use this checklist

1. Each row has one accountable owner and one backup owner.
2. "Blocks" says what cannot proceed until the account exists: `Build`, `Demo`, `Pilot`, `Launch`.
3. "Ready when" is a test, not a purchase confirmation.
4. Credentials go to the team password manager and, for runtime secrets, to the environment secret store. Never to chat, tickets or the repo.
5. Every account uses the team email, 2FA, and a named billing owner.
6. A vendor that touches personal data also needs a DPA or the equivalent before real data.

## 2. Master account table

| # | Account / vendor | Purpose | Owner | Backup | Cost `[CONFIRM]` | Blocks | Ready when |
|---|---|---|---|---|---|---|---|
| 1 | GitHub organisation | Source, actions, packages | P2 | P3 | Free / Team | Build | Repo exists, branch protection, Actions run |
| 2 | npm organisation | Private packages if needed | P2 | P1 | Free / paid | Build | Token scoped, package publish tested |
| 3 | Expo / EAS | Mobile builds and push | P3 | P1 | Free tier / paid | Demo | Development build installs on a real phone |
| 4 | Apple Developer | iOS build and TestFlight | P3 | P2 | €99/year | Demo | Certificate and provisioning profile valid |
| 5 | Google Play Console | Android internal testing | P3 | P2 | €25 once | Demo | Signed AAB uploaded to internal track |
| 6 | Anthropic | Assistant and helpers | P4 | P2 | Usage | Demo | API key works, budget alert set, retention configured |
| 7 | Speech-to-text provider | Voice entries | P4 | P3 | Usage | Could | Darija sample transcribed, retention configured |
| 8 | Twilio (SMS) | OTP and critical SMS | P2 | P1 | Usage | Demo | Test SMS delivered to a Tunisian number |
| 9 | WhatsApp BSP | Seller critical templates | P4 | P2 | Usage | Pilot | Template approved, opt-in flow tested `[CONFIRM]` |
| 10 | Resend or Amazon SES | Transactional email | P2 | P4 | Usage | Demo | Domain verified, DKIM/SPF/DMARC pass, test email inbox |
| 11 | Sentry | Error tracking | P2 | P3 | Free / Team | Demo | Events arrive with release and redaction |
| 12 | Grafana Cloud | Metrics, logs, traces, alerts | P2 | P1 | Free / paid | Pilot | OTel data arrives, one alert fires to the channel |
| 13 | Cloudflare | DNS, TLS, WAF, R2 | P2 | P1 | Free / Pro | Demo | DNS resolves, TLS valid, WAF rule tested |
| 14 | Railway | Sandbox API, worker, DB, Redis | P2 | P1 | Usage | Demo | API and worker deploy, DB and Redis reachable |
| 15 | Vercel | Checkout and ops static | P3 | P2 | Free / Pro | Demo | Checkout URL serves on a custom domain |
| 16 | AWS | Pilot and production | P2 | P1 | Usage | Pilot | Account, OIDC role, budget alert, IaC apply |
| 17 | Domain registrar | `wassla.tn` or `.com` | P3 | P2 | Yearly | Demo | Domain owned, renewal auto, nameservers set |
| 18 | Partner bank sandbox | Payments, escrow, payouts | P1 | P2 | Contract | Demo | Test payment and webhook succeed |
| 19 | Carrier / tracking sandbox | Tracking numbers and events | P1 | P2 | Contract / free | Pilot | One test shipment tracks end to end |
| 20 | Password manager | Team vault | P2 | P3 | Small | Build | All members have 2FA and shared vault access |
| 21 | Google Workspace or email | Team mail and billing | P2 | P3 | Small | Build | Team addresses and aliases exist |
| 22 | Uptime monitor | External check | P2 | P1 | Free / small | Pilot | Checkout and API checks alert on failure |
| 23 | Legal / accounting contact | Contracts, terms, tax | P3 | P1 | Project | Pilot | Named contact and engagement letter |
| 24 | Design / font licence | Arabic and Latin type | P3 | P3 | Free / paid | Demo | Licences recorded for the chosen fonts |

## 3. Per-account checklist

For each account above, record:

| Field | Meaning |
|---|---|
| Account name | The exact organisation or project name |
| Plan and tier | Free, team, usage, contract |
| Region | If the vendor stores data in a region |
| Owner and backup | Named people, not a team alias |
| Login method | SSO or email plus 2FA |
| Secret location | Password manager entry and runtime secret name |
| Billing | Card, budget alert, renewal date |
| Data processing | DPA signed, retention setting, training off |
| Ready evidence | Screenshot, test log or message ID |
| Notes | Limits, quirks, support contact |

A row is incomplete if the owner, the secret location or the ready evidence is missing.

## 4. Environment variables inventory

Names only; values live in the secret store. This is the checklist for provisioning a new environment.

| Group | Variables | Required in |
|---|---|---|
| App | `NODE_ENV`, `APP_ENV`, `PORT`, `LOG_LEVEL`, `TZ` | All |
| Database | `DATABASE_URL`, `DATABASE_POOL_MAX` | All |
| Redis | `REDIS_URL`, `QUEUE_PREFIX` | All |
| Auth | `JWT_ISSUER`, `JWT_AUDIENCE`, `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `OTP_PEPPER` | All |
| Field encryption | `FIELD_KEY_ID`, `FIELD_KEY` | All |
| Partner | `PARTNER_BASE_URL`, `PARTNER_CLIENT_ID`, `PARTNER_SECRET`, `PARTNER_WEBHOOK_SECRET`, `PARTNER_ACCOUNT_ID` | Sandbox, staging, prod |
| Email | `EMAIL_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | All |
| Push | `PUSH_PROJECT_ID`, `PUSH_KEY` | All |
| SMS | `SMS_ACCOUNT_SID`, `SMS_AUTH_TOKEN`, `SMS_FROM` | All |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE_NAMESPACE` | Pilot |
| AI | `AI_API_KEY`, `AI_MODEL`, `AI_MONTHLY_BUDGET` | All |
| STT | `STT_API_KEY`, `STT_REGION` | Could |
| Storage | `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | All |
| Observability | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`, `SENTRY_DSN`, `RELEASE` | All |
| Flags | `SIMULATION_MODE`, `AI_ENABLED`, `VOICE_ENABLED`, `PAYOUTS_ENABLED`, `CARDS_ENABLED` | All |

Rules: `.env.example` has names and fake values only; a missing required variable fails the boot with a clear message; the production and sandbox values are never shared; rotation is recorded with a date and an owner.

## 5. Domains, DNS and TLS

| Host | Purpose | DNS | TLS |
|---|---|---|---|
| `wassla.tn` or chosen root | Marketing and app links | Registrar → Cloudflare | Cloudflare |
| `app.*` | Seller app API and deep links | CNAME to API or Vercel | Managed |
| `pay.*` | Buyer checkout | Vercel custom domain | Managed |
| `ops.*` | Ops console | Vercel or ALB | Managed + SSO |
| `api.*` | Public API | Cloudflare → Railway or ALB | Managed |
| `status.*` | Status page `[PROPOSED]` | External service | Managed |
| `sandbox.*` | Sandbox variants | Same as above | Managed |

Email authentication: SPF, DKIM and DMARC on the sending domain; a separate subdomain for transactional mail; DMARC starts at `p=none` and moves to `quarantine` after the first month `[PROPOSED]`. Renewal is automatic and monitored.

## 6. Mobile stores

| Item | Android | iOS |
|---|---|---|
| Package / bundle ID | `tn.wassla.app` `[PROPOSED]` | `tn.wassla.app` |
| Signing | Upload key in the vault | Distribution certificate and profile |
| Internal track | Closed testing | TestFlight |
| Push | FCM credentials | APNs key |
| Privacy labels | Data safety form | App privacy |
| Review notes | Demo account and test code | Demo account and test code |
| Store copy | Three languages | Three languages |

The app must not be publicly released before the pilot gate. A store listing can exist as an internal draft.

## 7. Partner sandbox onboarding

Collect and test:

1. Contacts: commercial, technical, incident, settlement.
2. Credentials: client ID, secret, account ID, signing keys.
3. Environment: base URL, region, maintenance windows.
4. Payment methods: card, 3-D Secure, test cards and expected outcomes.
5. Escrow model: hold, release, refund, partial, reversal.
6. Payouts: RIB validation, cut-off times, returned payouts, statuses.
7. Webhooks: event list, signature method, retries, replay, IP ranges.
8. Statements: format, time, reconciliation key.
9. Limits: per transaction, daily, monthly, rate limits.
10. Fees: platform, FX, card, chargeback, payout.
11. Sandbox controls: force outcome, clock, reset.
12. Acceptance: one payment, one refund, one payout, one chargeback, all reconciled.

A partner is "ready when" the sandbox acceptance list above passes and the signed test evidence is stored.

## 8. Messaging setup

| Channel | Setup | Test |
|---|---|---|
| Email | Domain verification, DKIM, SPF, DMARC, from and reply-to | Receipt lands in inbox, not spam |
| SMS | Sender ID or number approved for Tunisia, template for OTP | OTP arrives under 30 seconds |
| WhatsApp | Business account, display name, templates, opt-in | Approved template delivers; opt-out works |
| Push | Project, credentials, token registration | Notification arrives with the app closed |

WhatsApp and SMS fallbacks stay off until the provider and template are approved; until then email and in-app are the real channels.

## 9. AI and speech setup

1. API key with a spend limit and a monthly budget alert.
2. Model IDs pinned per agent; a model change is a release.
3. No training on Wassla data; retention at the minimum the contract allows.
4. Data residency confirmed `[CONFIRM]`.
5. STT provider selected after the Darija benchmark; keep the top two accounts until the decision.
6. Prompt and response logging redacted; audio deleted within 24 hours.
7. A kill switch (`AI_ENABLED=false`) tested; the manual path still works.

## 10. Observability setup

| Vendor | Setup | Ready when |
|---|---|---|
| Sentry | One project per service, release tracking, PII off | An error arrives with a release and no PII |
| Grafana Cloud | OTel endpoint, dashboards, alert contact | A test metric, log and trace are visible |
| Uptime | Checkout, API health, partner mock | A forced failure alerts the on-call channel |
| Log drain | Structured JSON, retention | A request can be traced by request ID |

Alert routes: Ops console primary, email for S2, phone for S1. Every route has a tested owner.

## 11. Security and access setup

| Item | Rule |
|---|---|
| Password manager | All members, 2FA, shared vault, recovery codes |
| 2FA | Required on GitHub, cloud, stores, AI, providers, email |
| SSO | Ops console and cloud where supported |
| GitHub | Branch protection on `main`, required review, secret scanning, Dependabot |
| Cloud | OIDC from CI, no long-lived keys, break-glass role |
| Secrets | Per environment, rotation schedule, access logged |
| Devices | Disk encryption, screen lock, updates |
| Offboarding | Remove access the same day; rotate shared secrets |

## 12. Billing and cost control

| Account | Budget alert | Card | Approver |
|---|---|---|---|
| AWS | 80% and 100% of the monthly cap | Team card | P2 |
| Railway | 80% and 100% | Team card | P2 |
| Vercel | 80% and 100% | Team card | P3 |
| AI provider | Monthly token cap | Team card | P4 |
| SMS / WhatsApp | Monthly cap | Team card | P2 |
| Observability | Plan cap | Team card | P2 |

A cost overrun is a decision, not a surprise: the owner posts the cause and the fix in the weekly review.

## 13. "Ready for the demo" checklist

- [ ] GitHub repo, CI green, branch protection on.
- [ ] Expo dev build on a real Android and a real iPhone.
- [ ] Sandbox API, checkout, ops and database reachable.
- [ ] Partner sandbox payment, refund and webhook pass.
- [ ] SMS OTP and email receipt arrive.
- [ ] AI key works within the budget.
- [ ] Sentry and Grafana receive data.
- [ ] Domains and TLS valid.
- [ ] Demo seller, buyer and order seeded.
- [ ] Backup video recorded from the same build.
- [ ] All team members have 2FA and vault access.

## 14. "Ready for the pilot" checklist

- [ ] AWS accounts and IaC apply cleanly.
- [ ] Partner pilot agreement and production-like sandbox access.
- [ ] WhatsApp templates approved, or a documented fallback.
- [ ] Carrier sandbox tracks one shipment.
- [ ] DPAs signed for every processor with personal data.
- [ ] Penetration test booked or completed.
- [ ] On-call rota and alert routes tested.
- [ ] Backups and restore drill pass.
- [ ] Legal and regulatory rows that block pilot are answered.
- [ ] Decision closure register updated.

## 15. Offboarding and rotation

When a person leaves or a vendor changes:

1. Remove access the same day from GitHub, cloud, stores, AI, messaging, observability and the vault.
2. Rotate every shared secret the person could read.
3. Transfer ownership of accounts to the backup owner.
4. Revoke API keys and delete unused tokens.
5. Record the change in the decision register and the audit log.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-SET-01 | Every external account has one owner, one backup and a secret stored in the vault | Rule | Prevents orphan accounts |
| BR-SET-02 | No vendor receives personal data before a DPA or equivalent is signed | Rule | Privacy |
| BR-SET-03 | Production and sandbox credentials, buckets and databases are never shared | Rule | Blast-radius control |
| BR-SET-04 | A missing required environment variable fails the boot with a clear message | Rule | Avoid half-configured deployments |
| BR-SET-05 | 2FA is required on every account that can move money, send messages or read personal data | Rule | Baseline |
| BR-SET-06 | A vendor is ready only when its ready-when test has recorded evidence | Rule | Prevents "we bought it" from meaning "it works" |

## Open questions

1. Which root domain is used: `wassla.tn`, `wassla.com`, or another? The `.tn` may need local registration evidence.
2. Is Google Workspace justified, or is a simpler team email enough?
3. Does the partner provide a sandbox with a controllable clock, or must the team simulate timing?
4. Which speech-to-text vendor is the front-runner for Darija, and what is the benchmark cost?
5. Is WhatsApp essential before the pilot, or can the pilot run with SMS and email only?
6. Who is the billing approver for overages when P2 is unavailable?
7. Are Apple and Google developer accounts already owned, or do they need to be created?
8. Does the demo need a public status page, or is it internal only?
