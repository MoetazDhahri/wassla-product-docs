# Backend acceptance dry run (P1-061)

This is the backend/API dry run. The phone and ops-console runs still need the
P3 clients and a device; the table below is the evidence the money service can
produce today.

Run:

```bash
npm test
```

| AT | Scenario | Automated evidence |
|---|---|---|
| AT2 | Buyer pays; money is held | `order-service.test.ts` → happy path; `server.test.ts` HTTP flow |
| AT3 | Payout of held funds is refused | `money still held cannot be paid out…` |
| AT4 | Release pays €76.80 and books €3.20 | happy path + ledger fixtures |
| AT5 | Full refund returns €80 and books no fee | full-refund service + HTTP tests |
| AT6 | Timers auto-cancel / auto-release | 10-day cancel and 5-day confirm tests |
| AT12 | Fee and net are exact | 16 fee fixtures + property tests |
| AT14 | Withdrawal below €5 is refused | payout minimum test |
| AT16 | FX quote expires after 30 seconds | wallet quote-expiry test |
| AT18 | Card authorization declines correctly | card limit/freeze/insufficient tests |
| AT19 | Card settlement feeds the event stream | `card.spend.settled` test |
| AT23 | Chargeback shortfall becomes a receivable | chargeback loss/recovery test |
| AT24 | Double-tap payout is idempotent | 50 parallel payout requests, one payout |
| AT25 | Reconciliation mismatch freezes withdrawals | reconciliation + payout freeze test |

## What still requires a human/device

1. Run AT2–AT6, AT12–AT16, AT18, AT19, AT23–AT25 on the real phone and ops
   console.
2. Check the simulation banner and accelerated clock on screen.
3. Capture three consecutive green runs per test.
4. Record defects with an owner and rerun after fixes.
5. Reconcile the ledger at the end of each run.

The backend dry run is green; the UI/device run is the remaining part.
