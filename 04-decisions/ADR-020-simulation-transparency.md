# ADR-020: Simulation transparency (banner on every sandbox screen and honest claims)

Purpose: record how we make sure nobody mistakes the demo for a live financial service, in the product and in what we say.
Owner: P3
Related: [Design principles and UX](../03-design/01-design-principles-and-ux.md) · [Demo script](../07-demo-and-pitch/01-demo-script.md) · [Pitch outline](../07-demo-and-pitch/03-pitch-outline.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Wassla runs on a sandbox bank until a partner agreement and a legal review exist (README). The wallet and card are simulated (`ADR-019`). Screens look real on purpose, because a trust product must feel real. That creates a risk: a screenshot, a video or a shared link from the demo could be taken for a live service with real money, or for a regulated one. Principle 7 of the vision is honest simulation. Non-negotiable 7 is that everything simulated says so, on every screen (M-26, `BR-DEM-01`).

## Decision

1. **A visible "Simulation" banner appears on every screen of every sandbox environment:** seller app, buyer checkout, ops console, receipts, and the web pages that open from shared links. The banner is driven by the environment on the server, not by a user setting, and cannot be dismissed (M-26).
2. **Exports carry it too:** PDF invoices, receipts and the Passport show a visible "Simulation" mark. Notifications and message templates are marked in the demo (`ADR-012`). A shared link preview in the demo says it is a simulation.
3. **The virtual card and the wallet balances** show "simulated" labels in the demo. No real card numbers or real account numbers are shown.
4. **Environment switch** is visible and shows which environment the user is in (`local`, `sandbox`, `staging`). Production is not enabled.
5. **Honest claims** (`BR-DEM-03`): in the pitch and the demo we say plainly what is real and what is simulated. We do not state that a licensed partner holds real money today, that Wassla is licensed, or that the wallet and card are live. The statement "no similar product exists" is described as a research finding, not a fact (`RSK-40`).
6. **Data in the demo is synthetic** (`ADR-015`). No real person's name, document or bank detail is shown.
7. A **real versus simulated table** is part of the demo script and is shown to the jury.
8. When production is enabled in the future, the banner logic is tested in both directions: it must never appear in production and never be missing in sandbox.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Banner on every screen and export, plus honest claims** (chosen) | Prevents confusion; protects credibility and the legal position | Slightly noisier screens; a pitch that sounds less polished |
| Small footer note | Less visual noise | Easy to miss; absent in screenshots |
| Banner only in the mobile app | Simple | The buyer page and PDFs could be taken as real |
| No banner, explain verbally | Cleanest demo | Verbal explanation is lost in recordings and screenshots |

## Consequences

**Good**
- Every screenshot in circulation says it is a simulation.
- Jurors and partners see that the team understands the regulatory boundary.

**Bad**
- The design must carry a banner without hurting layout on small screens and in right-to-left.
- Marketing material and the pitch must be reviewed for claims.

**Risks**
- A screenshot is cropped to hide the banner. Mitigation: a second mark inside the content area for receipts and PDFs.
- Simulated money is mistaken for real by a test user. Mitigation: wording on first launch and on the payment page.
- Overclaiming in the pitch (`RSK-28`, `RSK-40`). Mitigation: a claims checklist reviewed by all four members before the demo.

## Related rules, features and ADRs

- Rules: BR-DEM-01, BR-DEM-02, BR-DEM-03, BR-PAS-02, BR-SEC-10.
- Features: M-26, M-29, M-07, M-22, S-01, S-13, C-01, S-08.
- ADRs: [ADR-005](ADR-005-partner-held-funds-wallet-and-cards.md), [ADR-009](ADR-009-partner-adapter-and-sandbox.md), [ADR-012](ADR-012-notification-channels.md), [ADR-019](ADR-019-scope-and-cut-line.md).

## Review trigger

- The partner agreement and the legal review exist and production is considered.
- A pilot with real users on a sandbox is planned (the marking must then say so very clearly).
- Jury or partner feedback says the banner is unclear or misleading.
- A claim made in the pitch is challenged.

## Open questions

- What exact banner wording in darija, French and English (to be written with native review)?
- Does a pilot with real money use a different visual marker than the demo?
- Who approves the final pitch wording?
