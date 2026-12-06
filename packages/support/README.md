# @wassla/support

Help requests and the Ops ticket inbox. **Owner:** P2 Trust & Platform (`P2-047`).

- `SupportTicketService.create()` stores the user, language, screen or order,
  subject and first message.
- The text filter (`findSensitiveData`) rejects card, bank or long document
  numbers with `422 sensitive_data`.
- `replyAsUser()` is owner-only; `replyAsOps()` and `close()` are Ops actions;
  every reply/close is audited.
- The notifier port tells the user about an Ops reply or closure; delivery is
  owned by the notifications module.
- `listOpen()` feeds the Ops inbox; `listForUser()` is the seller's own list.

## Test

```bash
pnpm --filter @wassla/support test
pnpm --filter @wassla/support test:integration
```
