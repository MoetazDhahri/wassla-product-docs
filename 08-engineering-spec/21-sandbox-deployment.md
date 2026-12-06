# Sandbox deployment (P2-018)

**Owner:** P2 Trust & Platform. **Status:** workflow and health/rollback contract
implemented; the provider hooks are injected as repository secrets.

## Flow

1. A merge to `main` builds an immutable artifact (`pnpm build`) and uploads
   `apps/api/dist`, `apps/checkout-web/dist` and `apps/ops-console/dist`.
2. The deploy job calls `SANDBOX_DEPLOY_HOOK` with the commit and artifact ref.
3. It polls `/v1/meta/health` and `/v1/meta/environment` for up to **15 minutes**.
   The health gate requires `status: "ok"`, `simulation: true` and a clock mode.
4. If the gate fails, it calls `SANDBOX_ROLLBACK_HOOK` and fails the workflow.
   Rollback is an image rollback; migrations are forward-only.
5. The step summary records the deployed commit.

The workflow is gated by the repository variable `SANDBOX_DEPLOY_ENABLED=true`
so ordinary PR CI never calls a provider.

## Required configuration

| Name | Kind | Purpose |
|---|---|---|
| `SANDBOX_DEPLOY_ENABLED` | variable | Enables the workflow |
| `SANDBOX_DEPLOY_HOOK` | secret | Provider deploy endpoint |
| `SANDBOX_ROLLBACK_HOOK` | secret | Provider rollback endpoint |
| `SANDBOX_HEALTH_URL` | variable | `https://sandbox-api.../v1/meta/health` |

## Deployment URLs

| Surface | URL |
|---|---|
| API | `https://sandbox-api.wassla.example` |
| Ops console | `https://sandbox-ops.wassla.example` |
| Buyer checkout | `https://sandbox.wassla.example` |

The final hostnames are created with the provider account (`P2-018` staging).

## Demo phone build

```bash
pnpm --filter @wassla/mobile start
# or scan the Expo QR from the sandbox profile
```

The app reads `EXPO_PUBLIC_API_BASE_URL`, points at the sandbox API and shows the
simulation banner. Demo staff phones are in `P2-053`; OTP `246810`, TOTP secret
`JBSWY3DPEHPK3PXP` (sandbox only).

## Evidence

| Check | Where |
|---|---|
| Deploy window and rollback decision | `scripts/deploy-gate.test.mjs` |
| Health includes the simulation flag | `/v1/meta/environment` |
| Merge-to-main trigger | `.github/workflows/deploy-sandbox.yml` |
| Zero manual steps once enabled | `SANDBOX_DEPLOY_ENABLED=true` + hooks |

The first live deployment is recorded in the job summary after the provider
account is connected.
