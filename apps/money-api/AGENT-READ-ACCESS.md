# Agent read access for money data (Khalil / Hadyl)

P4 agents read money data through allow-listed tools, never SQL. This file maps
the money-side tools to the existing P1 read endpoints so the P4 runtime
(`P4-023` tool registry) can call them without adding a new data path.

## Allow-listed reads

| P4 tool | P1 endpoint | Returns |
|---|---|---|
| `read_order` | `GET /v1/orders/{orderId}` | Order state, amounts in minor units, fee/net, timestamps, chargeback status |
| `read_order_events` | `GET /v1/orders/{orderId}/events` | Ordered, hash-chained order events with `evidence_json` |
| `read_wallet` | `GET /v1/sellers/{sellerId}/wallet` | HELD / AVAILABLE / PENDING_OUT / RESERVED / CARD per currency |
| `read_balances` | `GET /v1/sellers/{sellerId}/balances` | Sub-balance amounts in minor units and currency only |
| `read_ledger` | `GET /v1/sellers/{sellerId}/ledger` | Paginated posting lines (`limit`, `cursor`) |
| `read_dispute` | `GET /v1/disputes` | Dispute rows and status |
| `read_chargeback` | `GET /v1/chargebacks` | Chargeback rows, frozen/shortfall amounts, status |
| `read_fee` | `GET /v1/errors` + the fee fields on an order/quote | Fee and net are computed by `computeFee`/`computeNet`, never by the model |

## Rules the P4 runtime must enforce

1. No tool maps to a money-moving route: no release, refund, payout, FX execute,
   card action, chargeback resolve or unfreeze.
2. Reads are scoped to the authenticated seller; a tool never accepts another
   seller ID from model output.
3. Prompts receive IDs, amounts, currency codes and statuses only. No PAN, CVV,
   OTP, RIB, ID number or document bytes.
4. An unknown or denied tool is refused and audited by `P4-023`.
5. The model output is a proposal; a human confirms before any write.

## Not owned by P1 (do not invent endpoints here)

| Tool | Owner |
|---|---|
| `read_books_summary` | P4-013 / P4-037 |
| `read_customer_ledger` | P4-037 |
| `read_document`, `check_quality`, `check_name_consistency` | P2 KYC |
| `read_thread` | P2 chat |
| `read_scores`, `read_indicators` | P4 Passport/scores |
