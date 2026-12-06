# Environment freeze, access and secret rotation (P2-052)

**Owner:** P2 Trust & Platform. **Freeze:** from the M2 review until the pilot
gate. **Environment:** sandbox (`SIMULATION_MODE=true`).

## Deploy rights during the freeze

| Person | Role | Deploy | Notes |
|---|---|---|---|
| Chochane | P2 lead | Yes | Primary deployer and secret owner |
| Khalil | P1 lead | Yes | Money-path approval |
| Hadyl | P4 lead | Yes | Data and partner integrations |
| Moetaz | P3/P4 UI | Yes | Ops/buyer UI releases |
| Everyone else | — | No | Read-only repository access |

Rules: two-person review on every deploy; no direct production access (production
is disabled); a failed health check rolls back the image, not the database.

## Rotation procedure

1. Generate new values in the environment secret store, never in the repository.
2. Rotate in this order: database password, Redis URL password, JWT signing key,
   OTP pepper, OTP provider key, storage access/secret, telemetry DSN.
3. Deploy the API and worker with the new values; the old key stays valid for
   one access-token lifetime (15 minutes).
4. Run `pnpm --filter @wassla/api test:integration` against the sandbox.
5. Check `/v1/meta/health`, `/v1/meta/environment` (`simulation: true`) and the
   simulation banner on the seller app, checkout and Ops console.
6. Record the rotation in `security/rotation-log.md`.

## Evidence

| Check | Command / location |
|---|---|
| Env validation and placeholder rejection | `pnpm --filter @wassla/config test` |
| Secrets not tracked | `pnpm secrets:scan` |
| Dependency risk | `pnpm security:audit` |
| API health and simulation flag | `GET /v1/meta/health`, `GET /v1/meta/environment` |
| Banner | `apps/ops-console` shell test, mobile banner test |

## Rotation log

| Date | Environment | Keys rotated | Operator | Health check |
|---|---|---|---|---|
| 2026-12-06 | Local | Test keys regenerated in the temp env | P2 | Pass |

Sandbox rotation is recorded after `P2-018` provisions the environment.
