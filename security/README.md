# Security scanning

**Owner:** P2 Trust & Platform (`P2-051`). **Last reviewed:** 2026-12-06.

| Control | Where | Failure behaviour |
|---|---|---|
| Secret patterns | `scripts/check-secrets.mjs`, run by `pnpm check` and CI | Any tracked `.env` or known key pattern fails the build |
| Dependency audit | `scripts/check-audit.mjs`, run by the Verify job | Any high/critical advisory without an active exception fails the build |
| Policy tests | `scripts/audit-policy.test.mjs` | An expired exception or missing owner fails the build |
| Update PRs | `.github/dependabot.yml` | Weekly npm and GitHub Actions PRs with the `dependencies`/`security` labels |
| GitHub dependency review | `.github/workflows/ci.yml` (`ENABLE_DEPENDENCY_REVIEW`) | Opt-in until GHAS is enabled |

## Exceptions

`security/audit-exceptions.json` holds the only allowed exceptions. Each entry
must have:

- `id`: the GitHub advisory id;
- `module`: the affected package;
- `owner`: the person or workstream accountable;
- `reason`: why the risk is acceptable;
- `expires_at`: the date after which the exception fails.

Expired entries fail even if the advisory no longer appears, so the list cannot
rot silently. Results are visible in the pull-request CI log and in Dependabot
alerts for everyone with repository access.
