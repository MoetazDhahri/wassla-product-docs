# Ops chargeback queue (P2-039)

**Owner:** P2 Trust & Platform. **Dependencies:** P1-046/P1-047 supply the
chargeback and receivable records through the `ChargebackSource` port.

## Queue

- Rows show the order, seller, amount, status and response due date.
- Opening a row (`disputes:read`) is audited as `ops.chargeback.viewed`; loading
  the queue is audited as `ops.chargeback.queue_viewed`.

## Case view

- Order, amount, status, received and response-due dates.
- The **buyer confirmation log** is the attached evidence pack: buyer, courier
  and system events in time order.
- The **seller receivable** shows the balance and whether withdrawals are
  blocked (`BR-CHB-03`), with the block reason.

## Evidence export

`exportEvidencePack()` returns a `text/plain` pack with the order, amount,
receivable, block state and confirmation log; the export is audited as
`ops.chargeback.evidence_exported`. The HTTP route can stream the returned body
with the given filename.

## Tests

`apps/ops-console/test/unit/chargebacks.test.ts` covers the queue, the case view
with the log and blocked withdrawal state, and the export plus its audit trail.
