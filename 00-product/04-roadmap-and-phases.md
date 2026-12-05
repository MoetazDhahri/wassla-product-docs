# Roadmap and Phases

**Purpose:** set the phases from hackathon demo to pilot, launch and expansion, with the gate that must be passed before each phase, the evidence that closes it, and the milestones that show where the team is on the critical path.
**Owner:** P3 (Experience)
**Related:** [Vision and brand](01-vision-and-brand.md) · [MoSCoW scope](02-moscow-scope.md) · [Team and work split](03-team-and-work-split.md) · [Dependency map](../06-workstreams/00-dependency-map.md) · [Scope and cut line](../04-decisions/ADR-019-scope-and-cut-line.md) · [Simulation transparency](../04-decisions/ADR-020-simulation-transparency.md) · [Risk register](../05-risk-compliance/02-risk-register.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Demo script](../07-demo-and-pitch/01-demo-script.md) · [Pitch outline](../07-demo-and-pitch/03-pitch-outline.md)

---

> **Status:** phases, gates and milestones are `[PROPOSED]`. Calendar dates are deliberately absent: a phase starts only when its entry gate is met and its evidence is recorded. Dates are agreed at each gate review, never promised in the pitch.

## 1. Principles

| # | Principle | Consequence |
|---|---|---|
| 1 | A phase is gated by evidence, not by a date | No phase starts because time passed; it starts because the gate conditions are true |
| 2 | Sandbox before pilot, pilot before production | No real customer money moves until the legal and partner rows that block pilot are closed |
| 3 | One thin slice, end to end | The hackathon demo is a complete vertical (link → payment → escrow → delivery → release → Books), not a set of disconnected screens |
| 4 | The cut line is real | Musts ship first; Shoulds only after Must acceptance tests pass; Coulds only after Shoulds are stable (ADR-019) |
| 5 | The pitch never outruns the build | Every claim on stage is typed `Built`, `Simulated` or `Not built` in the honest-claims checklist of the pitch |
| 6 | Segment first, country second | Win one segment (food and crafts producers selling to France) before adding freelancers, family transfers or new countries |

## 2. Phases at a glance

| Phase | Name | Goal | Entry gate | Exit gate | Indicative length |
|---|---|---|---|---|---|
| 0 | Foundations | Freeze scope and make the skeleton run | Team and work split agreed | Repository, CI, contracts, design tokens, sandbox services and the 13 missing docs exist | 2 to 3 days |
| 1 | Hackathon thin slice | Show the full money story safely | Phase 0 exit | Demo script runs three times clean on a real phone; AT1–AT33 in scope pass | 20 working days (timebox) |
| 2 | Demo hardening | Survive judges and a hostile network | Phase 1 exit | Repeatable demo, backup video, honest-claims checklist reviewed, no open blocker for the demo | 3 to 5 days |
| 3 | Pilot readiness | Make the same slice safe for 10 real producers | Demo accepted; sandbox is stable | Legal and partner rows that block pilot closed; security review; backup restore drilled; support runbook ready | 6 to 10 weeks |
| 4 | First pilot | Prove behaviour with real producers and buyers | Pilot readiness gate | Pilot success criteria met (section 6); no S1 incident open; unit economics measured | One cohort, 8 to 12 weeks |
| 5 | Launch | Open Tunisia, paid acquisition off | Pilot review passed | Production controls, support capacity, reconciliation clean for 30 days, partner production enabled | 2 to 3 months after pilot |
| 6 | Expansion | Add segments and countries | Launch metrics stable | Segment playbook repeatable; country legal and FX confirmed per country | Decided per expansion |

The lengths in the last column are planning assumptions for capacity, not commitments.

## 3. Phase 0 — Foundations

Exit evidence:

1. The repository layout, package manager, TypeScript target and Node version match the [tech stack bill of materials](../08-engineering-spec/01-tech-stack-bill-of-materials.md).
2. CI runs lint, typecheck, unit tests and the OpenAPI contract check on every pull request.
3. The OpenAPI contract, event names and error codes are the source of truth for the clients.
4. Design tokens, the three languages and the RTL shell render on a device.
5. Sandbox accounts for the partner, messaging, AI and hosting exist, with owners recorded in the [accounts checklist](../08-engineering-spec/06-accounts-vendors-and-setup-checklist.md).
6. The 13 missing planning docs (files 04, 05, 09–13 here and in the other folders) are written or explicitly deferred with an owner.

## 4. Phase 1 — Hackathon thin slice

### 4.1 Scope

Only what the demo script needs, in the order of the dependency map:

| Order | Slice | Must exist for the demo | Owner |
|---|---|---|---|
| 1 | Identity and KYC | OTP sign-in, L2 seller, simulated review | P2 |
| 2 | Link and checkout | Create link, buyer pays by card on the web | P3 |
| 3 | Escrow and ledger | Hold, ship, deliver, confirm, release, refund | P1 |
| 4 | Money surfaces | Wallet balances, fee and net, receipt | P1 |
| 5 | Trust surfaces | Shipping proof, minimal dispute, Ops decision | P2 |
| 6 | Business surfaces | Books entry from release and card spend, Passport preview | P4 |
| 7 | Intelligence | Assistant creates a link and records a sale by voice or text | P4 |
| 8 | Operations | Ops console queues, audit log, simulation controls | P2 |

### 4.2 Milestones

The milestone IDs match the dependency map. Each is a checkpoint, not a phase gate.

| Milestone | Name | Definition of done | Target day (timebox) |
|---|---|---|---|
| **M0** | Scope frozen | MoSCoW cut line signed; demo script final; acceptance test list fixed | 2 |
| **M1** | Skeleton runs | Sign-in to empty home on a device; API health; migrations; CI green | 5 |
| **M2** | Money moves in sandbox | Link paid → held → released with balanced postings and one Books entry | 10 |
| **M3** | Trust loop closes | Ship, declare delivery, buyer confirms, release; one dispute path works | 14 |
| **M4** | Demo surface complete | All demo-script screens and notifications exist; simulation banner everywhere | 17 |
| **M5** | Demo ready | Three clean consecutive runs on a real phone on the same frozen build | 20 |

### 4.3 Exit gate

- [ ] M5 is met and recorded with the build hash and device model.
- [ ] Every in-scope row of [the acceptance tests](../07-demo-and-pitch/02-acceptance-tests.md) passes three times in a row.
- [ ] The honest-claims checklist lists every cut feature as **Not built**.
- [ ] No open S1 or S2 defect on the demo path.
- [ ] The backup video is recorded from the same build.

## 5. Phase 3 — Pilot readiness

Pilot means 10 real producers and their real buyers, with real (small) money through the partner sandbox or a limited production arrangement. It is not a demo.

Entry gate rows, all of which must be `Answered` in the [decision closure register](../08-engineering-spec/11-decision-closure-register.md):

| Area | What must be closed | Source |
|---|---|---|
| Partner | Contract or pilot agreement, clearing and payout timing, reserve, webhook authentication, sandbox acceptance | [Partner integration](../02-architecture/06-partner-bank-integration.md), [regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) |
| Legal | Payment intermediation, e-money or escrow characterisation, consumer distance selling, data protection, tax treatment of the fee | [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) |
| Security | Threat model reviewed, pen test on the checkout and API, secrets rotated, backup restore drilled, incident contacts | [Security and privacy](../02-architecture/08-security-and-privacy.md) |
| Money | Reconciliation run daily for 14 sandbox days with zero unexplained difference, suspense account empty | [Wallet and ledger](../01-business-logic/04-wallet-and-ledger-rules.md) |
| Support | Dispute SLA staffing, refund and chargeback runbooks, on-call rota | [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) |
| Product | Pilot script, onboarding checklist for 10 producers, consent and privacy notice, Darija strings reviewed by a native speaker | [Content and microcopy](../03-design/07-content-and-microcopy.md) |

Exit gate: pilot cohort recruited, each producer verified to L2, each has created at least one link, support and on-call staffed.

## 6. Phase 4 — First pilot and success criteria

The pilot validates behaviour, not revenue. Targets are `[PROPOSED]` and are fixed before the cohort starts.

| # | Criterion | Target | Why it matters |
|---|---|---|---|
| 1 | Activation | 8 of 10 producers create and share a link in week 1 | The link is the product |
| 2 | First order | 6 of 10 receive at least one paid order in 4 weeks | Demand exists outside the demo |
| 3 | Ship on time | 90% of orders shipped before the 5-day deadline | The escrow promise depends on it |
| 4 | Delivery confirmation | 80% of delivered orders confirmed by the buyer or by the 5-day auto-confirm | Human confirmation is not a bottleneck |
| 5 | Dispute rate | Under 10% of orders, no unresolved dispute older than 5 working days | Trust loop holds under real friction |
| 6 | Release time | Median release within 24 hours of confirmation | Sellers feel the money arrive |
| 7 | Fee coverage | Fee revenue covers payment-provider cost per order | The 4% model is not underwater |
| 8 | Repeat use | 5 of 10 producers create a second link in week 4 | Habit, not curiosity |
| 9 | Support load | Under 0.5 tickets per order | The model is operable at 10 producers |
| 10 | Trust | Zero unexplained ledger difference, zero unreconciled payout | Non-negotiable |

If criteria 1, 2, 3 or 10 fail, the pilot is extended or paused before launch. It is not relaunched with more features.

## 7. Phase 5 — Launch

Launch requires:

1. All `Blocks: Launch` rows of the regulatory checklist are `Answered`.
2. The partner has enabled production for the agreed limits and countries.
3. The production environment passes the same acceptance tests as the sandbox.
4. Support has a named owner per channel and a published response time.
5. 30 consecutive days of clean reconciliation in the pilot.
6. The pricing page, terms, privacy notice and fee disclosure are published in the three languages.
7. The incident response plan has been exercised at least once.

Launch is still Tunisia-only and EUR-receive-only for buyers abroad. New buyer countries require a revision of `BR-ORD-12` and a legal check.

## 8. Phase 6 — Expansion

Expansion happens in this order, each step gated by the previous one:

| Step | What is added | Gate |
|---|---|---|
| 1 | Freelancers and services (digital delivery) | A second dispute playbook; `BR-GDS-04` revised; refund rules for non-physical goods |
| 2 | Family remittances | Legal characterisation; `BR-FEE-07` revised; sender-side limits |
| 3 | More buyer countries | Country list, VAT and consumer rules, carrier coverage, language |
| 4 | Local TND card acquiring | Partner capability and scheme rules |
| 5 | Marketplace discovery | Only if links alone do not produce demand; needs a separate product decision |

The marketplace is deliberately not on the launch path. Links plus chat are the wedge.

## 9. Capacity reality

The full backlog is roughly 235 person-days; a 20-day hackathon with four people is roughly 80. The gap is closed only by the cut line, not by overtime.

| Wave | Content | Rule |
|---|---|---|
| Must | Thin slice, demo path, safety rails | Build first; nothing else starts until these pass |
| Should | Real pilot needs (better disputes, notifications, books depth) | Starts only when all Must acceptance tests pass |
| Could | Card, scores, sharing, Help, advanced AI | Only after Shoulds are stable and the legal rows allow them |
| Not built | Anything outside the MoSCoW file | Named as not built in the pitch, never implied |

## 10. Governance

1. **Weekly gate review (30 minutes).** Walk the milestone table, the open blockers, and any decision that has aged past its needed-by date.
2. **Scope change.** A new Must needs a written trade: what leaves the Must list. A new Should needs a named owner and a slot after the Must wave. This is recorded in the [decision closure register](../08-engineering-spec/11-decision-closure-register.md).
3. **Phase change.** A phase starts only when the entry gate is checked and dated; the check is copied to the decision register.
4. **Demo freeze.** After M5 the demo build is frozen. Only fixes that keep the acceptance tests green are allowed.
5. **Post-phase review.** One page: what the gate evidence showed, what was cut, what changed in the next phase.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-RDM-01 | A phase starts only when its entry-gate evidence is recorded in the decision closure register | Rule | Prevents date-driven launches |
| BR-RDM-02 | The pilot cohort is 10 producers and their buyers | 10 producers | Matches the validation plan; large enough to see repeat use, small enough to support |
| BR-RDM-03 | Pilot success is measured on the ten criteria in section 6, fixed before the cohort starts | Table | Prevents moving the goalposts |
| BR-RDM-04 | Launch requires 30 consecutive days of clean reconciliation | 30 days | Money trust is the product |
| BR-RDM-05 | A scope addition must name what it displaces | Rule | Protects the cut line |

## Open questions

1. Does the hackathon timebox stay at 20 working days, or does the team extend it to reach M3 before the demo? The capacity gap suggests the cut line is the answer, but this is a team decision.
2. Is the pilot run on the sandbox partner or on a limited production arrangement with the real partner? This changes the legal gate and the timeline more than any engineering item.
3. Which producer segment is the pilot cohort: olive oil and food, or crafts and textiles? The demo uses olive oil, but the pilot may be easier with crafts.
4. Is a 10-producer pilot enough to prove repeat use, or should the first cohort be 15 with a waiting list?
5. Who owns the weekly gate review (P3 as roadmap owner, or a rotating facilitator)?
6. Does the pitch quote the 4% fee as final, or as the pilot price subject to the partner cost review?
