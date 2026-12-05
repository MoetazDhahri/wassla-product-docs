# ADR-017: Monorepo and contracts-first (OpenAPI before any endpoint)

Purpose: record how the code is organized and why no endpoint exists before it is in the API specification.
Owner: P2
Related: [API and events](../02-architecture/05-api-and-events.md) · [Backend architecture](../02-architecture/02-backend-architecture.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [Testing and quality](../02-architecture/10-testing-and-quality.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Four people build a mobile app, a buyer checkout, an ops console and an API in parallel, all in TypeScript. P3 must start screens on day 2, long before the backend is real. Types for money, order states, fees and FX must be the same everywhere. Mismatched assumptions about a request or a response are the most common source of integration delays.

## Decision

1. **One monorepo** with pnpm workspaces and Turborepo. Apps: `apps/mobile`, `apps/checkout-web`, `apps/ops-console`, `apps/api`. Packages: `packages/domain`, `packages/api-client`, `packages/ui`, `packages/design-tokens`, `packages/config`.
2. **Contracts first.** The OpenAPI 3.1 file is the single contract. A pull request that adds or changes an endpoint changes the specification first. No endpoint is built before it is in the spec (team file, section 3).
3. A **mock server** is generated from the specification. P3 builds against it from day 2.
4. **`packages/api-client`** is generated from the specification and published to the workspace by the end of day 2 (P2 provides it).
5. **Contract tests** check that the real API matches the specification. A CI check detects breaking changes to the specification and fails the build unless the change is flagged as intentional.
6. Shared logic (money type, state machine, fee and FX functions) lives in `packages/domain` and is imported by the API, the mobile app and the checkout, never copied.
7. Any team member may propose a specification change by pull request. The P2 owner reviews within one working day `[PROPOSED]`, to avoid P2 becoming a bottleneck.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Monorepo, contracts first** (chosen) | Parallel work from day 2; shared types; one CI; atomic cross-app changes | Specification discipline needed; larger repository; tooling setup in M0 |
| Separate repositories per app | Clear ownership | Versioning of shared types across repos; slower coordination for four people |
| Monorepo, code first (specification generated from code) | Less specification writing | Front-end teams wait for backend code; the contract changes by accident |
| No formal contract, agree in chat | Zero overhead | Constant mismatch bugs; no mock server; no generated client |

## Consequences

**Good**
- Screens and backend progress without waiting for each other.
- A change of money or state types appears in every app at compile time.
- Documentation of the API is always current.

**Bad**
- Writing the specification first feels slow in the first days.
- The generated client and mock server need maintenance.

**Risks**
- The specification and the real API drift. Mitigation: contract tests in CI.
- P2 becomes a review bottleneck. Mitigation: one-day review target and shared ownership by P1 as reviewer.
- A very large repository slows CI. Mitigation: Turborepo caching and affected-only builds.

## Related rules, features and ADRs

- Rules: BR-SEC-08 (idempotency key header is part of the contract), BR-SEC-09 (signed webhooks).
- Features: M-30, M-28, S-05 (public API).
- ADRs: [ADR-002](ADR-002-mobile-stack-react-native-expo.md), [ADR-004](ADR-004-modular-monolith.md), [ADR-008](ADR-008-idempotency-and-outbox.md).

## Review trigger

- CI time or repository size noticeably hurts daily work.
- Specification reviews take longer than one day more than twice a week.
- A partner or public API user requires versioning that the single specification cannot express.
- The team splits into separate groups that need independent release cycles.

## Open questions

- Which specification linting and breaking-change tools do we adopt?
- Where does the mock server run (locally, shared environment, or both)?
