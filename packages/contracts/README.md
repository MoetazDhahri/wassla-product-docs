# @wassla/contracts

**Purpose:** a goal-or-refund escrow smart contract for one Wassla rewards campaign.
**Owner:** P4 Business core (rules), P1 Money (token and custody), P2 Trust (keys, audit).
**Status:** draft for review. Tested on an in-memory EVM only. **Not audited, not deployed, no network, no real value.**

## What it does

`contracts/CampaignEscrow.sol` holds the pledges of one campaign.

| Moment | What happens |
|---|---|
| Before the deadline | Backers `pledge` whole cents of a stablecoin. The contract pulls the tokens. |
| Deadline reached, goal missed | The campaign is `Failed`. Every backer can `refund` their full pledge. |
| Deadline reached, goal met | The campaign is `Funded`. The platform has `deliveryWindow` to `approveDelivery`. |
| Delivery approved | Anyone can call `release`: the creator gets the net, the platform gets the fee. |
| Delivery never approved in time | The campaign turns `Failed` on the first `refund` and every backer gets their money back. |
| Before any pledge | The creator can `cancel`. |

The rules are the same as the off-chain ones in `@wassla/crowdfunding` and `@wassla/domain`:
the fee is 4% (`feeBps = 400`) rounded half up to a whole cent, at least 1.00 EUR, never more
than the total. A test checks `settlement()` against `computeFee` for every amount from 0 to
1,500 cents and a set of larger ones, so the two cannot drift apart without a failing test.

## Who can move the money

Nobody, including the platform, can send pledged funds anywhere except:

- the creator and platform shares on `release`, after the platform approved delivery, or
- back to each backer on `refund`, after the campaign failed or the delivery window passed.

The platform's one power is `approveDelivery`, which moves no money. If it never uses it,
backers are refunded. The creator cannot approve their own delivery and cannot pledge.

## What it does not do

- It is **not wired to the app, the API or the ledger.** Real campaigns today are held by the
  partner bank through `money.campaigns` and the ledger (`@wassla/crowdfunding`).
- No dispute or partial refund. Delivery is all or nothing.
- No reward tiers, only a total.
- The platform is a single address. A multisig, a timelock or a staff approval flow is a
  decision for P2, not made here.
- Tokens that keep a cut of each transfer are refused (`UnexpectedTokenBehaviour`).

## Open decisions (need an owner before this goes anywhere near a network)

1. **Does this replace or sit beside the bank hold?** Holding stablecoins is a different
   regulatory position from holding bank money. This needs legal advice for Tunisia and for
   the buyers' countries. Until then the package is code and tests only.
2. **Chain and token.** Which chain, which EUR stablecoin, how backers get it (they have no
   accounts today). The contract assumes 6 decimals (`unit = 10_000` base units per cent).
3. **Who is the platform key,** and what stops one stolen key from freezing every campaign
   (it cannot steal, only withhold approval until the window passes).
4. **Audit.** An independent audit before any mainnet use.
5. **Backers without wallets.** The mobile app has no wallet. Either a custodial flow or this
   stays an internal reference implementation.

## Run

```bash
pnpm --filter @wassla/contracts test
pnpm --filter @wassla/contracts build   # compiles with solc and fails on any warning
```

Tests compile the Solidity with `solc` (JavaScript build) and run it on `@ethereumjs/evm`.
`TestToken.sol` and `FeeOnTransferToken.sol` are test helpers and must never be deployed.
