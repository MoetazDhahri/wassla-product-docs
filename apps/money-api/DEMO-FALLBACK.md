# Demo fallback plan and clips (P1-064)

Live demo order:

1. `GET /v1/orders` — seeded orders.
2. Pay → capture → `PAID_HELD` → wallet shows €0 available.
3. Ship → deliver → confirm → `RELEASED`; wallet shows €76.80.
4. Dispute → partial refund → €57.60 net / €2.40 fee.
5. Payout with OTP → `PENDING_OUT`, then settled.

Fallback order if the live step fails:

1. Show the same result from `GET /v1/orders/:id/events` and `/wallet`.
2. Show the stored snapshot from `npm run demo:snapshot`.
3. Play the recorded clip from the list below.

## Clips to record (each under 30 seconds, simulation banner visible)

| # | Clip | Start | End |
|---|---|---|---|
| 1 | Payment held | checkout pay click | `PAID_HELD` + wallet HELD |
| 2 | Release | confirm click | `RELEASED` + wallet €76.80 |
| 3 | Partial refund | dispute decision | `PARTIALLY_REFUNDED` + €57.60 |
| 4 | Payout | OTP confirm | `PENDING_OUT` then `PAID` |
| 5 | Chargeback | loss | receivable + blocked payout |

Store every clip on two devices and in the shared drive. The video must play
without a network. Clips are not committed to the repository.
