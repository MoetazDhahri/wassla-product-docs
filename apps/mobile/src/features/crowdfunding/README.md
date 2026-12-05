# Crowdfunding screens

Seller: campaigns list, create, detail (progress, share link, open, cancel, declare delivery) and
campaign terms. Public (no account, buyer style, `/c/[slug]`): campaign page, pledge sheet and
pledge status. Contract: `openapi/proposals/payments-and-crowdfunding.yaml`.

## The terms view is not the smart contract

`CampaignContractScreen` explains the goal-or-refund rules in plain words and shows the terms saved
for the campaign from `GET /v1/campaigns/{id}/contract`. It does **not** talk to
`packages/contracts` (`CampaignEscrow.sol`). That contract is a draft, tested only on an in-memory
EVM, not audited, not deployed, and not wired to the app, the API or the ledger. Real pledges are
held by the partner bank. The screen says this to the seller.

## Contract gaps (shown honestly, nothing invented)

- No `slug` or `share_url` on a campaign: the public route `/c/[slug]` takes the campaign id and the
  share link is built from `EXPO_PUBLIC_WEB_URL` or the page origin.
- No cover photo field on `CreateCampaignRequest` or `Campaign`: the photo is uploaded with purpose
  `campaign_cover` but cannot be linked, and the screen says pages do not show it yet.
- No reward units on a campaign: units are chosen per pledge (`reward_units`).
- `createPledge` takes `return_url` before the pledge id and token exist, so the partner cannot send
  the backer back to a pledge page. The backer sees the status only from the emailed link
  (`?pledge=&t=`) or while the token is still in memory. Fix: server appends the id, or accepts a
  `{pledge_id}` placeholder.
- No "delivery declared" flag on `Campaign` or `EscrowContract`: after a reload the seller cannot see
  that delivery was already declared.
- No list filter on state is used; the backers list (`/pledges`) is not shown yet.
- Open decisions that touch these screens: 2 (backers without an account: the backer token),
  3 (`AWAITING_PAYMENT`: the status page waits and says "do not pay again"), 4 (who approves
  delivery: the seller only declares), 5 (one reward, no tiers), 6 (EUR only), 7 (cover photo).
