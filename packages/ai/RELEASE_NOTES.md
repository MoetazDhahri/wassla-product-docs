# AI release notes

## Demo freeze

| Item | Version |
|---|---|
| Primary model | `glm-4.7-flash` |
| Fallback model | `glm-4.5-flash` |
| Prompt style | v3 |
| Prompt version | v3 |
| Prompt count | 18 across six agents and three locales |
| Freeze manifest | `prompt-freeze.json` |
| Freeze hash check | `pnpm --filter @wassla/ai test` |
| Audit event | `ai.prompt_freeze.verified` from `pnpm --filter @wassla/ai audit-freeze` |

## Change rule

A prompt or model change is a code change. It needs P4 and P2 review, a new
evaluation run, and a version bump. The freeze test fails when the manifest and
the live registry disagree.

## Rollback in under 10 minutes

1. Revert the prompt or model commit: `git revert <commit>`.
2. Restore the previous `prompt-freeze.json` with the same revert.
3. Run `pnpm --filter @wassla/ai test`; the freeze test must pass.
4. Redeploy the API and record the new `ai.prompt_freeze.verified` event.
5. Confirm the model ID in the deployment environment.
6. Write the rollback reason in the decision closure register.

The rollback keeps typed input working because the assistant is optional and
fails closed.
