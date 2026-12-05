# ADR-001: Product name is Wassla (working name)

Purpose: record why the product is called Wassla for now, and how cheaply we can change it.
Owner: P3
Related: [Vision and brand](../00-product/01-vision-and-brand.md) · [Mobile architecture](../02-architecture/03-mobile-architecture.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Risk register](../05-risk-compliance/02-risk-register.md)

**Status:** Accepted for hackathon (working name; the trademark and domain check is open)
**Date:** 2026-12-05

## Context

The original plan called the product "Maâk". The team renamed it Wassla (وصلة) because it means a link or a connection, it sounds like the everyday word for a receipt or proof, and it is short enough for Arabic, French and English speakers (see the vision file). The name must also be broad enough to cover payment, wallet, card and books, not only escrow.

We have not yet run a trademark search, a domain check, an app-store handle check, or a native-speaker review of the Arabic spelling and connotations. Until we do, the name is a working name. The demo and the pitch need a name today.

## Decision

1. The product is named **Wassla** in the demo and in all documentation.
2. The name, the product sub-names (Wassla Pay, Passport, Books, Assistant, Readiness, Wallet, Card), the tagline and the legal sentence on the Passport live in **one brand configuration**. No screen, template or document hard-codes the name.
3. Short links and QR codes use a domain that we can keep if the brand changes, or that redirects permanently from the old one.
4. The fallbacks, in order of preference as written in the vision file, are **Thiqa, Jisr, Dhamen**. Each has a known weakness (generic, widely used, or escrow-only) that the vision file lists.
5. Before any public use outside the hackathon, the trademark, domain, handle and native-speaker checks are completed `[CONFIRM]`.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Wassla** (chosen) | Link and receipt meanings; short; readable in three languages; broad enough for all products | Not checked for conflicts; spelling variants (Wasla, Wassla) may confuse search |
| Maâk (original plan name) | Already used in the plan documents | Replaced by the team; the reasons for the replacement beyond the vision file are not recorded here |
| Thiqa (trust) | Strong meaning | Very generic; many financial brands use it (per vision file) |
| Jisr (bridge) | Strong idea | Used by many unrelated companies (per vision file) |
| Dhamen (guarantor) | Describes the guarantee | Escrow only; sounds close to a German word in a target market (per vision file) |

## Consequences

**Good**
- The team can brand screens, the checkout page and the pitch right now.
- Renaming later is a configuration and asset change, not an architecture change.

**Bad**
- Time spent on logo, copy and screenshots is lost if the name changes.
- Any shared payment link, printed QR code or exported PDF carries the name. A rename after the pilot starts needs a redirect and a re-issue plan.

**Risks**
- A trademark conflict found late, for example after a store listing or a press mention. Mitigation: run the checks in the first week and keep the fallbacks ready (`RSK-29`).
- The Arabic spelling or sound carries an unwanted connotation in a region. Mitigation: native review in more than one region.

## Related rules, features and ADRs

- Features: M-26 (banner shows the product name), M-29 (design system and app shell), S-13 (Passport carries a fixed sentence naming the issuer).
- Rules: BR-PAS-02 and the Passport fixed sentence in section I of the catalog.
- ADRs: [ADR-014](ADR-014-i18n-and-rtl-first-class.md) (the Arabic form and the Latin form of the name are both strings in the three languages), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

Revisit this decision if any of these happens:
- The trademark or domain search finds a conflict in Tunisia or the EU.
- A native speaker flags the Arabic spelling or connotation.
- The partner bank or a card scheme rule objects to the name on a card or a statement.
- The first investor or jury feedback shows the name is mispronounced or confused with another brand.
- Before the first real user is onboarded, the checks must be complete in any case.

## Open questions

- Who runs the trademark, domain and handle checks, and by which day (suggested: P3, in the first week)?
- Is a single Latin spelling enforced everywhere (Wassla, not Wasla)?
- Does the partner bank want its own name beside ours on cards and statements?
