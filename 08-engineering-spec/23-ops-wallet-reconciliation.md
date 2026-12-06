# Ops wallet and reconciliation (P2-044)

**Owner:** P2 Trust & Platform. **Dependency:** the P1-044 statement/reconciliation
job supplies the results through the `ReconciliationSource` port.

## View

- `OpsWalletService.view()` requires `sellers:read`, so support, ops and compliance
  can read it; it audits `ops.wallet.viewed`.
- Each mismatch shows the account, amount, currency, date and state.
- Frozen withdrawal accounts show the account, the freeze date and the reason.
- Support roles get a read-only page with no unfreeze form.

## Unfreezing

1. An **admin** requests an unfreeze with a reason of at least 10 characters; the
   request is audited as `wallet.unfreeze.requested`.
2. A **second, different admin** approves it; approval is audited as
   `wallet.unfreeze.approved` and only then does the source unfreeze the account.
3. The same admin cannot approve their own request, and a second open request for
   the same account is refused (`409`).

The `ReconciliationSource` port is implemented by the P1-044 adapter; the view has
no write path other than the approved unfreeze.

## Tests

`apps/ops-console/test/unit/wallet.test.ts` covers the read-only support view, the
admin/reason/second-approver rules, the unfreeze call and the two audit actions.
