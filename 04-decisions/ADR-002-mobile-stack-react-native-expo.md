# ADR-002: Mobile stack is React Native with Expo and TypeScript

Purpose: record why the seller app is built with React Native, Expo and TypeScript, and how we control the main risk (low-end Android).
Owner: P3
Related: [Mobile architecture](../02-architecture/03-mobile-architecture.md) · [Documentation guide, fixed technical choices](../00-product/00-documentation-guide.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [Testing and quality](../02-architecture/10-testing-and-quality.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

The seller app must be usable on mid- and low-end Android phones first, and on iOS too. It needs right-to-left layouts, camera and audio capture, push notifications, biometric login, secure storage, an offline queue, and quick fixes during a short build. The team is four people. The backend (NestJS) and the buyer checkout (Next.js) are already TypeScript, and `packages/domain` (money type, state machine, fee and FX functions) is meant to be shared.

## Decision

Build `apps/mobile` with **React Native, Expo and TypeScript**, using Expo Router, TanStack Query for server state, Zustand for local state, i18next, SQLite for the offline queue, and secure storage. Use Expo's over-the-air updates for fixes that do not change native code. Treat Android mid- and low-end devices as the primary target and enforce **performance budgets** from the first week.

Proposed budgets `[PROPOSED]`, to be calibrated on one reference low-end Android phone chosen in M0:

| Budget | Target |
|---|---|
| Cold start to usable home screen | 4 seconds or less |
| Time from tapping "Create link" to a shareable link on a normal mobile connection | 3 seconds or less |
| Installed app size | Tracked in CI; fail the build on a sudden jump of 10% or more |
| Screen transitions on the reference phone | No visible stalls on the five main screens |

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **React Native with Expo and TypeScript** (chosen) | One language across mobile, web and backend; shared domain package; over-the-air updates; built-in right-to-left support; large library ecosystem | Performance on low-end Android needs care; native modules outside Expo need a custom build |
| Native Swift and Kotlin | Best raw performance and platform fit | Two code bases; two skill sets; not feasible for a team of four on a short time box |
| Flutter | Strong rendering performance; one code base | A different language (Dart); no sharing of the TypeScript domain package; extra learning cost |
| Progressive web app only | No store review; fastest to ship | Weaker access to biometrics, camera and push on some devices (to be verified); weaker offline story; less trusted feel for a financial app |

## Consequences

**Good**
- P1, P2, P3 and P4 can read and review each other's code; pair review works (P1 with P2, P3 with P4).
- The money type and fee functions are written once and tested once (`ADR-006`).
- Fixes can reach phones without waiting for a store review, subject to store policy `[CONFIRM]`.

**Bad**
- JavaScript bundle size and startup time must be watched constantly.
- Some device features (biometrics, secure storage, audio capture) depend on library maturity; each needs a spike in M0.

**Risks**
- Slow or janky screens on low-end Android hurt trust. Mitigation: budgets in CI, a physical reference phone, list virtualization, no heavy animation (the design brief asks for quiet motion), image compression before upload.
- Right-to-left defects. Mitigation: `ADR-014`, and review every screen in `ar-TN`.
- Over-the-air updates bypass a store review. Mitigation: staged rollout, and an environment check so a sandbox build never receives a production update (`ADR-020`).

## Related rules, features and ADRs

- Features: M-29, M-06, M-26, S-14 (biometric), S-15 (offline queue), S-06 (audio capture).
- Rules: BR-CRD-05 (card details shown only after biometric and OTP), BR-DEM-04 (a link in under 60 seconds).
- ADRs: [ADR-003](ADR-003-buyer-web-checkout-no-install.md), [ADR-013](ADR-013-offline-first-scope.md), [ADR-014](ADR-014-i18n-and-rtl-first-class.md), [ADR-017](ADR-017-monorepo-and-contracts-first.md).

## Review trigger

- The reference low-end phone misses a budget for two weeks in a row and we cannot fix it in the JavaScript layer.
- A required capability (secure audio capture, card widget display, biometrics) cannot be delivered reliably in Expo.
- The app store policy blocks the way we use over-the-air updates.
- User testing shows a clear gap against the native feel that sellers care about.

## Open questions

- Which low-end Android model and Android version is the reference phone?
- Which minimum Android and iOS versions do we support?
- Do we ship the pilot as store apps, or as a test distribution only?
