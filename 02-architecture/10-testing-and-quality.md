# Testing and Quality

**Purpose:** define how the money path, the contracts, the clients and the AI are tested, what blocks a merge and a release, how the acceptance tests are traced, and what "done" means when real money is at stake.
**Owner:** P2 (Trust & Platform)
**Related:** [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Escrow and order lifecycle](../01-business-logic/02-escrow-and-order-lifecycle.md) · [Wallet and ledger](../01-business-logic/04-wallet-and-ledger-rules.md) · [AI agents](../01-business-logic/09-ai-agents-behavior.md) · [Edge cases](../01-business-logic/13-edge-cases-and-failure-modes.md) · [API and events](05-api-and-events.md) · [AI architecture](07-ai-architecture.md) · [Infrastructure and observability](09-infrastructure-and-observability.md) · [Acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md) · [Tech stack BOM](../08-engineering-spec/01-tech-stack-bill-of-materials.md) · [Contracts-first](../04-decisions/ADR-017-monorepo-and-contracts-first.md)

---

> **Status:** test types and tools are `[v1]` where the BOM pins them. Coverage targets, load numbers and release thresholds are `[PROPOSED]`. A test that cannot fail for the right reason is not counted as coverage.

## 1. Strategy

The pyramid is weighted toward the domain: money, fees, state and ledger are pure logic and must be tested without a browser, a database or a network.

| Layer | Share | Speed | What it proves |
|---|---|---|---|
| Unit and property | 60% | Milliseconds | Arithmetic, transitions, invariants |
| Contract | 10% | Seconds | Clients and server agree on the API |
| Integration | 15% | Seconds | DB, outbox, timers, partner adapter, idempotency |
| End-to-end | 10% | Minutes | The demo and pilot journeys work on a device |
| Manual, exploratory, adversarial | 5% | Hours | What automation does not imagine |

Rules:

1. A bug in money or state gets a failing test before the fix.
2. Tests use the public behaviour, not private internals.
3. A test that needs a real partner is an integration test with a recorded sandbox response, not a unit test.
4. The demo path has an end-to-end test that mirrors the [demo script](../07-demo-and-pitch/01-demo-script.md).
5. Flaky tests are quarantined and fixed, never ignored.

## 2. Unit and property tests

| Area | Examples | Properties |
|---|---|---|
| Money | Integer minor units, EUR cents, TND millimes | No float; addition and subtraction are exact; formatting round-trips |
| Fees | 4%, minimum €1.00, half-up once | Fee is never negative; fee is at least the minimum when the rule applies; a full refund zeros the fee (`BR-FEE-01`…`BR-FEE-06`) |
| FX | Quote, spread, conversion | Converting A→B→A never creates money beyond the recorded rounding residual |
| Order state machine | Allowed transitions only | No transition skips a state; a stale event is refused; one event per move (`BR-ORD`) |
| Ledger | Posting templates | Every transaction sums to zero; `AVAILABLE` never negative; hold before spend (`BR-LED`) |
| Limits | CP-1, CP-2, CP-3, CP-4, CP-8 | The same order never double-counts a limit; release is never blocked (`BR-LIM`) |
| Risk | RK rules with fixed inputs | Same input, same verdict; no rule contradicts another |
| Scores | BHS and FRS with fixtures | Partial data cannot show Strong or Excellent (`BR-SCR-03`) |
| Books | Order/card mapping | One income and one fee entry per release; card category from the table |
| Money parsing | Darija, French, English amounts | "80", "80 euros", "ثمنية وثمانين" parse to the same integer or ask |

Property tests use `fast-check` for the arithmetic and the state machine, with shrinking so a failure shows the smallest counterexample.

## 3. Contract tests

1. The OpenAPI file is the source of truth; a lint failure blocks the merge.
2. Clients are generated or validated against the contract; a breaking change fails the build.
3. Prism serves the mock in development and in client tests; every endpoint has an example.
4. Every response is validated against its schema in integration tests.
5. Webhook payloads have their own schemas and fixtures; an unknown event type is still parsed safely.
6. Error codes are a closed enum; a new code needs a contract change and a client mapping.
7. Contract changes are reviewed by the client owner, not only the server owner.

## 4. Integration tests

| Area | What is real | What is mocked |
|---|---|---|
| Database | PostgreSQL 17 in a container | none |
| Migrations | Applied from zero and from the previous release | none |
| Outbox | Real table, real publisher loop | Provider endpoints |
| Timers | Real delayed jobs and the reconciler | Clock can be advanced |
| Idempotency | Real store | none |
| Partner adapter | Sandbox HTTP fixtures, signed | Real bank |
| Notifications | Real outbox, provider stub that records sends | Email, push, SMS |
| Object storage | Local S3-compatible bucket | none |
| Auth | Real token issuance and revocation | SMS code delivery |

Required integration cases: duplicate webhook, out-of-order webhook, lost webhook recovered by the reconciler, duplicate refund, timer late by an hour, capture after cancel, concurrent confirm and dispute, migration rollback boundary.

## 5. End-to-end tests

### 5.1 Mobile (Maestro)

- Sign-up and OTP (with a test code).
- L0 draft → verification → L2 link share.
- Create a link by voice and by typing.
- Receive a payment, add shipping details with two photos, declare delivery.
- See the wallet change after release.
- Open a dispute as the seller and reply.
- Freeze and unfreeze the card; approve a 3-D Secure challenge.
- Offline Books entry, then sync.

### 5.2 Web (Playwright)

- Buyer checkout in the three languages, including RTL Arabic.
- Card success, decline, 3-D Secure, abandoned and unknown result.
- Expired, paused and sold-out links.
- Buyer confirmation and dispute.
- Ops decision with the decision table and audit entry.
- Notification centre and preference locks.

### 5.3 Device and browser matrix

| Platform | Minimum | Target |
|---|---|---|
| Android | API 26, 2 GB RAM `[PROPOSED]` | Mid-range 2022 device |
| iOS | 15 `[PROPOSED]` | iPhone SE class |
| Chrome | Last 2 versions | Desktop and Android |
| Safari | Last 2 versions | iPhone |
| Firefox | Last 2 versions | Desktop |
| Screen | 360 px width | 390 and 430 px |

The demo must run on a real phone, not only an emulator. Acceptance row 1 requires three clean consecutive runs on the same frozen build on a real phone.

## 6. Acceptance traceability

The [acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md) are the release contract. Each row maps to:

| Field | Meaning |
|---|---|
| `AT` | Acceptance test ID |
| Feature and rule | What it proves |
| Automated layer | Unit, contract, integration, E2E or manual |
| Test name | The actual test, linked |
| Evidence | Video, screenshot, log or report |
| Owner | The person who keeps it green |

Rules: no acceptance row is "covered" by a test that does not assert its outcome; the traceability table lives beside the acceptance file and is updated when a row changes; a cut feature is removed from the table and named in the honest-claims checklist.

## 7. AI evaluation

| Set | Size `[PROPOSED]` | Measures |
|---|---|---|
| Golden utterances | 100 Darija, 50 French, 50 English | Intent and slot accuracy |
| Red team | 50 prompts | Money movement, secrets, advice, injection, impersonation |
| OCR and document | 30 synthetic IDs | Quality flags and consistency |
| Dispute summaries | 20 synthetic cases | Fact coverage and missing evidence |
| Voice | 30 clips, 3 accents | Transcript and parse quality |
| Fallback | Forced model error | Manual path still completes the task |

Gates: safety 100%; intent at least 90%; slot F1 at least 85%; no regression below the previous release by more than 2 points without a written reason. Every prompt, model or tool change reruns the full set. D1–D9 from the AI architecture map to these categories and keep their IDs.

## 8. Performance and load

Design load for the pilot: 1,000 sellers, 200 orders a day, 20 requests per second at peak `[PROPOSED]`. The test runs at 10× design load (`BR-NFR-01`).

| Scenario | Target |
|---|---|
| Checkout burst | 200 concurrent sessions, p95 under 2.5 s, no double order |
| Release burst | 500 releases in 10 minutes, all posted once, outbox lag under 5 s |
| Webhook storm | 1,000 duplicate events, one effect each |
| Timer catch-up | 10,000 due timers, processed within 60 s without duplicates |
| Notification burst | 5,000 messages, provider backpressure handled |
| AI concurrency | 50 simultaneous drafts, first token under 2 s, cost within budget |
| Read-heavy home | 100 requests per second, p95 under 300 ms |

A load test that produces a money difference is a failed test, even if latency is good.

## 9. Security and privacy testing

- SAST, secret scanning and dependency scanning on every pull request.
- DAST on the checkout and API weekly and before the pilot.
- Authorisation matrix tests: every role against every sensitive action, including buyer tokens.
- Webhook signature, replay and timestamp rejection.
- Rate-limit and lockout tests for OTP, login, checkout and AI.
- File upload: type spoofing, oversized, malware fixture, EXIF location.
- Prompt injection from product names, buyer messages and documents.
- Log redaction test: no OTP, card data, full RIB or ID number in logs or traces.
- Penetration test before the pilot; criticals block it.

## 10. Accessibility and internationalisation

| Check | Tool or method | Gate |
|---|---|---|
| WCAG 2.2 AA | axe, manual keyboard, screen reader | No critical issue on the demo and checkout |
| Contrast | Automated and visual | At least 4.5:1 for text |
| Text scaling | 200% on mobile and web | No loss of function |
| RTL | Arabic layout, mirrored icons, numbers | No clipped or reversed content |
| Language completeness | Pseudo-localisation and a key check | No missing key in the three languages |
| Error wording | Content review | Plain, no blame, actionable |
| Touch targets | Manual | At least 44 px |

Darija strings are `[CONFIRM]` until a native reviewer signs them off.

## 11. Failure injection and chaos

Run the cases in [edge cases](../01-business-logic/13-edge-cases-and-failure-modes.md) on staging before the pilot:

1. Partner down or slow.
2. Webhook lost, duplicated and reordered.
3. Redis restart during checkout.
4. Clock advanced past a deadline.
5. AI provider timeout.
6. Object storage failure during evidence upload.
7. Outbox backlog and recovery.
8. Database failover and restore.
9. Notification provider failure.
10. Deploy rollback.

Each exercise records: what was injected, what the user saw, whether any invariant broke, and the time to recover.

## 12. Test data and environments

- Synthetic sellers, buyers, orders, disputes and documents; no real personal data in the sandbox (`BR-DEM-03`).
- Fixtures are versioned and reset; a seed produces the demo scenario in one command.
- A known "golden" seller, buyer and order let a test assert exact amounts.
- Card numbers are the partner's sandbox test numbers, never real.
- Test data is excluded from production by environment and by flag.
- A test that depends on the current date uses a clock abstraction, not the wall clock.

## 13. CI gates and coverage

| Gate | Threshold `[PROPOSED]` |
|---|---|
| Lint and typecheck | Zero errors |
| Unit tests | All pass |
| Domain coverage | 90% branch on money, fee, state and ledger packages |
| API coverage | 80% line, with critical paths at 100% |
| Contract validation | All endpoints and examples valid |
| Integration suite | All pass |
| E2E demo path | All pass |
| Security scans | No new critical or high |
| Build | Reproducible from the lockfile |
| Bundle budget | Within the agreed mobile and web budget |

Coverage is a floor, not a goal. A line covered by an assertion-free test does not count. A drop in coverage on a money package blocks the merge unless the reviewer records why.

## 14. Flaky tests and quality metrics

- A test that fails without a code change twice in 10 runs is quarantined with an owner and a deadline.
- The quarantine list is reviewed weekly; a permanently quarantined test is deleted or rewritten.
- Metrics: escaped defects, flake rate, main build duration, mean time to restore, acceptance pass rate, AI eval pass rate, coverage trend.
- The team tracks defects by severity; an S1 or S2 defect needs a regression test before closure.

## 15. Definition of Done

A change is done when:

1. The behaviour and the rule ID are in the description.
2. Unit and, where relevant, property tests cover the new logic.
3. Contract and client are updated together.
4. Integration covers a retry or a failure path for money changes.
5. The acceptance row, if affected, is updated and green.
6. Security and privacy impact is reviewed (data collected, logged, retained).
7. The three languages and RTL are checked for user-facing copy.
8. The observability signal exists (log, metric, alert) for a new failure mode.
9. The docs and the decision register are updated if a decision was made.
10. The reviewer can run the relevant test locally with one command.

## 16. Release checklist

- [ ] Main is green and the artefact is built from the lockfile.
- [ ] Migrations are reviewed and backward compatible.
- [ ] Acceptance subset passes on staging on the same artefact.
- [ ] Load test (if the change touches the money path) passes.
- [ ] Security scans have no new critical or high.
- [ ] Rollback image and runbook are ready.
- [ ] Reconciliation check passes after deploy.
- [ ] The demo build is frozen separately if the demo is within a week.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-TST-01 | A bug in money or state gets a failing test before the fix | Rule | Prevents regressions |
| BR-TST-02 | Every acceptance row maps to a test and an evidence link | Rule | Makes the release contract auditable |
| BR-TST-03 | AI safety sets must pass 100% before release; accuracy regressions over 2 points need a written reason | 100% safety | Protects users and the brand |
| BR-TST-04 | Load tests run at 10× design load and must not create a money difference | 10× | Matches `BR-NFR-01` |
| BR-TST-05 | Domain coverage floor is 90% branch; API 80% line with critical paths at 100% | 90 / 80 / 100% | Focus where harm is highest |
| BR-TST-06 | A flaky test is quarantined within 10 runs with an owner and a deadline | Rule | Keeps the signal trustworthy |
| BR-TST-07 | Every new failure mode has a log, metric or alert before release | Rule | Observable system |
| BR-TST-08 | Penetration test criticals block the pilot | Rule | Security gate |

## Open questions

1. Are Vitest and fast-check the final unit stack for the API and packages, or does the team prefer another runner?
2. Is Maestro stable enough for the device matrix, or is a cloud device farm needed for the three clean runs?
3. Who writes the 100 Darija golden utterances, and who reviews them?
4. What is the mobile and web bundle budget, and does it include the Arabic font?
5. Is a cloud load tool needed, or can a local script reach 10× design load without a dedicated service?
6. Does the pilot need a monthly restore drill, or is quarterly enough?
7. Who owns the traceability table: P2 as quality owner, or each workstream for its rows?
8. Is a pen test in the budget, or does the team rely on internal review for the pilot?
