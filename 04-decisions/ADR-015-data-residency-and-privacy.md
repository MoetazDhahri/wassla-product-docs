# ADR-015: Data residency and privacy (EU region by default, synthetic demo data, minimisation)

Purpose: record where data lives by default, what data we collect, and what the demo uses, until a lawyer decides.
Owner: P2
Related: [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [AI architecture](../02-architecture/07-ai-architecture.md)

**Status:** Proposed. The region and retention rules need legal advice `[CONFIRM]`.
**Date:** 2026-12-05

## Context

Wassla handles sensitive data: identity documents, selfies, bank account identifiers (RIB), transaction history and, through agents and speech, voice and free text. Sellers are in Tunisia, buyers are in the EU. Tunisian data-protection law (law 2004-63, as cited in `BR-SEC-10`) and GDPR for EU buyers may both apply. Nobody on the team has given a legal opinion on the location of data, the retention of documents, or the declaration to the national authority. Production is not enabled yet, so no real personal data needs to be stored today.

## Decision

1. **Default hosting:** containers on a managed cloud in an **EU region**, pending legal advice `[CONFIRM]`.
2. **The demo uses synthetic data only** (`BR-DEM-03`, `BR-SEC-10`). No real identity documents, bank numbers or voices of real customers are stored in the sandbox or staging.
3. **Data minimisation** (`BR-CON-03`): we collect only what a rule requires. No data is sold (`BR-CON-02`).
4. **Protection controls:** encryption at rest and in transit, extra field-level encryption for ID number and RIB (`BR-SEC-03`), private storage with short-lived signed links (`BR-SEC-04`), no personal data in logs (`BR-SEC-06`), daily backups kept 30 days (`BR-SEC-07`).
5. **Ledger and events hold identifiers, not personal data**, so personal fields can be deleted or anonymised without breaking the immutable money history (`ADR-006`). How far deletion may go, given anti-money-laundering record-keeping duties, is a legal question `[CONFIRM]`.
6. **AI and speech providers** receive the minimum: no ID numbers, RIB or card data in prompts; voice and text sent to a provider only for the feature the user used; provider terms on retention and training checked before any real data `[CONFIRM]` (`ADR-010`, `ADR-011`).
7. **Consent and sharing:** sharing a file with a partner follows `BR-CON-01` (explicit, OTP, listed fields, 30 days, withdrawable) and is logged.
8. The declaration to the national authority and the privacy policy are on the legal checklist and block the pilot, not the demo.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **EU region by default, pending legal advice** (chosen) | Mature managed services; fits EU buyer data; easy to start | May conflict with a Tunisian rule on local storage `[CONFIRM]`; sellers' data leaves Tunisia |
| Host in Tunisia | May match local expectations or rules `[CONFIRM]` | Provider maturity, managed services and cost unknown; slower to set up |
| Multi-region split (sellers local, buyers EU) | Fits both legal regimes in theory | Complex joins and operations for four people |
| Wait for legal advice before choosing | Avoids a later move | Blocks infrastructure work now |

## Consequences

**Good**
- Work starts now without exposing real people's data.
- Splitting personal data from money records makes later legal changes cheaper.

**Bad**
- A later change of region means a migration project.
- Synthetic data may hide real-world messiness (names, document types, noise).

**Risks**
- Legal advice requires local storage after we have built on EU services (`RSK-37`). Mitigation: container-based deploy, no provider-specific lock-in in the core, data stored in a small number of stores.
- Personal data reaches a model provider (`RSK-39`). Mitigation: redaction and the provider checks above.
- Weak retention practice. Mitigation: retention schedule written before the pilot.

## Related rules, features and ADRs

- Rules: BR-SEC-03, BR-SEC-04, BR-SEC-06, BR-SEC-07, BR-SEC-10, BR-CON-01 to BR-CON-03, BR-DEM-03.
- Features: M-21, M-03, M-28, C-06.
- ADRs: [ADR-006](ADR-006-double-entry-ledger-and-integer-money.md), [ADR-010](ADR-010-ai-agent-guardrails.md), [ADR-011](ADR-011-darija-speech-strategy.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- A lawyer or the partner states a data-location or retention requirement.
- The first real personal data is about to be stored (go or no-go review).
- A provider changes where it processes or retains data.
- The national authority's declaration process reveals extra duties.

## Open questions

- Is data location restricted for Tunisian residents' identity and banking data `[CONFIRM]`?
- Which retention periods apply to identity documents and transaction records `[CONFIRM]`?
- Who is the data-protection contact for Wassla?
