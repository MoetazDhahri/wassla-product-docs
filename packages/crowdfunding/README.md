# @wassla/crowdfunding

**Purpose:** rewards/pre-order crowdfunding and the internal escrow contract between the campaign creator, the backer and Wassla.
**Owner:** P4 Business core
**Status:** pure domain only. No database, HTTP or partner calls.

## Rules

- A campaign starts as `DRAFT` and must be activated before it accepts pledges.
- A pledge is accepted only before the deadline, for a positive EUR amount.
- At the deadline the campaign becomes `FUNDED` when pledges meet the goal, otherwise `FAILED`.
- A funded campaign releases the net to the creator and the 4% fee to Wassla.
- A failed or cancelled campaign refunds every pledge from escrow.
- The contract records the creator, Wassla and, when supplied, the backer as parties.

## States

| Campaign | Meaning |
|---|---|
| `DRAFT` | Editable, not accepting pledges |
| `ACTIVE` | Accepting pledges until the deadline |
| `FUNDED` | Goal met, waiting for delivery/release |
| `SETTLED` | Escrow released to the creator |
| `FAILED` | Deadline passed below the goal |
| `REFUNDED` | Pledges returned |
| `CANCELLED` | Cancelled before any pledge |

## Tests

```bash
pnpm --filter @wassla/crowdfunding test
```
