# Disputes

**Owner:** P2 Trust & Platform. **Tickets:** `P2-023`, `P2-035`.

## Open a dispute (`P2-023`)

`DisputeService.open()` accepts only an order in `SHIPPED` or
`DELIVERED_PENDING`, inserts the dispute and moves the order to `DISPUTED` in
one transaction (`OrderService.markDisputed`, T-22). Reason, free text, time and
buyer contact are stored; `dispute.opened` is audited without the text.

## Evidence and the seller window (`P2-035`)

- Opening sets `response_due_at = opened_at + 72 hours`. With the accelerated
  clock, 72 simulated hours are 72 real hours of the injected clock.
- `addEvidence()` lets both sides add a note and up to 10 file ids until the
  dispute is decided. A seller entry stamps `seller_responded_at`.
- `markNoResponse()` sets `seller_no_response_at` for sellers past the deadline
  with no response, is safe to run repeatedly, and audits
  `dispute.seller.no_response`.
- `DisputeNotifier.disputeOpened()` carries the seller, order and due date; the
  notifications module owns delivery.

## Tests

```bash
pnpm --filter @wassla/api exec vitest run test/integration/disputes.test.ts
```

## Appeals (`P2-037`)

- One appeal per side (`BUYER`/`SELLER`) within 48 hours of `decided_at`.
- `requestAppeal()` refuses a second appeal by the same side and a late one.
- `assignAppeal()` refuses the first decider; the `assertDifferentReviewer`
  rule returns 403 for the same reviewer.
- `dispute.appeal.requested` and `dispute.appeal.assigned` are audited.
## Review and blocking (`P2-038`)

- `sellerMetrics()` counts total orders and lost disputes (`FULL_REFUND` or
  `PARTIAL_REFUND`). Review starts at 3 lost disputes or above 10% over more
  than 10 orders (`BR-DSP-05`).
- `startSellerReview()` writes an OPEN `risk.cases` row and audits
  `seller.review.started`.
- `buyerMetrics()` counts decided `NOT_RECEIVED` disputes with a `RELEASE`
  outcome for the same contact; `blockBuyer()` needs 3 (`BR-DSP-06`), writes a
  BLOCKED risk case and audits `buyer.blocked`.
- `sellerReputationDelta()` is `-lostDisputes` (`BR-REP-02`); the plain-language
  explanations are used by the seller/buyer messages.
