# Documentation Guide: conventions, fixed technical choices, and file manifest

This file tells every author (human or AI) how to write documents in this folder so that the whole set stays consistent. It also records the technical choices that are already fixed, so no document contradicts another.

## 1. Style rules

1. **English**, plain and direct. Short sentences. Darija microcopy is written in Arabic script with a French or English gloss.
2. **No source code and no pseudo-code.** Describe behavior with tables, numbered steps, and short prose. Diagrams may use Mermaid (flowchart, sequence, state, ER) and must be valid syntax.
3. **Each file starts with:** a title, a one-line purpose, `Owner:` (P1 to P4), and `Related:` (relative links). **Each file ends with** `Open questions` (a list; write "None" if none).
4. **Refer to rules by ID** (`BR-ORD-03`), features by ID (`M-10`), decisions by ID (`ADR-007`). Never repeat a number that lives in the rules catalog; link to it. If a number must appear for readability, repeat it exactly and name the rule ID next to it.
5. **Use the status tags** `[v1]`, `[CONFIRM]`, `[PROPOSED]` exactly as defined in the README.
6. **Do not edit** the foundation files: `README.md`, `00-product/01…03`, `01-business-logic/00` and `01`. If you find a conflict or a missing rule, write it in your file under **"Proposed catalog additions"** (a table: proposed ID, rule, value, reason). The coordinator merges these.
7. **Do not invent facts about laws, bank rules or competitors.** Anything legal or regulatory is `[CONFIRM]`. Facts from the plan are marked as such.
8. **Be concrete and testable.** Prefer "5 days" to "a few days", and a table of cases to a paragraph of hand-waving. Every rule should be checkable by a test.
9. **Cross-link** with relative paths, using the manifest below. Link only to files in the manifest.
10. **Size:** thorough but scannable. Typical file 100–300 lines. ADRs 40–80 lines.

## 2. Fixed technical choices (do not contradict)

| Area | Choice |
|---|---|
| Repository | One monorepo (pnpm workspaces and Turborepo) |
| Apps | `apps/mobile` (seller app), `apps/checkout-web` (buyer page), `apps/ops-console` (operations), `apps/api` (backend) |
| Packages | `packages/domain` (money type, state machine, fee and FX functions, shared types), `packages/api-client` (generated from OpenAPI), `packages/ui`, `packages/design-tokens`, `packages/config` |
| Mobile | React Native with Expo and TypeScript; Expo Router; TanStack Query for server state; Zustand for local state; i18next with full right-to-left support; SQLite for the offline queue; secure storage for secrets; biometric authentication; push notifications; camera and audio capture; over-the-air updates. Android mid- and low-end devices are the primary target; iOS is also supported. |
| Buyer checkout | Mobile-first web page (Next.js with server rendering so WhatsApp and social link previews work). No app install, no account. |
| Ops console | Web app (Next.js or React admin) |
| Backend | Node.js with TypeScript and NestJS as a **modular monolith**; PostgreSQL 16; Redis; BullMQ for queues and timers; private S3-compatible object storage; REST with OpenAPI 3.1; JSON |
| Money | Integer minor units (cents, millimes). Never floating point. Rounding once, half up, in the fee calculation. |
| Ledger | Double-entry, append-only, balanced postings; balances derived; daily reconciliation with the partner |
| Orders | Explicit state machine (transition table in `packages/domain`), persisted with optimistic locking; every change writes an immutable event; timers by delayed jobs plus a periodic reconciler; an injectable clock supports the accelerated sandbox clock |
| Reliability | Idempotency key on every state-changing request; transactional outbox for events and webhooks |
| Partner | Adapter interface with a sandbox implementation. Core operations: create charge, get status, release or payout, refund. Wallet and card extensions: balances and statements, initiate withdrawal, create virtual card, change card state, card secrets shown only through the partner's secure widget. Inbound partner webhooks are verified. |
| AI | Provider abstraction. Claude models through the Anthropic API with tool use (a stronger model for the assistant and agents, a faster and cheaper model for parsing and classification). Speech-to-text for darija chosen by benchmark. A tool registry, a policy engine, and a confirmation gate sit between the model and any action. An evaluation harness runs on a fixed darija test set. |
| Environments | `local`, `sandbox` (demo, with banner), `staging`. **Production is not enabled** until the partner agreement and legal review exist. |
| Hosting | Containers on a managed cloud in an EU region, **pending legal advice on data location** `[CONFIRM]`. Demo uses synthetic data only. |
| Observability | OpenTelemetry traces and metrics, structured logs without personal data, error tracking, alerts on reconciliation mismatch, stuck orders, and queue lag |
| Testing | Unit and property-based tests for money, fees, and the state machine; contract tests against OpenAPI; mobile end-to-end tests; web end-to-end tests; AI evaluations; acceptance tests AT1 and up |
| Languages | `ar-TN` (Tunisian Arabic, Arabic script, right-to-left), `fr`, `en`. All three ship from day one. |
| ID schemes for screens | Seller app `SC-xx`, buyer checkout `BY-xx`, ops console `OP-xx` |

## 3. File manifest (all planned files, so links are valid)

**00-product/**
`00-documentation-guide.md` (this file), `01-vision-and-brand.md`, `02-moscow-scope.md`, `03-team-and-work-split.md`, `04-roadmap-and-phases.md`, `05-smartbiz-coverage-matrix.md`

**01-business-logic/**
`00-business-rules-catalog.md`, `01-domain-glossary.md`, `02-escrow-and-order-lifecycle.md`, `03-fees-fx-and-limits.md`, `04-wallet-and-ledger-rules.md`, `05-cards.md`, `06-disputes-refunds-and-chargebacks.md`, `07-kyc-risk-and-fraud.md`, `08-passport-and-scores.md`, `09-ai-agents-behavior.md`, `10-books-inventory-academy-growth.md`, `11-notifications-catalog.md`, `12-payment-link-and-checkout-rules.md`, `13-edge-cases-and-failure-modes.md`, `14-buyer-seller-chat.md`

**02-architecture/**
`01-system-overview.md`, `02-backend-architecture.md`, `03-mobile-architecture.md`, `04-data-model.md`, `05-api-and-events.md`, `06-partner-bank-integration.md`, `07-ai-architecture.md`, `08-security-and-privacy.md`, `09-infrastructure-and-observability.md`, `10-testing-and-quality.md`

**03-design/**
`01-design-principles-and-ux.md`, `02-design-system.md`, `03-information-architecture-and-navigation.md`, `04-screen-catalog.md`, `05-user-flows.md`, `06-i18n-rtl-accessibility-and-voice-ux.md`, `07-content-and-microcopy.md`, `08-buyer-checkout-and-ops-console-design.md`

**04-decisions/**
`README.md` (decision log and open decisions), `ADR-001-product-name-wassla.md`, `ADR-002-mobile-stack-react-native-expo.md`, `ADR-003-buyer-web-checkout-no-install.md`, `ADR-004-modular-monolith.md`, `ADR-005-partner-held-funds-wallet-and-cards.md`, `ADR-006-double-entry-ledger-and-integer-money.md`, `ADR-007-order-state-machine-and-event-log.md`, `ADR-008-idempotency-and-outbox.md`, `ADR-009-partner-adapter-and-sandbox.md`, `ADR-010-ai-agent-guardrails.md`, `ADR-011-darija-speech-strategy.md`, `ADR-012-notification-channels.md`, `ADR-013-offline-first-scope.md`, `ADR-014-i18n-and-rtl-first-class.md`, `ADR-015-data-residency-and-privacy.md`, `ADR-016-scores-separate-and-not-credit-decisions.md`, `ADR-017-monorepo-and-contracts-first.md`, `ADR-018-chargeback-liability.md`, `ADR-019-scope-and-cut-line.md`, `ADR-020-simulation-transparency.md`, `ADR-021-chat-transport-and-build-in-house.md`

**05-risk-compliance/**
`01-regulatory-and-legal-checklist.md`, `02-risk-register.md`

**06-workstreams/**
`00-dependency-map.md`, `p1-money-backlog.md`, `p2-trust-backlog.md`, `p3-experience-backlog.md`, `p4-business-intelligence-backlog.md`

**07-demo-and-pitch/**
`01-demo-script.md`, `02-acceptance-tests.md`, `03-pitch-outline.md`

**08-engineering-spec/** (exact, no-guessing specification; written after the files above)
`00-index-and-reading-order.md`, `01-tech-stack-bill-of-materials.md` (exact versions, verified 2026-12-05; where it differs from section 2 above, the bill of materials wins), `02-protocols-and-wire-formats.md`, `03-database-schema-spec.md`, `04-system-design.md`, `05-infrastructure-spec.md`, `06-accounts-vendors-and-setup-checklist.md`, `07-repo-bootstrap-and-conventions.md`, `08-error-codes-and-enumerations.md`, `09-operational-runbooks.md`, `10-master-project-plan.md`, `11-decision-closure-register.md`
