# Tech Stack Bill of Materials

Purpose: the exact technology choices, with exact versions, so no one has to guess what to install. Owner: P2 (platform), reviewed by all.
Related: `../00-product/00-documentation-guide.md`, `../02-architecture/02-backend-architecture.md`, `../02-architecture/03-mobile-architecture.md`, `05-infrastructure-spec.md`, `../04-decisions/ADR-002-mobile-stack-react-native-expo.md`, `../04-decisions/ADR-004-modular-monolith.md`.

## 1. How versions were established

All npm versions below were read from the public npm registry on **2026-12-05**. Compatibility facts (engine ranges, peer ranges, Expo's bundled versions) were read from the packages' own metadata on the same day. Nothing in this table is from memory.

| Rule | Detail |
|---|---|
| **Pinning** | The lockfile pins every transitive version. Direct dependencies are written with exact versions (no `^` or `~`), except Expo-managed packages (next rule). |
| **Expo-managed packages** | Anything native or tied to the Expo SDK (React Native, Reanimated, gesture handler, screens, safe-area-context, SVG, FlashList, Sentry RN, all `expo-*` modules) is installed with the Expo installer so the version equals the **Expo SDK 58 bundled version**, not the newest npm version. The bundled values known on 2026-12-05 are listed below. |
| **One React version** | The whole workspace uses **React 19.3.0** (the version Expo SDK 58 bundles). Next.js 16.5.0 accepts React `^19.0.0`. |
| **TypeScript** | **6.0.3**, not 7.0.2. Reason: `typescript-eslint 8.74.0` declares support for TypeScript `>=4.8.4 <6.1.0`, so 7.x is outside the supported range for linting. Revisit when typescript-eslint supports 7.x. |
| **Node.js** | **Node 24 (LTS), 24.3 or newer**, in every environment. Reason: it is inside every tool's engine range (Expo SDK 58 `^22.13 || ^24.3 || ^26 || >=27`; Kysely `>=22`; Vitest 5 `^22.12 || ^24 || >=26`). The registry's newest Node is 26.14.0; we do not use it until LTS status is confirmed `[CONFIRM at bootstrap]`. |
| **Upgrades** | Weekly automated dependency pull requests. Security updates the same day. Major-version bumps need a ticket and a reviewer. Expo SDK upgrades only as a planned task. |
| **Licences** | CI fails a build if a new dependency's licence is not on the allow-list: MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, 0BSD, BlueOak-1.0.0, MPL-2.0 (library use). Anything else needs written approval. |
| **Provenance** | Lockfile committed; installs run with the lockfile frozen in CI; install scripts of dependencies are disabled by default and allow-listed one by one. |

## 2. Toolchain (monorepo)

| Item | Version | Role |
|---|---|---|
| Node.js | 24 LTS (≥ 24.3) | Runtime for API, worker, web build, tooling |
| pnpm | 12.26.0 | Package manager and workspaces |
| Turborepo | 2.11.13 | Task runner and build cache |
| TypeScript | 6.0.3 | Language, strict mode on everywhere |
| ESLint | 10.16.0 | Linting |
| typescript-eslint | 8.74.0 | TypeScript lint rules |
| Prettier | 3.10.2 | Formatting |
| Vitest | 5.1.2 | Unit and integration tests |
| fast-check | 4.11.0 | Property-based tests (money, fees, state machine, ledger) |
| Playwright | 1.65.2 | Web end-to-end tests and PDF rendering (see §6) |
| Maestro CLI | Pinned at bootstrap from the vendor's release page `[CONFIRM version]` | Mobile end-to-end tests. The npm package named `maestro-cli` is **not** the vendor tool; do not install it. |
| Docker | Pinned at bootstrap | Local services and API/worker images |

## 3. Backend (`apps/api`)

| Package | Version | Role |
|---|---|---|
| @nestjs/core, @nestjs/common, @nestjs/platform-express | 12.6.3 | Framework, Express adapter |
| @nestjs/cli | 12.0.15 | Build and scaffolding |
| rxjs, reflect-metadata | as required by Nest 12 peer ranges (rxjs `^7.1.0`, reflect-metadata `^0.1.12 || ^0.2.0`) | Nest peers |
| express-openapi-validator | 5.6.2 | Validates every request and response against the OpenAPI file at runtime, so the contract is enforced, not just documented |
| openapi-typescript | 7.13.0 | Generates TypeScript types from the OpenAPI file (server and clients) |
| zod | 4.6.7 | Validation of internal data (domain inputs, queue payloads, config) |
| kysely | 0.29.9 | Typed SQL query builder (no ORM; the ledger needs exact SQL) |
| kysely-codegen | 0.20.0 | Generates database types from the live schema |
| pg | 8.23.1 | PostgreSQL driver |
| node-pg-migrate | 9.0.1 | SQL migrations (plain SQL files, forward-only in production) |
| bullmq | 6.7.12 | Queues, delayed jobs, repeatable jobs (timers) |
| ioredis | 6.1.1 | Redis client for BullMQ, rate limits, short caches |
| pino | 10.4.0 | Structured logging |
| nestjs-pino | 5.3.2 | Nest integration for pino, with request IDs |
| helmet | 8.3.0 | Security headers |
| jose | 6.3.0 | JWT signing and verification, JWKS |
| libphonenumber-js | 1.13.18 | Phone number parsing and validation (E.164) |
| otpauth | 9.6.0 | TOTP codes for ops console multi-factor authentication |
| decimal.js | 10.6.0 | Only for exchange-rate arithmetic; money amounts stay integers |
| ulid | 3.0.2 | Sortable identifiers for public IDs |
| uuid | 14.0.3 | UUIDs where a standard UUID is required (idempotency keys from clients) |
| @aws-sdk/client-s3 | 3.1185.0 | S3-compatible object storage (works with both S3 and R2) |
| @opentelemetry/sdk-node | 0.302.0 | Traces and metrics |
| @anthropic-ai/sdk | 1.17.0 | Calls to Claude models (agents, parsing) |
| qrcode | Latest at bootstrap, then pinned `[record at bootstrap]` | QR codes for links and Passport verification |

## 4. Mobile (`apps/mobile`) — Expo SDK 58

Install Expo first: **expo 58.1.1**. Everything below is then installed with the Expo installer so versions match the SDK.

| Package | Version | Source of version |
|---|---|---|
| expo | 58.1.1 | npm |
| react-native | 0.88.1 | Expo SDK 58 bundle |
| react, react-dom | 19.3.0 | Expo SDK 58 bundle |
| expo-router | ~58.0.34 | Expo SDK 58 bundle |
| react-native-reanimated | 4.7.1 | Expo SDK 58 bundle |
| react-native-gesture-handler | ~3.3.0 | Expo SDK 58 bundle |
| react-native-screens | ~4.30.1 | Expo SDK 58 bundle |
| react-native-safe-area-context | ~5.11.1 | Expo SDK 58 bundle |
| react-native-svg | 15.16.0 | Expo SDK 58 bundle |
| @shopify/flash-list | ~2.3.2 | Expo SDK 58 bundle |
| @sentry/react-native | ~8.28.1 | Expo SDK 58 bundle |
| expo-image, expo-camera, expo-audio, expo-sqlite, expo-secure-store, expo-local-authentication, expo-notifications | 58.x line (registry shows 58.0.x to 58.1.x); the installer picks the exact versions | Expo SDK 58 |
| @tanstack/react-query | 5.108.5 | npm |
| zustand | 5.1.0 | npm |
| i18next | 27.2.11 | npm |
| react-i18next | 18.0.3 | npm |
| react-hook-form | 7.92.0 | npm |
| @hookform/resolvers | Latest at bootstrap, then pinned `[record at bootstrap]` | npm |
| zod | 4.6.7 | npm |
| openapi-fetch | 0.17.0 | npm (typed client over the generated OpenAPI types) |

Mobile build and release: **EAS Build** for binaries, **EAS Update** for over-the-air JavaScript updates, **Expo Push Service** for push delivery (it wraps Android and Apple push). Android is the primary target; iOS is supported.

Not used on mobile: a global state library beyond Zustand, an ORM, a UI kit. The UI is built from `packages/ui` and `packages/design-tokens`.

## 5. Web apps (`apps/checkout-web`, `apps/ops-console`)

| Package | Version | Role |
|---|---|---|
| next | 16.5.0 | Framework (server rendering for link previews) |
| react, react-dom | 19.3.0 | Same as mobile |
| tailwindcss | 4.3.5 | Styling driven by design tokens |
| @tanstack/react-query | 5.108.5 | Data fetching |
| @tanstack/react-table | 9.3.1 | Tables in the ops console |
| react-hook-form + zod | 7.92.0 + 4.6.7 | Forms and validation |
| i18next + react-i18next | 27.2.11 + 18.0.3 | Languages (checkout: ar, fr, en; ops: en, fr) |
| openapi-fetch | 0.17.0 | Typed API client |

## 6. Components that are not npm packages

| Component | Version policy | Role |
|---|---|---|
| PostgreSQL | **Major 17**, latest minor offered by the provider; verify the provider offers it, 18 is acceptable `[CONFIRM at provisioning]` | Primary database |
| Redis-compatible store | **Redis 8** on the sandbox host; **Valkey 8** on AWS. BullMQ requires the eviction policy `noeviction`. | Queues, rate limits, short caches |
| S3-compatible storage | Cloudflare R2 (sandbox, staging) · Amazon S3 (pilot and production) | Documents, photos, PDFs, voice clips |
| Headless Chromium (bundled with Playwright 1.65.2) | Same as Playwright | Renders Passport and invoice PDFs from HTML. **Reason:** the PDFs contain Arabic. `pdf-lib` and `pdfkit` do not perform Arabic text shaping or right-to-left layout, so they would print broken text. Chromium shapes Arabic correctly. |
| OpenTofu | Pinned at bootstrap `[record at bootstrap]` | Infrastructure as code (open-source Terraform-compatible) |
| Prism (`@stoplight/prism-cli` 5.16.0) | 5.16.0 | Mock server generated from the OpenAPI file (used from day 2) |

## 7. External services (roles; setup in `06-accounts-vendors-and-setup-checklist.md`)

| Need | Choice for sandbox and pilot | Note |
|---|---|---|
| Errors and crash reports | Sentry (mobile, web, API) | Scrubbing of personal data on |
| Metrics, traces, logs | Grafana Cloud fed by OpenTelemetry | |
| SMS and WhatsApp | Twilio (SMS and WhatsApp Business) behind our own provider interface | One vendor to start; the interface allows a Tunisian aggregator later |
| Email | Resend (sandbox) · Amazon SES (production) | Behind the same provider interface |
| Push | Expo Push Service | |
| LLM | Z.ai GLM-4.7-Flash (`glm-4.7-flash`) at `https://api.z.ai/api/paas/v4/chat/completions`, free; Anthropic `claude-sonnet-5-5` / `claude-haiku-5-5` kept as fallback | `GLM_API_KEY` from the environment, never in the repo; model IDs are config values |
| Speech to text | Chosen by the benchmark in `../04-decisions/ADR-011-darija-speech-strategy.md` | Provider interface keeps this swappable |
| Text to speech | ElevenLabs `eleven_flash_v2_5`, Yasmine/Adam voice personas | `ELEVENLABS_API_KEY` from the environment; voice IDs are config; see ADR-024 |
| Carrier tracking | Interface with a sandbox implementation in v1. A real aggregator is chosen before the pilot after a one-week comparison on the carriers sellers actually use. | See `11-decision-closure-register.md` |
| Partner bank | Interface with a sandbox implementation | See ADR-009 |
| Source control and CI | GitHub and GitHub Actions | |
| Sandbox hosting | Vercel (web apps) · Railway (API, worker, PostgreSQL, Redis) in an EU region · Cloudflare (DNS, R2, WAF) | |
| Pilot and production hosting | AWS, region Paris (`eu-west-3`) | Switch criteria in `05-infrastructure-spec.md` |

## 8. Alternatives rejected (so the question is not reopened)

| Rejected | Why |
|---|---|
| Prisma, TypeORM, Drizzle as the data layer | The ledger relies on exact SQL, constraints and triggers; a thin typed query builder (Kysely) keeps control without hiding SQL |
| Microservices | Four people; transactional ledger consistency is simpler in one database transaction (`ADR-004`) |
| Flutter, native Swift/Kotlin | One TypeScript codebase across mobile, web and backend for a four-person team (`ADR-002`) |
| `pdf-lib` / `pdfkit` for PDFs | No Arabic shaping or right-to-left support |
| WebSocket or server-sent events for live status | Push plus polling is enough for order status and works on weak networks; revisit if latency becomes a complaint |
| TypeScript 7.x | Outside typescript-eslint's supported range today |
| Node 26 | LTS status not yet confirmed; no benefit we need |
| GraphQL | The contract-first REST approach with OpenAPI is simpler to validate, mock and secure |
| Floating-point money | Never. Integers only (`ADR-006`) |

## 9. Verification step at bootstrap (P2, day 1)

Record, in the repository's `docs/bootstrap-log`, that each of these was checked on the day of install: installed versions equal this table; Expo's doctor check reports no mismatches; Node is 24.3 or newer; PostgreSQL major version offered by the host; the three `[record at bootstrap]` and `[CONFIRM at provisioning]` items are filled in. Any difference from this table is fixed in this file first.

## Open questions

- Confirm Node 26 LTS status (only needed if we want to leave Node 24).
- Maestro CLI version to pin, OpenTofu version to pin, qrcode and @hookform/resolvers versions to pin: filled at bootstrap.
- Whether the chosen managed PostgreSQL provider offers major 17 or 18.
