# ADR-019: Scope strategy (MoSCoW, cut line, Coulds only when Shoulds are green)

Purpose: record how the team decides what to build, in what order, and what to drop when time runs short.
Owner: P3
Related: [MoSCoW scope](../00-product/02-moscow-scope.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [Roadmap and phases](../00-product/04-roadmap-and-phases.md) · [Demo script](../07-demo-and-pitch/01-demo-script.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

The scope has 30 Musts, 16 Shoulds and 14 Coulds. Estimated Must effort alone is about 100 person-days of one person, which is about 25 per person across four people (scope file). The time box is assumed to be 20 working days, but the real dates are not known `[CONFIRM]`. A demo that does not work end to end is worth less than a smaller demo that does. The wallet (S-08) and the card (C-01) depend on a partner and a legal structure that do not exist yet (`ADR-005`).

## Decision

1. **MoSCoW is the scope.** Must is the common fintech core plus the escrow guarantee. Should completes the financial app. Could is built only after every Should is stable.
2. **Thin slice first.** Link, pay, held, ship, confirm, release, with dashboard, ops console, notifications and the simulation banner, is built before anything else (milestone M1).
3. **Cut line.** Work follows the order in the scope file. Each line is a safe stopping point with a working demo: Musts; then disputes, wallet and chargebacks; then voice, assistant and books; then Passport, biometric and inventory; then card and scores.
4. **Rule:** never start a Could while a Must or Should is red in the demo run. Work in progress is limited to two open features per person.
5. **Wallet and cards are simulated in the demo** on the sandbox bank and are labelled as such (`ADR-020`). We do not announce them to real users before legal confirmation.
6. **Re-plan trigger:** if the real time box is shorter, keep the order and the cut line and move only the day numbers. If it is one week, build only the Musts as the team file describes.
7. P4 is the first to help with Must work when P1 or P3 falls behind; P4's Should and Could shrink first.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **MoSCoW with a thin slice and a cut line** (chosen) | Always demoable; priorities explicit; protects the escrow story | Some attractive features (cards, scores) may never be shown |
| Build everything in parallel by owner | Each person works at full speed | Integration at the end; high risk of nothing working end to end |
| Escrow only, no wallet or AI | Smallest and safest | Loses the differentiators (darija voice, wallet, Passport) |
| Feature-by-feature demo, no common slice | Impressive isolated demos | No story from payment to payout; hard to explain trust |

## Consequences

**Good**
- At any day, the demo shows a complete story.
- Decisions about cutting work are made once, in advance.

**Bad**
- P4's heavy Should and Could load is the first to shrink.
- Teams may feel Coulds are wasted effort at the start.

**Risks**
- Scope creep through Coulds or last-minute requests (`RSK-19`). Mitigation: the rule, a visible board, and a coordinator who says no.
- Team capacity is lower than assumed (`RSK-18`). Mitigation: the cut line, and early estimates after M1.
- Simulated wallet and card look real and mislead viewers (`RSK-28`). Mitigation: `ADR-020`.

## Related rules, features and ADRs

- Features: M-01 to M-30, S-04, S-08, S-16, S-06, S-09, S-02, S-13, S-14, S-07, C-01, C-07, C-08.
- Rules: BR-DEM-01 to BR-DEM-04.
- ADRs: [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-009](ADR-009-partner-adapter-and-sandbox.md), [ADR-016](ADR-016-scores-separate-and-not-credit-decisions.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- The hackathon dates or duration are confirmed and differ from 20 working days.
- A Must is still red after milestone M2.
- Team skills do not match the profiles in the team file, or a person becomes unavailable.
- The partner agreement arrives early and changes the value of the wallet or card.

## Open questions

- What are the real dates, and is there a mid-point jury checkpoint?
- Who has the authority to say "cut" when the line is reached?
- Is the Passport grouped with the scores for priority, or stays a Should on its own (see decision log)?
