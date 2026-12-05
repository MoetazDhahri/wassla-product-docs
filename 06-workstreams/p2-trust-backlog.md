# P2 Trust: backlog

Purpose: the ordered, testable ticket list for the Trust workstream (authentication, KYC, limits, risk, disputes, ops console, audit, security baseline, API contract, public API, CI/CD, observability).

Owner: P2
Related: [Dependency map](00-dependency-map.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [P1 backlog](p1-money-backlog.md) · [P3 backlog](p3-experience-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md)

## How to read this backlog

- **Ticket fields:** ID, title, feature IDs, description, acceptance criteria, dependencies (ticket IDs), size, reviewer, documents to read.
- **Sizes (ticket level, slices of a feature):** S ≈ 0.5 day, M ≈ 1 day, L ≈ 2.5 days of one person. A ticket larger than L must be split.
- **Reviewer:** the paired person. P2 and P1 review each other (money and security). Where a ticket is a security control, P1 reviews it; where it touches money, P1 reviews for money rules.
- **Doc codes** are defined in the [doc key](00-dependency-map.md#doc-key) of the dependency map.
- **Ops console screens** (`OP-xx`) are built by P2 as UI owner for M-22, S-03, S-11 (panel), S-12 (panel) and S-16 (queue). The seller and buyer sides of disputes are built by P3.
- **Definition of Done** for every ticket is in `03-team-and-work-split.md` section 5. Criteria below are ticket-specific.
- **Milestone windows** (assuming 20 working days): M0 days 1–2, M1 days 3–7, M2 days 8–12, M3 days 13–16, M4 days 17–18, M5 days 19–20.

## Feature coverage check

| Feature | Tickets |
|---|---|
| M-01 | P2-009, P2-010 |
| M-02 | P2-012 |
| M-03 | P2-013, P2-014, P2-019, P2-020, P2-021 |
| M-04 | P2-015, P2-022 |
| M-21 | P2-005, P2-008, P2-011, P2-026, P2-027, P2-029, P2-032, P2-045 |
| M-22 (backend and UI) | P2-016, P2-017, P2-019, P2-024, P2-025, P2-031 |
| M-25 | P2-023, P2-024 |
| M-28 | P2-001, P2-002, P2-005, P2-006, P2-007, P2-018, P2-028, P2-050 |
| M-30 | P2-003, P2-004, P2-030 |
| S-03 (backend and UI) | P2-015, P2-033, P2-034 |
| S-04 (backend) | P2-035 to P2-038 |
| S-05 | P2-040 |
| S-14 (backend) | P2-041 |
| S-11, S-12 (ops UI) | P2-042 |
| S-16 (ops UI) | P2-039 |
| S-08 (ops and security support) | P2-043, P2-044 |
| C-02 | P2-046 |
| C-05 | P2-047 |
| Cross-cutting | P2-031, P2-032, P2-048 to P2-056 |

---

## M0 Foundations (days 1–2)

### P2-001 · Monorepo scaffolding and shared configuration
Features: M-28 · Size M · Reviewer P1 · Deps: none · Read: AR01, ADR-017
Create the pnpm and Turborepo monorepo with `apps/` and `packages/` as in the guide, shared lint, format and TypeScript configuration in `packages/config`.
Acceptance criteria:
- A fresh clone installs and builds all packages with two commands documented in the README.
- Each app and package from the fixed technical choices exists as an empty buildable stub.
- Import boundaries are enforced: `apps/mobile` cannot import from `apps/api`.
- Turborepo caching works on a second build.

### P2-002 · CI pipeline
Features: M-28 · Size M · Reviewer P1 · Deps: P2-001 · Read: AR09, AR10
Set up continuous integration: lint, typecheck, unit tests, build, and a required review before merge.
Acceptance criteria:
- A pull request with a failing test or type error cannot be merged.
- The pipeline finishes in under 10 minutes on an empty change.
- Required status checks and the paired reviewer rule are configured on the main branch.
- The pipeline publishes the generated API client artifact when the OpenAPI file changes.

### P2-003 · OpenAPI v0 skeleton and conventions
Features: M-30 · Size M · Reviewer P1 · Deps: P2-001 · Read: AR05, TW §3, ADR-017
Write the OpenAPI 3.1 file with conventions every workstream follows: error shape, pagination, idempotency header, version prefix, money as integer minor units, and tags per module.
Acceptance criteria:
- The file validates in CI with a linter and has no unresolved references.
- Conventions are documented in the file header and apply to all endpoints.
- P1, P3 and P4 each add their first entries by end of day 2.
- No endpoint is implemented that is missing from the file (contracts first).

### P2-004 · Mock server and generated API client
Features: M-30 · Size M · Reviewer P1 · Deps: P2-003 · Read: AR05, AR03
Publish the mock server and the generated TypeScript client in `packages/api-client` by the end of day 2.
Acceptance criteria:
- P3 can run the mobile app and checkout page against the mock with one command.
- The client regenerates automatically when the OpenAPI file changes.
- The mock returns examples for every documented response, including error responses.
- The day-2 milestone is confirmed by P3 and P4 in the stand-up.

### P2-005 · Environments and secret handling
Features: M-28, M-21 · Size S · Reviewer P1 · Deps: P2-001 · Read: AR09, AR08
Define the `local`, `sandbox` and `staging` environments and how secrets are stored and injected. Production is not enabled.
Acceptance criteria:
- No secret appears in the repository; a secret scan runs in CI.
- Each environment has its own keys and database.
- A start-up check refuses to run in production mode while production is disabled.
- A list of provider accounts and who owns each is recorded.

### P2-006 · Logging, tracing and error tracking baseline
Features: M-28 · Size S · Reviewer P1 · Deps: P2-001 · Read: AR09 (`BR-SEC-06`)
Add structured logging without personal data, OpenTelemetry traces and an error tracker to `apps/api`.
Acceptance criteria:
- A request produces a trace with a correlation ID shown in logs and error reports.
- A log redaction test shows phone numbers, names and document numbers never appear in logs (`BR-SEC-06`).
- Errors from the API reach the error tracker with the correlation ID.
- The same setup is available to the other apps.

### P2-007 · Database, Redis and queue infrastructure with migrations
Features: M-28 · Size M · Reviewer P1 · Deps: P2-001 · Read: AR02, AR04, AR09
Provision PostgreSQL 16, Redis and BullMQ locally and in the sandbox, with a migration tool and a seed hook that P1 and P4 use.
Acceptance criteria:
- Migrations run forward in CI against a fresh database.
- A BullMQ delayed job fires on the accelerated clock hooks from P1-004.
- Each module has its own schema area and its own migration folder.
- The database role used by the application cannot alter or drop tables.

---

## M1 Thin slice (days 3–7)

### P2-008 · Audit log module
Features: M-21 · Size M · Reviewer P1 · Deps: P2-007 · Read: AR08 (`BR-SEC-05`, `BR-AI-11`)
Provide one audit log service every module uses: actor, action, subject, timestamp, outcome, and a summary without personal data.
Acceptance criteria:
- Audit entries are append-only at the database level.
- Every Ops read of a seller's data and every sandbox control use writes an entry (`BR-SEC-05`).
- The entry schema has a place for agent actions (actor type "agent", tool, model version) as `BR-AI-11` requires.
- A query by subject and period returns entries in under 1 second for 100,000 rows.

### P2-009 · Phone OTP sign-up and login
Features: M-01, M-21 · Size M · Reviewer P1 · Deps: P2-007, P2-005, P4-010 · Read: AR08 (`BR-SEC-01`)
Request and verify a one-time code by SMS (sandbox rail), creating the user on first verification.
Acceptance criteria:
- The code has 6 digits, is valid for 5 minutes and allows at most 5 attempts (`BR-SEC-01`).
- Requests are rate limited per phone number and per device per hour.
- The 6th attempt and an expired code are refused with distinct, non-leaking messages.
- A new user starts at KYC level L0.

### P2-010 · Sessions, tokens and logout
Features: M-01 · Size M · Reviewer P1 · Deps: P2-009 · Read: AR08, AR03
Issue short-lived access tokens with refresh, store the session server-side, support logout on one or all devices.
Acceptance criteria:
- An expired access token is refreshed silently; a revoked refresh token forces login.
- Logout on all devices revokes every session within 1 minute.
- Tokens are never written to logs.
- The mobile app stores tokens in secure storage only (checked with P3).

### P2-011 · Access control and ownership checks
Features: M-21 · Size M · Reviewer P1 · Deps: P2-010, P2-008 · Read: AR08 (`BR-SEC-05`)
Enforce that each user reads and changes only their own data, and define roles for Ops, Admin and sandbox operator.
Acceptance criteria:
- A test attempts every endpoint with another user's ID and receives "not found" or "forbidden".
- Ops roles are limited by function (support, reviewer, admin).
- Role changes are audited.
- A guard test fails the build if a new endpoint lacks an access rule.

### P2-012 · Seller profile API
Features: M-02 · Size S · Reviewer P1 · Deps: P2-011 · Read: AR05, DS04
Read and update the seller's name, activity type, governorate, language, currency preference, and notification preferences.
Acceptance criteria:
- Changing name after KYC approval requires re-verification.
- Language values are limited to `ar-TN`, `fr`, `en`.
- Currency preference accepts EUR or TND (`BR-FX-02`), default EUR.
- Every change is audited.

### P2-013 · KYC model with levels L0 and L1
Features: M-03 · Size M · Reviewer P1 · Deps: P2-011 · Read: BL07, BL00 §D
Model the KYC case: documents, selfie, RIB, status, reviewer, level history. Support L0 and L1 first.
Acceptance criteria:
- A user becomes L1 only when ID, selfie and RIB are all approved.
- Level changes write a history entry with the reviewer and time.
- A rejected document keeps the case open with a reason the seller can read.
- Level values and limits come from configuration that mirrors the catalog.

### P2-014 · Private document storage with signed links
Features: M-03 · Size M · Reviewer P1 · Deps: P2-013, P2-005 · Read: AR08 (`BR-SEC-03`, `BR-SEC-04`)
Store KYC and evidence files in private object storage; serve them only through signed links.
Acceptance criteria:
- A signed link stops working after 10 minutes (`BR-SEC-04`).
- Files are not reachable by a public URL.
- An upload accepts only the allowed types and sizes, and is virus-scanned or quarantined until scanned.
- Access to a document by Ops writes an audit entry.

### P2-015 · checkLimits version 0 and assessRisk stub
Features: M-04, S-03 · Size S · Reviewer P1 · Deps: P2-013 · Read: BL07, TW §3
Provide the two functions P1 calls, with the final signatures and a first implementation: limits for L0 and L1; risk verdict always "allow".
Acceptance criteria:
- `checkLimits` returns allowed or refused with a reason code and the remaining amount.
- L0 is refused for any payment; L1 is limited to €300 per order and €1,000 per month.
- `assessRisk` returns a verdict object with decision and reasons, so P1 integrates once.
- Both are in the OpenAPI internal section and the shared domain types.

### P2-016 · Ops console shell and login
Features: M-22 · Size M · Reviewer P1 · Deps: P2-011, P2-004 · Read: DS08, AR01
Create `apps/ops-console` with login, role-based navigation, the simulation banner and the layout for `OP-xx` screens.
Acceptance criteria:
- An Ops user logs in with phone OTP plus a second factor defined by P2 and sees only the sections their role allows.
- The simulation banner shows on every page (`BR-DEM-01`).
- Ops sessions expire after a documented idle time.
- The page has no seller data until a case is opened.

### P2-017 · Ops order queue and order detail
Features: M-22 · Size M · Reviewer P1 · Deps: P2-016, P1-017 · Read: DS08, BL02
Show orders by state with filters, and an order detail with the event timeline and ledger postings.
Acceptance criteria:
- Orders can be filtered by state, seller, amount range and date.
- The timeline shows every event with actor and time, in order.
- A viewed order writes an audit entry.
- The page loads 1,000 orders in under 2 seconds.

### P2-018 · Sandbox deployment with simulation banner and CD
Features: M-28 · Size M · Reviewer P1 · Deps: P2-002, P2-005 · Read: AR09, ADR-020
Deploy the API, checkout page and ops console to the sandbox environment on every merge to main, with health checks.
Acceptance criteria:
- A merge to main is deployed within 15 minutes with zero manual steps.
- A failed health check rolls back automatically.
- The environment returns the simulation flag (P1-019).
- The deployment URL and the demo phone build instructions are in the README.

---

## M2 Complete Musts (days 8–12)

### P2-019 · KYC review queue in the ops console
Features: M-03, M-22 · Size L · Reviewer P1 · Deps: P2-013, P2-014, P2-016 · Read: BL07, DS08 (`BR-KYC-01`)
Build the Ops screens to review documents side by side, approve or reject with a reason, and track the 24-hour target.
Acceptance criteria:
- A case submitted shows an age timer; cases older than 24 hours are highlighted (`BR-KYC-01`).
- Approve and reject both require a reason code, and both are audited.
- Document images are shown through signed links only (P2-014).
- An approved L1 case raises the seller's level and notifies the seller.

### P2-020 · L2 and L3 rules and automatic upgrade
Features: M-03 · Size M · Reviewer P1 · Deps: P2-019, P1-016 · Read: BL07 (`BR-KYC-03`)
Add proof of activity and company documents. Upgrade L1 to L2 automatically when proof is seen by Ops and there are 3 released orders with no dispute.
Acceptance criteria:
- The upgrade fires only when all conditions hold; a test covers each missing condition.
- L3 requires L2 plus a registered company or tax ID, approved by Ops.
- A level can be reduced by Ops with a reason; the change is audited.
- Level-dependent features (wallet top-up, cards) read the level from this service.

### P2-021 · RIB ownership check
Features: M-03 · Size S · Reviewer P1 · Deps: P2-019 · Read: BL07 (`BR-KYC-02`)
Check that the RIB holder name matches the verified identity before a payout is allowed.
Acceptance criteria:
- A RIB whose name does not match is refused for payout (`BR-KYC-02`).
- Name matching tolerates documented variations (case, diacritics, word order) and flags the rest for Ops.
- RIB number is encrypted at field level (`BR-SEC-03`).
- Changing the RIB resets payout eligibility until reviewed.

### P2-022 · Limits enforced on every flow
Features: M-04 · Size M · Reviewer P1 · Deps: P2-015, P2-020 · Read: BL07 (`BR-KYC-04`)
Complete `checkLimits` for all levels and all entry points: link creation, checkout start, release into the wallet.
Acceptance criteria:
- A link above the per-order limit cannot be created (`BR-KYC-04`).
- A payment that would exceed the monthly total is blocked at checkout and the seller gets a clear message.
- Values for L0 to L3 match section D of the catalog in a table-driven test (AT13).
- Month boundaries use the seller's local time zone (Africa/Tunis).

### P2-023 · Minimal dispute backend
Features: M-25 · Size M · Reviewer P1 · Deps: P2-011, P1-009 · Read: BL06 (`BR-DSP-01`)
Let a buyer open a dispute with a reason; freeze the release by informing the order service; record the dispute.
Acceptance criteria:
- A buyer can open a dispute while the order is `SHIPPED` or `DELIVERED_PENDING`, and not after release.
- Opening a dispute asks P1 to move the order to `DISPUTED` in one atomic call (P1-025).
- The dispute record stores reason, text, time and the buyer's contact.
- Ops sees the new dispute in the queue within 1 minute.

### P2-024 · Ops dispute queue (minimal)
Features: M-22, M-25 · Size M · Reviewer P1 · Deps: P2-023, P2-016 · Read: BL06, DS08
Show disputes in the Ops console with the order, timeline and a manual decision: refund, partial refund or release.
Acceptance criteria:
- The queue is sorted by age and shows the decision deadline.
- A decision calls P1's refund or release flow and writes an audit entry.
- A decision needs a reason code.
- Only users with the reviewer role can decide.

### P2-025 · Ops seller management and sandbox operator panel
Features: M-22 · Size M · Reviewer P1 · Deps: P2-016, P1-036 · Read: DS08, DM1
Let Ops view a seller, add notes, suspend or restore, and give the demo operator a panel for the sandbox controls (advance clock, force partner outcome, reset to seed).
Acceptance criteria:
- A suspended seller cannot create links; open orders continue normally.
- Notes and suspension are audited with the reason.
- The sandbox panel is visible only when the simulation flag is true and the role is sandbox operator.
- The panel shows the current clock mode and simulated date.

### P2-026 · Encryption at rest and field-level encryption
Features: M-21 · Size M · Reviewer P1 · Deps: P2-014 · Read: AR08 (`BR-SEC-03`)
Turn on encryption at rest, enforce TLS 1.2 or higher, and add field-level encryption for ID number and RIB.
Acceptance criteria:
- A database dump shows ID numbers and RIBs as ciphertext.
- Connections below TLS 1.2 are refused.
- Keys are stored separately from data and can be rotated without downtime.
- A decryption by Ops writes an audit entry.

### P2-027 · OTP policy hardening and rate limits
Features: M-21 · Size S · Reviewer P1 · Deps: P2-009 · Read: AR08 (`BR-SEC-01`)
Harden OTP use: per-number and per-device limits, lockouts, and detection of SMS pumping.
Acceptance criteria:
- More than the hourly request limit returns a rate-limit message and no SMS is sent.
- Five wrong codes lock the number for a documented period.
- The limits are configuration values listed in the OpenAPI notes.
- A burst of requests from one device is alerted.

### P2-028 · Monitoring alerts
Features: M-28 · Size M · Reviewer P1 · Deps: P2-006, P1-008 · Read: AR09
Add alerts for reconciliation mismatch, stuck orders, queue lag and failed webhooks, routed to the on-call person.
Acceptance criteria:
- A synthetic stuck order triggers an alert within 5 minutes.
- A queue lag above the documented threshold alerts once and clears when resolved.
- An alert includes the correlation ID and the runbook link.
- The on-call rota is a documented list of the four team members.

### P2-029 · Backups and restore test
Features: M-21 · Size S · Reviewer P1 · Deps: P2-007 · Read: AR09 (`BR-SEC-07`)
Configure daily backups kept 30 days and rehearse a restore.
Acceptance criteria:
- Daily backups exist for the last 30 days (`BR-SEC-07`).
- A restore into a clean database succeeds and the app runs on it.
- The restore time is recorded.
- Backup storage is private and encrypted.

### P2-030 · Contract tests in CI
Features: M-30 · Size M · Reviewer P1 · Deps: P2-003, P2-002 · Read: AR05, AR10
Check that the running API matches the OpenAPI file and that clients never use an undocumented endpoint.
Acceptance criteria:
- A response that differs from the schema fails CI.
- A breaking change to the file (removed field, changed type) fails CI unless flagged as a versioned change.
- The mock server and the real server pass the same suite.
- The suite runs on every pull request.

### P2-031 · Ops console language and accessibility basics
Features: M-22 (cross-cutting translations, accessibility) · Size S · Reviewer P1 · Deps: P2-016 · Read: DS06, DS08
Decide and implement the ops console languages and check keyboard use, contrast and focus states.
Acceptance criteria:
- The console works in French and English with all strings in resource files.
- Every action is reachable by keyboard and focus is visible.
- Text contrast meets the target set in `DS06`.
- Dates are shown in the Ops user's time zone with the UTC value on hover.

### P2-032 · Security baseline checklist for Musts
Features: M-21 (cross-cutting security review) · Size M · Reviewer P1 · Deps: P2-026, P2-027, P2-028 · Read: AR08, RC1
Walk the Must features against the security baseline and fix or record each gap.
Acceptance criteria:
- A checklist covers authentication, authorization, input validation, secrets, logs, storage and backups.
- All high findings are fixed before M2 exit.
- Remaining findings are logged in the risk register with an owner and a date.
- The checklist is attached to the M2 exit review.

---

## M3 Should wave (days 13–16)

### P2-033 · Risk rules engine
Features: S-03 · Size L · Reviewer P1 · Deps: P2-015, P1-031 · Read: BL07
Implement the rules behind `assessRisk`: velocity, amount against history, new device, mismatched countries, repeated declines, and seller or buyer on a watch list.
Acceptance criteria:
- Each rule has an ID, a threshold in configuration, and a reason code that appears in the verdict.
- A scenario of 5 payments in 10 minutes from one card on one seller returns "hold for review".
- Verdicts are explainable: the Ops screen lists the rules that fired.
- A rule change is audited and takes effect without a deploy.

### P2-034 · Risk screens in the ops console
Features: S-03 · Size M · Reviewer P1 · Deps: P2-033, P2-016 · Read: DS08
Add the alerts queue, case view and decisions (clear, hold, block) for risk cases.
Acceptance criteria:
- A flagged order appears in the queue with the reasons.
- Ops can clear or block with a reason; both are audited.
- A cleared case lets the order proceed through P1's flow.
- Average time-to-open a case is shown to Ops.

### P2-035 · Dispute evidence and seller response
Features: S-04 · Size L · Reviewer P1 · Deps: P2-023, P2-014 · Read: BL06 (`BR-DSP-02`)
Add evidence upload for both sides, the seller's 72-hour response window, reminders and the dispute timeline.
Acceptance criteria:
- The seller is notified when a dispute opens and has 72 hours to respond (`BR-DSP-02`).
- On the accelerated clock the 72 hours elapse in 72 simulated hours (3 simulated days).
- Both sides can add photos and notes until the decision.
- A seller who does not respond is marked "no response" and Ops sees it.

### P2-036 · Decision table and Ops decisions
Features: S-04, M-22 · Size M · Reviewer P1 · Deps: P2-035, P2-024 · Read: BL06 (`BR-DSP-03`)
Apply the decision table to propose the default outcome for each reason, and let Ops decide within 5 working days.
Acceptance criteria:
- Each reason in the decision table gives its default outcome and the evidence it requires.
- A decision beyond the 5 working days is shown as overdue and alerts the lead (`BR-DSP-03`).
- The decision is stored with reason, evidence references and reviewer.
- The decision starts P1's refund, partial refund or release flow.

### P2-037 · Appeal by a different reviewer
Features: S-04 · Size M · Reviewer P1 · Deps: P2-036 · Read: BL06 (`BR-DSP-04`)
Allow one appeal per side within 48 hours, assigned to a reviewer other than the first decider.
Acceptance criteria:
- An appeal after 48 hours is refused (`BR-DSP-04`).
- A second appeal by the same side is refused.
- The system never assigns the appeal to the reviewer who made the first decision (AT22).
- The appeal outcome is final in the app and the terms mention legal rights (`BR-DSP-07`).

### P2-038 · Penalties, seller review and buyer block
Features: S-04 · Size M · Reviewer P1 · Deps: P2-036 · Read: BL06 (`BR-DSP-05`, `BR-DSP-06`)
Track lost disputes and dispute rate, and apply seller review and buyer blocking as defined.
Acceptance criteria:
- After 3 lost disputes, or a dispute rate above 10% over more than 10 orders, the seller enters review (`BR-DSP-05`).
- A buyer with 3 "not received" disputes contradicted by delivery evidence is blocked (`BR-DSP-06`).
- Review and blocks are visible to Ops and explained to the user in plain words.
- Seller reputation changes follow `BR-REP-02`.

### P2-039 · Chargeback queue in the ops console
Features: S-16 · Size M · Reviewer P1 · Deps: P2-016, P1-046, P1-047 · Read: BL06, DS08
Show chargebacks, receivables and the evidence pack (buyer confirmation log) in the Ops console.
Acceptance criteria:
- A chargeback shows order, amount, status and the attached confirmation log.
- Receivable balance per seller is visible and withdrawals blocked state is shown (`BR-CHB-03`).
- Ops can export the evidence pack for the partner.
- Access is audited.

### P2-040 · Webhooks and public API with keys
Features: S-05 · Size M · Reviewer P1 · Deps: P2-011, P1-020 · Read: AR05, AR08 (`BR-SEC-09`)
Offer signed webhooks for order events and API keys scoped per seller.
Acceptance criteria:
- Webhooks are signed with HMAC-SHA256 with a timestamp; receivers reject messages older than 5 minutes (`BR-SEC-09`).
- Failed deliveries are retried with backoff and shown to the seller.
- An API key can be created, scoped, rotated and revoked; the secret is shown once.
- Public API calls are idempotent and rate limited.

### P2-041 · Biometric login and device binding (backend)
Features: S-14 · Size M · Reviewer P1 · Deps: P2-010, P2-009 · Read: AR08, AR03
Bind a device to the user and allow biometric re-login using a device key, with revocation.
Acceptance criteria:
- A new device needs OTP; later logins on that device can use biometrics (AT27).
- A revoked or reset device falls back to OTP.
- The device key never leaves the device's secure storage.
- Device list and revoke are available to the user and to Ops.

### P2-042 · AI helper panels in the ops console
Features: S-11, S-12 · Size M · Reviewer P1 · Deps: P2-024, P2-019, P4-043, P4-044 · Read: BL09, DS08 (`BR-AI-04`)
Show the Dispute helper's evidence summary and recommendation, and the KYC pre-check findings, beside the case. They only recommend.
Acceptance criteria:
- A recommendation is labelled as AI-generated and never pre-fills the final decision (`BR-AI-04`).
- Ops can accept, edit or ignore it; the choice is audited.
- Text coming from buyers or documents is displayed as data and cannot trigger any action (`BR-AI-05`).
- If the model is unavailable the case still opens normally (`BR-AI-12`).

### P2-043 · Step-up OTP service
Features: S-08, C-01, C-06 (security support) · Size S · Reviewer P1 · Deps: P2-009, P2-041 · Read: AR08 (`BR-SEC-01`, `BR-CON-01`, `BR-CRD-05`)
Provide one service that asks for a fresh OTP, optionally with a biometric check, before sensitive actions: withdrawal, card reveal, consent, auto-payout.
Acceptance criteria:
- The caller states the purpose; the OTP is valid only for that purpose and amount.
- A step-up proof expires after 5 minutes and cannot be reused.
- The same rules as `BR-SEC-01` apply.
- Every step-up result is audited.

### P2-044 · Ops wallet and reconciliation view
Features: S-08 · Size S · Reviewer P1 · Deps: P2-016, P1-044 · Read: BL04, DS08 (`BR-WAL-10`)
Show reconciliation results, the withdrawal freeze state and an action to unfreeze after review.
Acceptance criteria:
- A mismatch shows amount, date and affected account.
- Unfreezing needs the admin role, a reason and a second approver.
- The view is read-only for support roles.
- Actions are audited.

### P2-045 · Ops audit log viewer
Features: M-21 · Size S · Reviewer P1 · Deps: P2-008, P2-016 · Read: AR08 (`BR-SEC-05`)
Let admins search the audit log by actor, subject, action and period.
Acceptance criteria:
- A search returns results in under 2 seconds for a month of data.
- Viewing the audit log is itself audited.
- No personal data is displayed beyond IDs unless the admin role opens a record.
- Results can be exported for the partner bank analyst.

---

## M4 Could and hardening (days 17–18)

### P2-046 · Business accounts with multiple users and roles
Features: C-02 · Size M · Reviewer P1 · Deps: P2-011 · Read: SC (C-02), BL07
Allow an owner to invite staff with roles (viewer, operator, owner) on one seller account.
Acceptance criteria:
- A viewer cannot create links or withdraw.
- Withdrawals and card actions always need the owner's step-up.
- Role changes are audited.
- Limits stay those of the account's KYC level.

### P2-047 · In-app help and ticketing backend and ops inbox
Features: C-05 · Size S · Reviewer P1 · Deps: P2-016 · Read: SC (C-05)
Collect help requests with context (order, screen) and show them in a simple Ops inbox.
Acceptance criteria:
- A request carries the user, language and the screen or order it came from.
- Ops can reply and close; the user is notified.
- No document or card data is accepted in the text field (the same filter as `BR-AI-02`).
- Tickets are visible only to their owner and to Ops.

### P2-048 · Security review
Features: cross-cutting (security review) · Size M · Reviewer P1 · Deps: P2-032, P1-058 · Read: AR08, RC1, RC2
Run the full review: authentication, authorization, secrets, dependencies, uploads, webhooks, AI tools and admin functions.
Acceptance criteria:
- No critical or high issue is open at M4 exit.
- Each fix has a regression test.
- Results are written into the risk register.
- A pen-test style walk-through of the demo path is done by a team member who did not build it.

### P2-049 · Privacy review and retention
Features: cross-cutting · Size S · Reviewer P1 · Deps: P2-048 · Read: AR08, RC1 (`BR-SEC-06`, `BR-SEC-10`, `BR-CON-03`)
Check the data collected, log contents, retention and deletion, and mark every legal question.
Acceptance criteria:
- Every personal data field has a purpose and a retention proposal marked `[CONFIRM]`.
- Logs and traces are sampled and found free of personal data.
- The demo data contains only synthetic values.
- Open legal questions are added to `RC1`.

### P2-050 · Timer and queue resilience tests
Features: M-28 · Size S · Reviewer P1 · Deps: P2-028, P1-024 · Read: AR09, AR10
Test the system when the queue, the database or a worker is restarted during timers and webhooks.
Acceptance criteria:
- Killing a worker mid-job causes no lost or double effect.
- A database failover causes no lost event.
- Results are documented and issues fixed.
- The test runs on the staging environment.

### P2-051 · Dependency and secrets scanning in CI
Features: cross-cutting (security) · Size S · Reviewer P1 · Deps: P2-002 · Read: AR09
Add dependency vulnerability scanning and secret scanning on every pull request.
Acceptance criteria:
- A known vulnerable dependency at high severity fails the build.
- A committed key pattern fails the build.
- Exceptions need a recorded reason and an expiry date.
- Results are visible to every team member.

---

## M5 Demo freeze (days 19–20)

### P2-052 · Environment freeze, access and secret rotation
Features: M-28 · Size S · Reviewer P1 · Deps: P2-048 · Read: AR09, DM1
Freeze the demo environment, tighten access to the team, and rotate secrets used during development.
Acceptance criteria:
- Only named team members have deploy rights during the freeze.
- Secrets used in testing are rotated and the new ones work.
- A final health check passes.
- The environment shows the simulation banner on every service.

### P2-053 · Ops demo roles and seeded cases
Features: cross-cutting (demo data) · Size S · Reviewer P1 · Deps: P2-025, P1-060 · Read: DM1
Prepare the Ops demo login for Inès, a seeded KYC case and a seeded dispute case that match the demo script.
Acceptance criteria:
- The demo login works offline of production services (sandbox only).
- Seeded cases appear exactly as the script expects.
- Resetting the seed restores them.
- No real personal data is used.

### P2-054 · Acceptance test dry runs (trust ATs)
Features: cross-cutting (tests) · Size M · Reviewer P1 · Deps: P2-053 · Read: DM2
Run AT3, AT5, AT10, AT11 (security side), AT13, AT22, AT25, AT27 and AT29 on the real phone and fix defects.
Acceptance criteria:
- Three consecutive green runs of each listed test.
- Every defect is fixed or recorded with an owner and decision.
- The audit log shows an entry for every Ops action in the run.
- Results are written in the AT run log.

### P2-055 · Failure drill and incident playbook
Features: cross-cutting · Size S · Reviewer P1 · Deps: P2-054 · Read: DM1, AR09
Rehearse the failures in the demo failure playbook with the team.
Acceptance criteria:
- At least these drills are run: partner sandbox down, network lost on the phone, queue stuck, and a bad deploy.
- Each drill has a recovery time recorded.
- The playbook in `DM1` is updated with what was learned.
- Who does what is clear for each case.

### P2-056 · Documentation upkeep
Features: cross-cutting (docs) · Size S · Reviewer P1 · Deps: P2-054 · Read: AR08, BL07, BL06, RC1
Update architecture, security and risk documents to match the build and log any proposed catalog additions.
Acceptance criteria:
- Documents match the implemented endpoints, roles and controls.
- Every deviation from the catalog is listed as a proposed addition.
- `RC1` has every legal question raised during the build.
- Open questions are answered or carried forward.

---

## Effort summary per milestone

Ticket size values: S 0.5, M 1, L 2.5 person-days. Capacity is the milestone window in days, for one person, under the 20-day assumption.

| Milestone | Tickets | S / M / L | Planned person-days | Window (days) | Gap |
|---|---|---|---|---|---|
| M0 Foundations | 7 | 2 / 5 / 0 | 6.0 | 2 | +4.0 |
| M1 Thin slice | 11 | 2 / 9 / 0 | 10.0 | 5 | +5.0 |
| M2 Complete Musts | 14 | 4 / 9 / 1 | 13.5 | 5 | +8.5 |
| M3 Should wave | 13 | 3 / 8 / 2 | 14.5 | 4 | +10.5 |
| M4 Could and hardening | 6 | 4 / 2 / 0 | 4.0 | 2 | +2.0 |
| M5 Demo freeze | 5 | 4 / 1 / 0 | 3.0 | 2 | +1.0 |
| **Total** | **56** | | **51.0** | **20** | **+31.0** |

Reading the table:
- Must tickets (M0 to M2) total 29.5 person-days against about 24 in the load table of `03-team-and-work-split.md` and a 12-day window. The calendar assumption does not fit the load; see the open questions.
- P2 is on the critical path at day 2 (OpenAPI and mock, P2-003 and P2-004) and at day 8 to 10 (limits and KYC, which P1 and P3 consume).
- If time is short: keep P2-015 as a thin `checkLimits` for the thin slice and defer P2-020 to P2-022; defer risk (P2-033, P2-034) before disputes (P2-035 to P2-038).
- M4 hardening (P2-048 to P2-051) is not optional. If cut, security and privacy findings must be stated in the demo's honest-claims checklist (`03-pitch-outline.md`).

## Open questions

1. **Ops console second factor:** which second factor for Ops login in the sandbox (authenticator app, hardware key, device binding)? Needs a decision before P2-016.
2. **Ops console languages:** French and English only, or also Arabic? The foundation files require three languages for the seller app and checkout, but do not state it for the ops console.
3. **Working days:** which calendar defines "5 working days" for `BR-DSP-03` (Tunisian holidays, weekends)? Needs a rule in the catalog.
4. **Name matching on RIB:** how strict should the check in P2-021 be before Ops is involved? Needs input from the partner bank `[CONFIRM]`.
5. **Appeal outcome:** is the appeal decision final in the app only, or is a third escalation to the lawyer-reviewed terms needed (`BR-DSP-07`)? Needs lawyer input `[CONFIRM]`.
6. **Chargeback evidence format:** which fields does the partner require in the evidence pack (P2-039)? `[CONFIRM]`.
7. **Calendar:** the P2 load (about 48 person-days) does not fit 20 working days. Which cut line applies if the date cannot move?
