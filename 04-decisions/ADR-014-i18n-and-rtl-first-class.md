# ADR-014: Internationalisation and right-to-left are first-class from day one

Purpose: record that Arabic (Tunisian), French and English ship together, with right-to-left built in from the first screen.
Owner: P3
Related: [i18n, RTL, accessibility and voice UX](../03-design/06-i18n-rtl-accessibility-and-voice-ux.md) · [Content and microcopy](../03-design/07-content-and-microcopy.md) · [Design system](../03-design/02-design-system.md) · [Documentation guide](../00-product/00-documentation-guide.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Sellers speak darija and some French. Buyers abroad may prefer French, English or Arabic. Principle 3 of the vision file says darija is not a translated afterthought. Retrofitting right-to-left into a finished layout is slow and error-prone, and mixed text (Arabic words with Latin names, amounts, product names, tracking numbers) causes subtle display bugs.

## Decision

1. Three languages ship from day one: **`ar-TN`** (Tunisian Arabic, Arabic script, right-to-left), **`fr`** and **`en`**. This covers the seller app, the buyer checkout, notifications, PDFs (invoice, receipt, Passport) and the Ops console where user-facing text appears.
2. **No hard-coded text.** Every user-facing string is a key in i18next, with all three languages present before a screen is considered done (Definition of Done in the team file).
3. **Logical layout.** Components use start and end, not left and right. Direction follows the language. Icons that imply direction (back, forward, progress) mirror; brand marks and numerals do not.
4. **Mixed direction text** is handled deliberately: amounts, currency symbols, phone numbers, tracking numbers and Latin names are isolated so they do not scramble in Arabic text.
5. **Formatting by locale:** dates, numbers and money. Which digits are shown in Arabic (Western or Arabic-Indic) is a design decision recorded in the i18n file.
6. **Testing:** a pseudo-localisation pass for text expansion, screenshot checks in all three languages for the main flows, and right-to-left review by a native speaker.
7. Microcopy in darija is written by a native speaker, not machine-translated, and reviewed `[CONFIRM]`.
8. The language of the user's device is the default; the user can change it, and a buyer can change it on the checkout page.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Three languages and right-to-left from day one** (chosen) | No retrofit; honest to the "darija first" principle; fits the demo | More work per screen; every string needs three versions |
| English first, translate later | Fastest at first | Layout and copy debt; right-to-left bugs appear late; demo looks foreign |
| French first (usual for local finance apps) | Familiar to many users | Excludes users who prefer Arabic; darija remains an afterthought |
| Arabic only for sellers, French only for buyers | Smaller scope | Buyers of Tunisian origin may prefer another language; seller screens shown to partners need other languages |

## Consequences

**Good**
- The app feels native to its users, including in the pitch.
- Partner and jury can follow the demo in French or English.

**Bad**
- Longer French strings and right-to-left mirroring stress layouts.
- Translation lag can block a release.

**Risks**
- Poor or machine-like darija reduces trust. Mitigation: native writer and reviewer.
- Right-to-left defects on less-tested screens. Mitigation: include `ar-TN` in every end-to-end test run.
- Terms and legal text need legally reviewed versions in three languages `[CONFIRM]`.

## Related rules, features and ADRs

- Features: M-29, M-07, M-20, S-01, S-13, M-22.
- Rules: BR-DEM-04, BR-PAS-02 (fixed Passport sentence needs all three languages), BR-SCR-06 (fixed score text).
- ADRs: [ADR-001](ADR-001-product-name-wassla.md), [ADR-011](ADR-011-darija-speech-strategy.md), [ADR-012](ADR-012-notification-channels.md).

## Review trigger

- The string freeze before a demo or release cannot be met in all three languages.
- User testing shows a language or digit style that confuses users.
- A fourth language is requested (for example for Italy or Germany buyers; BR-ORD-12 lists those destinations).

## Open questions

- Western or Arabic-Indic digits in `ar-TN`?
- Who is the native darija writer and reviewer, and what is the turnaround?
- Do Italian and German buyers need their own language later?
