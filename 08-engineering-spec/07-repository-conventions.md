# Repository Conventions and Platform Foundation

**Purpose:** the operating rules for the Wassla monorepo: layout, commands, branch and PR flow, required checks, environments, secrets and ownership.
**Owner:** P2 Trust & Platform (Chochane)
**Tickets:** `P2-001` monorepo · `P2-002` CI · `P2-003` OpenAPI · `P2-004` mock and client · `P2-005` environments and secrets
**Related:** [ADR-017](../04-decisions/ADR-017-monorepo-and-contracts-first.md) · [Tech stack](01-tech-stack-bill-of-materials.md) · [API and events](../02-architecture/05-api-and-events.md) · [OpenAPI v0](../openapi/README.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md)

---

## 1. Layout

```text
apps/
  api/            NestJS API and worker slot (P2-006, P2-007)
  mobile/         Expo seller app slot (P3-003)
  checkout-web/   Next.js buyer checkout slot (P3-007)
  ops-console/    Next.js internal console slot (P2-016)
packages/
  ai/             AI runtime foundation (P4, already on main)
  api-client/     Typed client generated from OpenAPI (P2-004)
  config/         Shared TypeScript base, env validation (P2-001, P2-005)
  design-tokens/  Design tokens (P3, already on main)
  domain/         Shared domain slot (P1)
  ui/             Shared UI slot (P3)
openapi/
  wassla-v1.yaml  The single API contract (P2-003)
scripts/
  check-*.mjs     CI guards for examples, secrets and import boundaries
```

**Import boundaries:** an app may import packages but never another app. A package never imports an app. `pnpm boundaries:check` fails the build on a violation. This keeps `apps/mobile` from reaching into `apps/api` and lets any app be deployed on its own.

**Generated files:** `packages/api-client/src/schema.d.ts` is generated from the OpenAPI file and committed. Edit the YAML, run `pnpm openapi:generate`, and commit both in the same PR. Design-token `dist/` stays committed for the docs repo; other build output is not.

## 2. Commands

From the repository root, on Node 24.3 or newer:

```bash
pnpm install
pnpm build
```

That is the two-command fresh-clone gate for `P2-001`. The full local gate:

```bash
pnpm check          # lint, format, typecheck, test, build, OpenAPI, secrets, boundaries
pnpm test           # unit tests through Turborepo
pnpm mock           # Prism mock at http://localhost:4010 (paths include /v1)
pnpm openapi:lint   # Redocly validation
pnpm openapi:examples
pnpm openapi:generate
```

Turborepo caches build, typecheck and test results; the second unchanged run is fast. `pnpm install --frozen-lockfile` is mandatory in CI.

## 3. Branches, commits and pull requests

| Item | Rule |
|---|---|
| Branch | `feat/p2-001-...`, `fix/...`, `docs/...`, `chore/...`; one ticket or one coherent slice per branch |
| Commit | Conventional commits: `feat(p2-001): ...`, `fix(p2-004): ...`, `docs(p2-003): ...` |
| PR size | Prefer under 500 changed lines; split a larger ticket before starting |
| Reviewer | The paired owner from the roster (`P1` reviews P2, `P2` reviews P1); never self-merge |
| Contract | OpenAPI changes come first in the PR; P2 reviews within one working day |
| Merge | Squash merge; the PR title becomes the main commit |
| WIP | Two open tickets per person |

## 4. Required checks on `main`

The CI workflow `.github/workflows/ci.yml` runs:

1. install with a frozen lockfile;
2. lint and format check;
3. typecheck;
4. unit tests;
5. build;
6. OpenAPI lint and response-example check;
7. generated-client drift check;
8. secret scan;
9. import-boundary check;
10. dependency review on pull requests when the `ENABLE_DEPENDENCY_REVIEW` repository variable is `true` (high severity fails). The private repository does not have GitHub Advanced Security yet, so the job is skipped until `P2-051` enables it.

A branch administrator enables **branch protection** on `main` with `Verify` as a required status check, one approval, stale-approval dismissal and no direct pushes. This repository file cannot configure GitHub settings; the checklist is recorded here and in the decision closure register.

When the OpenAPI file changes, CI uploads the `wassla-api-client` artifact (dist plus generated schema) for P3 and P4 to consume.

## 5. Environments

Production is **disabled**. `@wassla/config` refuses to start when `ENVIRONMENT=production`; enabling it is a reviewed code change, not a flag.

| Environment | Purpose | Data | Secrets | Deploy |
|---|---|---|---|---|
| `local` | Laptop development | Synthetic | `.env` only, never committed | Developer machine |
| `test` | CI and unit tests | Synthetic, in-memory where possible | CI-injected, ephemeral | CI runner |
| `sandbox` | Shared demo and integration | Synthetic only | Sandbox secret store | Automatic from `main` (P2-018) |
| `staging` | Pre-pilot rehearsal | Synthetic or anonymised | Separate secret store | Manual approval (later) |
| `production` | Not enabled | — | — | Blocked by code |

Each environment has its own database, Redis, JWT signing key, OTP provider key and document bucket. Copy the matching template (`.env.example`, `.env.sandbox.example`, `.env.staging.example`) and fill it from the secret store. Templates contain no usable secret.

### Secret rules

1. `.env` and every `.env.*` file is ignored except `*.example`.
2. A secret scan runs in CI and fails on tracked env files, private keys and known token prefixes.
3. Secrets are injected at deploy time; no secret is baked into an image, a client bundle or the repository.
4. Test fixtures use obviously fake values and never a real provider key.
5. Rotate a secret immediately if it appears in a log, screenshot or commit; deleting the commit is not enough.
6. Operational secrets have an owner and a rotation date in the provider account table.

### Provider accounts and owners

| Provider | Use | Environment | Owner | Rotation |
|---|---|---|---|---|
| GitHub | Source, Actions, packages | all | Moetaz | Per person, 2FA required |
| Twilio | SMS and WhatsApp sandbox | sandbox | P2 (Chochane) | 90 days |
| Resend | Transactional email sandbox | sandbox | P2 (Chochane) | 90 days |
| Sentry | Errors and crash reports | sandbox, staging | P2 (Chochane) | 90 days |
| Grafana Cloud | Metrics, traces, logs | sandbox, staging | P2 (Chochane) | 90 days |
| Anthropic | Model calls for agents | sandbox | P4 (Moetaz/Hajer) | 90 days |
| Cloudflare R2 | Private documents | sandbox | P2 (Chochane) | 90 days |
| Railway | API, worker, PostgreSQL, Redis | sandbox | P2 (Chochane) | Per deploy token |
| Vercel | Checkout and ops web apps | sandbox | P2 (Chochane) | Per project |
| Partner bank sandbox | Payments and payouts | sandbox | P1 (Khalil) | Per partner process |

No real personal data belongs in any environment. The demo is synthetic and every surface says so.

## 6. Test and evidence rules

- Unit tests use Node's test runner or Vitest; a failing test blocks merge.
- The OpenAPI checker requires an example for every documented response, including errors.
- A state-changing operation without `Idempotency-Key` fails the checker.
- Contract tests against the running API arrive with `P2-030`; until then the generated client drift check protects the contract.
- Screens or acceptance evidence go in the PR description or the ticket, not in chat only.

## 7. Ticket evidence for this slice

| Ticket | Acceptance evidence in this PR |
|---|---|
| `P2-001` | pnpm workspace + Turborepo; buildable apps and packages; shared `packages/config`; import-boundary check; `pnpm install` then `pnpm build` |
| `P2-002` | `.github/workflows/ci.yml` with lint, format, typecheck, test, build, OpenAPI and security checks; artifact upload; branch-protection checklist |
| `P2-003` | `openapi/wassla-v1.yaml` OpenAPI 3.1 with conventions, tags, error shape, pagination, idempotency and examples; Redocly validation |
| `P2-004` | `pnpm mock` Prism server; generated `packages/api-client`; client tests; example completeness check; drift check |
| `P2-005` | env schema with start-up refusal; environment templates; secret scan; provider ownership table; production blocked |

## 8. Deliberate limits of this slice

- The app entries are **buildable stubs**, not Expo/Next/Nest applications. Their real frameworks arrive with the owning tickets (`P3-003`, `P3-007`, `P2-006`).
- `P2-007` (PostgreSQL, Redis and queues) is not in this PR. The environment contract for its URLs is already validated.
- Breaking-change detection and the runtime contract test are `P2-030`, after the real API exists.
- The dependency review job is wired but opt-in: it needs GitHub Advanced Security plus the `ENABLE_DEPENDENCY_REVIEW` repository variable. The broader dependency and secret scanning ticket is `P2-051`.
- The AI/backend packages already on `main` (`ai`, `agents`, `voice`, `bill-payments-sim`) and `design-tokens` predate the shared ESLint/Prettier config. They are excluded from the style checks so this foundation PR does not mix a repository-wide reformat into feature work; their tests still run through Turborepo. A later formatter-only PR adopts them.

## Open questions

1. Which GitHub team slug owns the branch-protection bypass list?
2. Who is the named backup for the sandbox provider accounts when P2 is unavailable?
3. Does the team accept buildable stubs in `apps/` before the real frameworks land, or should each app be created only with its owning ticket?
4. Should the generated client artifact be published to a package registry or only uploaded from CI?
