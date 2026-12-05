# Security and Privacy

**Purpose:** define the threat model, authentication and authorisation, data classification and encryption, privacy rights, logging rules, third-party data flows, incident response and the controls that must exist before a real user or a real euro touches the system.
**Owner:** P2 (Trust & Platform)
**Related:** [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [System overview](01-system-overview.md) · [API and events](05-api-and-events.md) · [Partner bank integration](06-partner-bank-integration.md) · [Data model](04-data-model.md) · [Infrastructure and observability](09-infrastructure-and-observability.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Risk register](../05-risk-compliance/02-risk-register.md) · [Data residency and privacy](../04-decisions/ADR-015-data-residency-and-privacy.md) · [Agent guardrails](../04-decisions/ADR-010-ai-agent-guardrails.md) · [Notification channels](../04-decisions/ADR-012-notification-channels.md)

---

> **Status:** controls are `[v1]` where a rule or ADR already exists; values marked `[PROPOSED]` need agreement. Legal bases, breach notification duties and residency are `[CONFIRM]` with a Tunisian lawyer and the partner. The security design is a pilot-grade baseline, not a certification.

## 1. Assets, actors and trust boundaries

### 1.1 Assets

| Asset | Why it matters | Where it lives |
|---|---|---|
| Money and ledger postings | The product promise | PostgreSQL, partner statements |
| Seller identity and KYC files | Legal obligation, high harm if leaked | Private object storage, KYC tables |
| RIB and payout details | Direct financial harm | Encrypted field, partner |
| Card data | Scheme rules, severe harm | Partner only; never Wassla |
| Buyer contact and address | Personal data, delivery | Order tables, carrier |
| Chat messages | Personal data, abuse evidence | PostgreSQL |
| Auth tokens and device keys | Account takeover | Device secure storage, session store |
| AI prompts and transcripts | Personal data, cost | Model provider, logs |
| Secrets and signing keys | Everything | Secrets manager / KMS |

### 1.2 Actors

| Actor | Trust | Main risk |
|---|---|---|
| Seller | Authenticated, verified to a level | Account takeover, fraud, chargeback abuse |
| Buyer | Anonymous, token-scoped | Card testing, social engineering, fake disputes |
| Ops agent | Staff, MFA | Insider access, mistakes, over-broad rights |
| Reviewer / compliance / Admin | Staff, higher privilege | Privilege abuse, conflict of interest |
| Partner bank | Contractual, signed webhooks | Spoofed callbacks, replay, data leak |
| Messaging, email, push, AI, STT providers | Processor | Data leak, prompt injection, retention |
| Attacker | Untrusted | Takeover, enumeration, injection, DoS |

### 1.3 Trust boundaries

```mermaid
flowchart LR
    Seller[Seller app] -->|TLS, bearer token| Edge[Cloudflare / WAF]
    Buyer[Buyer browser] -->|TLS, private token| Edge
    Ops[Ops console] -->|TLS, SSO + MFA| Edge
    Edge --> API[API]
    API --> DB[(PostgreSQL)]
    API --> Q[(Redis / queues)]
    API --> Store[(Private object storage)]
    API -->|signed, outbound| Partner[Partner bank]
    Partner -->|signed webhook| API
    API -->|minimised| Providers[Email, push, SMS, WhatsApp, AI, STT]
    API --> Obs[Logs, metrics, traces]
```

The API is the only component that talks to the database and the partner. Clients never call the partner directly except through the partner's hosted payment page, which is outside the Wassla trust boundary and handles card data.

## 2. Threat model (STRIDE)

| Threat | Example | Control |
|---|---|---|
| **Spoofing** | Stolen seller token, fake partner webhook | Short tokens, device binding, HMAC + timestamp, mTLS or IP allow-list where available |
| **Tampering** | Changed amount, replayed request, edited link | Server-side validation, immutable events, idempotency, signed payloads |
| **Repudiation** | "I never confirmed", "Ops never decided" | Audit log, decision reasons, immutable order events, model version on AI actions |
| **Information disclosure** | KYC files, RIB, card data in logs | Encryption, field-level encryption, redaction, signed short-lived links, least privilege |
| **Denial of service** | OTP flooding, checkout spam, card testing | Rate limits, CAPTCHA where lawful, risk rules, queue backpressure |
| **Elevation of privilege** | Ops agent grants Admin, buyer token reads other orders | Role matrix, four-eyes on sensitive actions, scoped tokens, tests |
| **Prompt injection** | Product name tells the assistant to move money | Fixed tool allow-list, no money tools, untrusted content, safety tests |
| **Supply chain** | Malicious dependency, leaked token | Lockfile, Dependabot, secret scanning, least-privilege CI tokens |

The top risks from the [risk register](../05-risk-compliance/02-risk-register.md) — `RSK-08`, `RSK-18`, `RSK-20` — must be re-reviewed against this model before pilot.

## 3. Authentication

| Principal | Method | Lifetime | Step-up | Notes |
|---|---|---|---|---|
| Seller | Phone + 6-digit OTP | Access 15 min, refresh 30 days `[PROPOSED]` | Biometric or OTP for withdrawal, card details, RIB change, consent (`BR-SEC-11`) | 5 attempts then lock with a wait (`BR-SEC-01`); device bound |
| Seller device | Device key in secure storage | Until removed | Biometric for sensitive actions | New device triggers `NT-X03`; old sessions can be revoked |
| Buyer | Private token in the emailed link | 90 days, one order `[PROPOSED]` | None | Cannot list orders, cannot see other buyers, no account |
| Ops staff | SSO + MFA | Session 8 h, idle 30 min `[PROPOSED]` | Re-auth for Role change, large refunds, export of personal data | Roles in section 4 |
| Partner | HMAC signature + timestamp + event ID | Per request | n/a | Reject older than 5 minutes; deduplicate |
| Provider callbacks | HMAC or provider signature | Per request | n/a | Verify before parsing |
| CI/CD | OIDC to the cloud, no long-lived keys | Per job | Protected environment approval | No personal cloud keys in the repo |

OTP rules: 6 digits, 5-minute expiry, 5 attempts, 60-second resend cooldown, one active code per purpose, codes hashed at rest, never logged, never accepted in chat (`BR-AI-02`).

## 4. Authorisation and role matrix

| Resource / action | Seller | Buyer token | Ops agent | Reviewer | Compliance | Admin | API key |
|---|---|---|---|---|---|---|---|
| Own profile, links, books | Read/write | No | Read masked | Read masked | Read masked | Read/write | Scoped |
| Own order | Read | Read own | Read | Read | Read | Read | Scoped |
| Release / refund | No | No | Request | No | No | Approve per rule | No |
| Dispute decision | No | No | No | Decide | Read | Decide | No |
| KYC approve / reject | No | No | No | Approve | Read | Approve | No |
| Change limits | No | No | No | Propose | Read | Approve | No |
| Freeze account | No | No | Propose | No | Freeze | Freeze/lift | No |
| View full KYC files | Own upload only | No | Assigned case | Assigned case | Read | Read | No |
| Export personal data | Own | Own order | No | No | Approve | Approve | No |
| Audit log | No | No | Read own actions | Read own | Read | Read/export | No |
| Roles and users | No | No | No | No | No | Manage | No |
| Ledger adjustments | No | No | No | No | No | Four-eyes | No |

Rules:

1. Least privilege: a role gets the smallest set that does its job.
2. Four-eyes on ledger adjustments, role changes, large refunds and personal-data exports `[PROPOSED]`.
3. A reviewer cannot decide an appeal of their own decision (`BR-DSP-04`).
4. A seller sees only their own data; an ops view is masked unless the case requires the full field.
5. Every read of KYC data and every money or identity action is audited (`BR-SEC-05`).

## 5. Data classification

| Class | Examples | Storage | Logs | Retention |
|---|---|---|---|---|
| **Public** | Product marketing copy, published fees | Any | Allowed | Indefinite |
| **Internal** | Feature flags, queue names, runbooks | DB, repos | Allowed | Ops policy |
| **Personal** | Name, phone, email, address, chat | DB encrypted at rest | Redacted or hashed | Per schedule |
| **Sensitive personal** | ID number, ID images, selfie, RIB, health-adjacent notes | Field-level encryption, private bucket | Never | Legal period `[CONFIRM]` |
| **Financial** | Ledger postings, balances, payouts, refunds | DB, no delete | IDs and amounts only | Legal period `[CONFIRM]` |
| **Secret** | API keys, signing keys, OTP seeds | Secrets manager / KMS | Never | Rotated |

The seller's app shows a data-location statement on SC-49 `[CONFIRM]`. The buyer's checkout names the partner as the holder of the payment.

## 6. Encryption and key management

| Layer | Control |
|---|---|
| In transit | TLS 1.2+ everywhere; HSTS on web; internal services on private network with TLS where supported |
| At rest | Database and object storage encrypted by the provider; backups encrypted |
| Field-level | ID number and RIB encrypted with an application key before storage (`BR-SEC-03`); deterministic hash for duplicate detection where needed, never the raw value |
| Passwords | None for sellers (OTP); staff via SSO; no shared passwords |
| Tokens | Random, hashed at rest, scoped, short-lived |
| OTP | Hashed with a server-side pepper, single use |
| Key hierarchy | KMS root key → per-environment data keys → field keys; rotation yearly or on incident `[PROPOSED]` |
| Secrets | Secrets manager per environment; no secrets in the repo, build logs or client bundles; scanned in CI |
| Card data | Never stored, read or proxied by Wassla; the partner's widget or hosted page only (`BR-CRD-05`) |

Key custody: two named holders per environment; break-glass procedure documented; access to KMS audited.

## 7. Privacy and data protection

### 7.1 Principles

1. **Minimisation.** Collect what the order, the law or fraud prevention needs; nothing "for later".
2. **Purpose.** Each field has a stated purpose in the data map; a new use needs a review.
3. **Consent.** Marketing and optional sharing need explicit, revocable consent (`BR-CON-01`). Contract and legal obligations do not rely on consent.
4. **Transparency.** Plain-language notice in the three languages; the buyer sees a short notice at checkout.
5. **Retention.** Delete or anonymise when the purpose ends, except where the law requires keeping financial records.
6. **No sale of personal data.** Ever (`BR-CON-02`).
7. **Residency.** EU region by default for sandbox and pilot `[CONFIRM]` (ADR-015).
8. **Synthetic data in the demo.** No real personal data in the sandbox (`BR-DEM-03`, `BR-SEC-10`).

### 7.2 Data subject rights

| Right | How | Constraint |
|---|---|---|
| Access / export | Self-service export for the seller; Ops-assisted for the buyer | Exclude other people's data; verify identity |
| Correction | Profile and RIB flows; KYC re-upload | Changes logged |
| Erasure | Delete account; erase or anonymise non-financial data | Financial records kept for the legal period, explained to the user |
| Restriction | Freeze or limit processing while a case is open | Security and legal holds |
| Objection / opt-out | Notification preferences; marketing consent | Mandatory service messages continue |
| Portability | CSV/PDF export of the seller's own data | Not paywalled (`BR-BKS-16`) |

Response target: 30 days `[CONFIRM]`, extendable where the law allows. Every request is logged and assigned.

### 7.3 Retention schedule `[PROPOSED]`

| Data | Active | After closure | Basis |
|---|---|---|---|
| Account profile | Life of account | 30 days, then anonymise | Contract |
| KYC files | Life of account | 5 years `[CONFIRM]` | Legal / AML |
| Ledger and orders | Life of account | 10 years `[CONFIRM]` | Financial records |
| Chat | 24 months | Delete | Product and disputes |
| Notifications | 12 months | Delete | Service |
| AI transcripts | 90 days unless saved | Delete | Product |
| Voice audio | 24 hours | Delete | Product |
| Security and audit logs | 12 months | 24 months for incidents `[CONFIRM]` | Security |
| Marketing consent | Life of account plus 3 years | Delete | Proof of consent |

## 8. Third-party data flows

| Provider | Data sent | Purpose | Residency | Contract |
|---|---|---|---|---|
| Partner bank | Identity, order, amount, RIB, payout | Payments, escrow, cards | `[CONFIRM]` | Required |
| Email | Buyer email, order data | Receipts and links | `[CONFIRM]` | DPA |
| Push | Device token, minimal title | Alerts | `[CONFIRM]` | DPA |
| SMS / WhatsApp | Phone, minimal template data | Critical alerts and OTP | `[CONFIRM]` | DPA |
| AI / STT | Text or audio, minimised | Assistant and voice | EU if available `[CONFIRM]` | No training by default |
| Error and observability | Redacted errors, traces | Reliability | `[CONFIRM]` | DPA |
| Carrier | Name, address, phone | Delivery | `[CONFIRM]` | Required |

Rules: no provider gets card data; no provider gets more than its function needs; a provider that will not sign the required terms is not used for real data; prompt and transcript retention at the AI provider is set to the minimum the contract allows.

## 9. Application security

| Area | Control |
|---|---|
| Input validation | Schema validation at the API boundary; reject unknown fields; no client-trusted amounts or states |
| Output encoding | Escape by context; the web app has a strict Content Security Policy |
| SQL | Parameterised queries only; no string-built SQL |
| AuthZ | Checked on the server for every object, not only in the UI |
| Rate limits | Per IP and per principal on OTP, login, checkout, chat, AI, export |
| CSRF | Same-site cookies for the web sessions or a double-submit token; APIs use bearer tokens |
| CORS | Allow-list of the app and checkout origins; no wildcard with credentials |
| SSRF | No user-supplied URL fetched by the server; provider URLs allow-listed |
| File upload | Type and size limits, malware scan, metadata strip, private bucket, signed read |
| Serialisation | No unsafe deserialisation; signed webhooks parsed after signature check |
| Dependencies | Lockfile, Dependabot, licence check, no post-install scripts from unknown packages |
| Secrets | Scanner in CI and pre-commit; rotation on any suspected leak |
| Prompt injection | Tools fixed, content untrusted, no money tools, red-team set (file 09) |

## 10. Mobile and web client security

- Tokens in the OS secure storage, never in plain preferences or logs.
- App lock with biometrics or device credential, enforced for sensitive actions.
- Screenshots blocked where the OS allows on the card-detail sheet; no card data in the app.
- Clipboard is not used for the security code; a copy action is disabled.
- Certificate pinning is an open question: it raises the security bar but can break on rotation, so it is `[CONFIRM]` for the pilot.
- Deep links are validated; a buyer token in a URL is never logged in full.
- The web checkout uses no third-party advertising scripts, a strict CSP, HSTS, and a short-lived session.
- Offline drafts are stored encrypted on the device and synced idempotently (ADR-013).

## 11. Logging, monitoring and redaction

| Log | Contains | Does not contain |
|---|---|---|
| Application | Request ID, route, status, latency, actor ID | OTP, card data, full RIB, ID number, bodies by default |
| Audit | Actor, action, object, outcome, reason, model version | Secrets and full KYC content |
| Security | Sign-in, device, role change, freeze, export | Passwords and tokens |
| Partner | Event ID, type, amount, status, signature result | Card data |
| Access to KYC | Who opened which file and when | The file content |

Rules: a central redaction allow-list, not a blocklist; structured logs; personal data hashed where correlation is needed; access to logs is role-limited; retention in section 7.3.

## 12. Partner and provider webhook security

1. Verify the signature before parsing the body.
2. Reject timestamps older than 5 minutes; store the event ID for deduplication.
3. Use a raw-body inbox, then process from the outbox, so a parsing change cannot lose an event.
4. Never trust a field that the partner did not sign.
5. An unknown event type is stored and alerted, not dropped.
6. Rotate the shared secret with an overlap window; keep the previous secret only for the overlap.
7. Restrict by IP allow-list where the partner supports it.
8. A failed verification is logged without the body and raises a security alert if repeated.

## 13. Fraud and abuse controls

- OTP rate limits and device binding.
- Card-testing detection: many declines or 3-D Secure refusals in a short window (`BR-CRD-17`).
- Buyer checkout rate limits and neutral blocks (`NT-D14`).
- Duplicate account and document detection by hash, reviewed by a human.
- Withdrawal cooling after a RIB change `[CONFIRM]`.
- Chargeback and refund abuse flags on the seller profile.
- Chat payment-solicitation detection.
- Prompt-injection and abuse logging for AI.
- Ops alerts for anomalies (`NT-A11`).

## 14. Incident response

| Phase | Action |
|---|---|
| Detect | Alert, user report, partner call, audit anomaly |
| Triage | Severity S1–S4, incident owner, affected assets |
| Contain | Revoke tokens, freeze account, disable a feature, rotate a secret |
| Eradicate | Fix the cause, patch, redeploy |
| Recover | Restore data if needed, replay the outbox, verify reconciliation |
| Notify | Partner, regulator and users where the law requires `[CONFIRM]`; never speculate publicly |
| Review | Postmortem within 5 working days for S1/S2; actions with owners and dates |

Breach notification: the legal deadline and the authority are `[CONFIRM]`. The team prepares a draft notice and a user message in advance so it is not written under pressure.

## 15. Security testing and assurance

| Test | When | Gate |
|---|---|---|
| Threat model review | At design and before pilot | Required |
| SAST and secret scan | Every pull request | Blocks merge |
| Dependency and licence scan | Every build | Blocks release on critical |
| DAST on checkout and API | Weekly and before pilot | Fix criticals |
| Authorisation tests | Every role change | Required |
| Prompt-injection and AI safety | Every prompt or tool change | Blocks release |
| Penetration test | Before pilot `[PROPOSED]` | Fix criticals and highs |
| Restore and incident drill | Quarterly; before pilot | Required |
| Access review | Quarterly | Required |

A known critical vulnerability blocks the pilot, not just the release.

## 16. Compliance mapping

| Topic | Source | Status |
|---|---|---|
| Personal data protection | Tunisia organic law 2004-63 and GDPR where it applies | `[CONFIRM]` |
| Payment intermediation / e-money / escrow | Partner and regulator | `[CONFIRM]` |
| Distance selling and consumer rights | Buyer countries | `[CONFIRM]` |
| AML / KYC | Partner and regulator | `[CONFIRM]` |
| Card data | PCI DSS; scope kept to SAQ A through the partner hosted page | `[CONFIRM]` |
| Data residency | ADR-015, EU region default | `[CONFIRM]` |
| Records retention | Accounting and tax law | `[CONFIRM]` |

No row is marked compliant by engineering alone; each closes with a written answer in the [decision closure register](../08-engineering-spec/11-decision-closure-register.md).

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-SEC-21 | Seller access tokens last 15 minutes; refresh 30 days; revocation is immediate | 15 min / 30 days | Limits token theft |
| BR-SEC-22 | Staff sessions are SSO + MFA, 8 hours with a 30-minute idle lock | 8 h / 30 min | Ops privilege protection |
| BR-SEC-23 | Four-eyes on ledger adjustments, role changes, large refunds and personal-data exports | Rule | Insider and mistake control |
| BR-SEC-24 | KYC files are read only through signed links valid 10 minutes; every read is audited | 10 minutes | Matches the ops screen |
| BR-SEC-25 | The checkout runs no third-party advertising or tracking scripts | Rule | Data minimisation |
| BR-SEC-26 | Webhooks are verified before parsing and deduplicated by event ID | Rule | Spoofing and replay |
| BR-PRV-02 | Retention follows the schedule in section 7.3; financial records outlive erasure with an explanation | Table | Lawful and honest |
| BR-PRV-03 | Export and erasure requests are answered within 30 days | 30 days | Testable commitment `[CONFIRM]` |
| BR-PRV-04 | AI providers are configured not to train on Wassla data | Rule | Privacy |
| BR-PRV-05 | No personal data is sold, ever | Rule | Matches `BR-CON-02` |
| BR-PRV-06 | Card data never enters a Wassla domain, log or trace | Rule | PCI scope |
| BR-PRV-07 | Secrets are stored in a manager per environment, never in the repo, build logs or client bundle | Rule | Baseline |
| BR-PRV-08 | An incident gets a named owner, a timeline and a postmortem within 5 working days for S1/S2 | Rule | Accountability |

## Open questions

1. Which legal basis applies to each processing purpose: contract, legal obligation, or consent? This changes the notice and the opt-out design.
2. Where must data reside for the pilot: Tunisia, the EU, or both? ADR-015 defaults to the EU but the partner and regulator may require otherwise.
3. Is a penetration test required before the pilot, and who pays for it?
4. Is certificate pinning worth the operational risk for the pilot, or only after launch?
5. What is the breach notification deadline and authority in Tunisia, and who signs the notice?
6. Does the partner require mTLS, IP allow-listing, or only HMAC on webhooks?
7. Are AI and STT providers allowed to process seller text and voice outside the EU, and with what retention?
8. Who are the two key custodians per environment, and what is the break-glass procedure?
9. Is a formal DPIA needed before the pilot given the KYC and financial data?
