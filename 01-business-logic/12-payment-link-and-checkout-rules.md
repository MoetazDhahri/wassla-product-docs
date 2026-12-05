# Payment Link and Checkout Rules

**Purpose:** define how a seller creates and shares a payment link, what the buyer sees and enters, how the payment session behaves, which failures block a checkout, and what the buyer can do after paying, so that the web checkout and the mobile link screens agree.
**Owner:** P3 (Experience)
**Features:** M-05 (create link), M-06 (share link), M-07 (checkout), M-08 (card payment), M-09 (escrow), M-12 (buyer actions), M-15 (currency)
**Related:** [Rules catalog](./00-business-rules-catalog.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Disputes](./06-disputes-refunds-and-chargebacks.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Notifications](./11-notifications-catalog.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [Buyer checkout design](../03-design/08-buyer-checkout-and-ops-console-design.md) · [Content and microcopy](../03-design/07-content-and-microcopy.md) · [Buyer web checkout](../04-decisions/ADR-003-buyer-web-checkout-no-install.md)

---

> **Status:** fields and flows follow the existing screens and rules. Values marked `[PROPOSED]` need agreement. The payment session, error mapping and rate limits are `[CONFIRM]` with the partner. The buyer never installs an app and never creates an account.

## 1. Scope

| In scope | Out of scope |
|---|---|
| One seller, one product per link | A cart with multiple products |
| Fixed price in EUR, shipping to France, Italy or Germany | Auctions, subscriptions, deposits, part-payments |
| Buyer pays by card on the partner's hosted page | Cash on delivery, bank transfer at checkout |
| Single-use and quantity-limited links | Marketplace search or discovery |
| Refunds to the original card | Store credit or wallet refunds for buyers |
| Three languages: Darija, French, English | More languages before launch |

The buyer sees the total in EUR. The seller may receive EUR or TND; that conversion is a seller-side setting and never changes the buyer's price (`BR-FX-02`).

## 2. Link creation

### 2.1 Fields

| Field | Required | Rule |
|---|---|---|
| Product name | Yes | 3 to 80 characters; plain text; no links |
| Photo | No | One to five images; 10 MB each; stripped metadata; first is the cover |
| Description | No | Up to 500 characters |
| Price | Yes | EUR, positive, two decimals, at least €1.00 `[PROPOSED]` and at most the seller's per-order limit (`BR-KYC-04`) |
| Quantity or stock | Yes | 1 to 999; 1 means single-use (`BR-ORD-13`) |
| Shipping cost | Yes | EUR, zero or positive; shown separately to the buyer |
| Destination countries | Yes | At least one of France, Italy, Germany (`BR-ORD-12`) |
| Expiry | Yes | Default 7 days; minimum 1 day; maximum 30 days `[PROPOSED]` |
| Policy text | No | Up to 300 characters; shown on the link page; cannot override consumer law |
| Receive currency | Yes | EUR or TND; default EUR; does not affect the buyer |
| Draft saving | n/a | A draft is private and never payable |

The API computes the buyer total as `price × quantity + shipping` in integer cents (`BR-ORD-10`). The seller's fee is computed by the fee service and shown only to the seller (`BR-FEE-01` to `BR-FEE-04`, `BR-FEE-08`). The seller screen shows "Buyer pays" and "You receive" side by side; the buyer screen shows only the total.

### 2.2 Validation before save

1. Price and shipping are valid positive minor units.
2. Quantity is an integer in range.
3. Countries are in the allowed list.
4. The product is not in a prohibited group (`BR-GDS-02`).
5. The seller's level allows a shareable link; L0 may draft but not share (screen catalog rule; the catalog's `BR-LNK` family covers linked accounts, so this file does not restate it as `BR-LNK-01`).
6. The order total is within the seller's per-order limit at creation (CP-1).
7. The expiry is in the future and within the maximum.
8. The image type is allowed and the file passes the malware check.

A failed check names the field, not the person.

### 2.3 Link identity and states

| Property | Rule |
|---|---|
| Public ID | Unguessable, at least 128 bits of randomness; not sequential |
| Slug | Optional readable part for sharing; never the only identifier |
| States | `DRAFT`, `ACTIVE`, `PAUSED`, `EXPIRED`, `DISABLED` |
| Activation | A draft becomes active when the seller confirms and the level allows sharing |
| Pause | Seller pauses; new checkouts blocked; open orders continue |
| Expiry | Automatic at the expiry timestamp; open payment attempts are handled in section 7 |
| Disable | Ops may disable for prohibited goods, fraud or a legal request |
| Version | Every edit creates a version; the buyer always sees the version at checkout start |
| Edit lock | A link cannot be edited while a payment on it is in progress (proposed `BR-LNK-02` in the screen catalog; this file uses `BR-CHK-05` to avoid the ID collision) |
| Reuse | A link with quantity above 1 may be paid more than once until stock or expiry ends; each successful payment is one order (`BR-ORD-13`) |

Deep links, QR codes and share text all point to the same public URL. Changing the slug keeps redirects from the old slug for 30 days `[PROPOSED]`. Deleting a link is not offered; pause and expiry are the safe actions.

### 2.4 Share assets (SC-12)

- WhatsApp share text: product, total, one sentence of protection, the link.
- QR code: generated locally, downloadable, no third-party tracking.
- Preview as buyer: opens the real checkout page in read-only mode; no payment button in preview.
- An L0 seller sees sharing locked with the reason and a button to verification.

## 3. Checkout flow (BY-01 to BY-09)

| Step | Screen | What happens | Server checks |
|---|---|---|---|
| 1 | BY-01 Link page | Seller trust card, product, total, countries, policy, protection explainer, expiry | Link exists, is active, not expired, country served, stock above zero |
| 2 | BY-02 Delivery details | Email, full name, phone optional, street, postal code, city, country, terms checkbox | Email format, required fields, country served, link still active |
| 3 | BY-03 Pay hand-off | Final review, total, partner name, "card details never reach Wassla", 30-minute note | Link version unchanged, stock still available, total unchanged, no duplicate attempt |
| 4 | BY-04 Processing and return | Redirect to the partner hosted page, then back: confirming, paid, not completed, unknown | Payment session state; never trust the return URL alone |
| 5 | BY-05 Receipt and tracking | Order number, status, timeline, tracking, deadlines, receipt, actions | Private buyer token, order exists, status visible |
| 6 | BY-06 Confirm arrival | "Yes, it arrived" with a confirmation step; "I have a problem" | Order is `SHIPPED` or delivery declared; window open |
| 7 | BY-07 Report a problem | Reason, description, photos where required, next steps | Order exists, dispute window open, no duplicate dispute |
| 8 | BY-08 Expired or unavailable | Reason in words, ask the seller for a new link | Link state |
| 9 | BY-09 Error | What happened, what it means for the money, what to do, reference | Error classification |

The buyer may refresh or return to any step; the delivery details are restored from the checkout session for 30 minutes. The terms checkbox is never pre-checked. The buyer can change the country only to another served country; changing it re-runs the checks.

## 4. Buyer identity and data

| Field | Collected | Shown to seller | Purpose |
|---|---|---|---|
| Email | Yes | No | Receipt, tracking, confirmation and dispute links |
| Full name | Yes | First name only before shipping; full name for the delivery label | Delivery and dispute identity |
| Phone | Optional | No | Carrier contact if the buyer provides it |
| Street, postal code, city | Yes | Yes, after payment | Delivery |
| Country | Yes | Yes | Delivery and legal rules |
| IP and user agent | Yes, truncated | No | Fraud and security |
| Card data | Never touches Wassla | No | The partner hosted page handles it |

A buyer who has paid gets a private tokenised link by email. The token is scoped to that order, expires after 90 days `[PROPOSED]`, can be re-sent to the same email, and does not reveal other orders. The seller never sees the buyer's email or phone.

## 5. Checkout guards and error mapping

| Guard | When | Buyer sees | Seller sees | Code |
|---|---|---|---|---|
| Link not found | Any step | "This link is not available" | n/a | `LINK_NOT_FOUND` |
| Link paused | BY-01 | "This link is paused. Ask the seller for a new one." | In-app note | `LINK_PAUSED` |
| Link expired | BY-01 | "This link expired on <date>." | `NT-O02` | `LINK_EXPIRED` |
| Sold out | BY-01, BY-03 | "This item is no longer available." | Stock alert | `OUT_OF_STOCK` |
| Country not served | BY-01, BY-02 | "This seller does not ship to <country> yet." | n/a | `COUNTRY_NOT_SERVED` |
| Per-order limit | BY-03 | Neutral "We cannot process your payment." | `NT-LM02` | `LIMIT_ORDER` |
| Monthly limit | BY-03 | Neutral "We cannot process your payment." | `NT-LM02` | `LIMIT_MONTH` |
| Seller not verified enough | BY-01 or BY-03 | Link unavailable or neutral block | Verification prompt | `SELLER_NOT_ELIGIBLE` |
| Prohibited goods | BY-01 | Link disabled | Takedown notice | `PROHIBITED_GOODS` |
| Risk block | BY-03 | Neutral "We cannot process your payment." | Generic order note, no reason | `RISK_BLOCKED` |
| Duplicate attempt | BY-03 | Return to the existing payment session, do not charge twice | n/a | `DUPLICATE_ATTEMPT` |
| Partner unavailable | BY-03 | "Payments are temporarily unavailable. Nothing was charged." | Ops alert | `PARTNER_UNAVAILABLE` |
| Session expired | BY-04 | "This payment session expired. Start again." | n/a | `SESSION_EXPIRED` |
| Unknown result | BY-04 | "We are checking. Do not pay again." plus reference | Ops alert if unresolved | `PAYMENT_UNKNOWN` |

`NT-D14` is the neutral buyer message for any block that must not reveal its cause. The seller always gets a specific message when the cause is on the seller's side (limit, verification, stock).

## 6. Payment session

1. BY-03 asks the API to create a payment session for the link version, quantity, buyer details and total.
2. The API creates an idempotent attempt keyed by `link_id + buyer_email + idempotency_key` (`BR-SEC-08`) and returns the partner redirect.
3. The session expires after 30 minutes (`BR-ORD-02`). An expired session cannot be paid; the buyer starts again.
4. The partner's return URL is informational only. The order becomes paid when the partner webhook or the reconciler confirms capture.
5. If the buyer closes the browser after paying, the order still exists and the email arrives. "Do not pay again" is shown on an unknown result.
6. A second attempt while the first is pending is refused with `DUPLICATE_ATTEMPT` and returns the same session.
7. The partner handles 3-D Secure on its hosted page; Wassla never sees card data.
8. If the partner captures a different amount from the authorised one, the order follows the clearing rule in the escrow file, and the buyer is told the final amount in the receipt.

## 7. Expiry, stock and race conditions

| Case | Behaviour |
|---|---|
| Link expires during BY-02 | Payment attempt is refused at BY-03 with `LINK_EXPIRED`; no charge |
| Link expires during the partner page | The attempt may still capture; if it does, the order is created normally and the seller is told; if not, no order |
| Last unit paid by someone else | The next attempt fails `OUT_OF_STOCK`; the winner's order stands |
| Seller pauses during payment | Current attempt completes; new attempts blocked |
| Seller edits price during payment | Edit lock blocks the edit; if the edit happened before the attempt, the version check refuses the stale total |
| Buyer refreshes and resubmits | Idempotency returns the same attempt, not a second order |
| Buyer pays twice from two tabs | One attempt wins; the other is refused or refunded per the partner's duplicate rule `[CONFIRM]` |
| Seller disables the link with open orders | Open orders continue to delivery and dispute; the buyer is not stranded |

## 8. After payment: buyer actions

| Action | When | Effect |
|---|---|---|
| View receipt | Immediately | Read-only receipt and order page |
| Email me this page | Any time | Re-sends the private link to the same email |
| It arrived | After shipment or delivery declaration | Confirmation; release follows `BR-ORD-08` |
| I have a problem | After payment, before release | Opens a dispute; release frozen |
| Cancel order | Unshipped after the 5-day shipping deadline (`BR-ORD-14` proposed) | Cancellation and refund follow the escrow file |
| Report a lost link | Any time | Re-send to the same email only |
| Download receipt | Any time | PDF with the fee not shown; buyer sees total only |

The buyer cannot change the delivery address after payment; they contact the seller in the chat or open a dispute. The buyer cannot change the payment card; a refund goes to the original card.

## 9. Policies, prohibited goods and takedown

1. The seller's policy is displayed, but it cannot remove a consumer right that the law gives the buyer `[CONFIRM]`.
2. Prohibited groups follow `BR-GDS-01` and `BR-GDS-02`: weapons, counterfeit goods, protected wildlife, medicines, adult content, gambling, crypto, cash-like instruments, and anything the partner prohibits.
3. A buyer or a third party can report a link from the footer. The report creates an Ops case, not an automatic takedown.
4. Ops may pause or disable a link. Disabling blocks new payments and notifies the seller with the reason and the appeal path.
5. Open orders on a disabled link are honoured unless the goods are illegal; then Ops refunds and closes them.
6. The seller cannot ask for payment outside the link. A chat message that does is flagged (`BR-CHT` rules) and the buyer sees a warning in the chat.

## 10. Language, accessibility and performance

- Three languages on every buyer screen; the language switcher is visible on BY-01 and preserved through the flow.
- Arabic renders RTL; numbers stay Western Arabic numerals; the total is always visible and sticky.
- WCAG 2.2 AA target: keyboard reachable, focus visible, labels tied to inputs, error text in words, 200% text without loss, contrast at least 4.5:1.
- No third-party advertising or tracking scripts on the checkout.
- First paint server-rendered; the page is usable from 360 px; performance follows `BR-NFR-05`.
- The sandbox banner and the word "Simulation" are visible on every step; the partner is named "Simulated bank".

## 11. Acceptance checks

| # | Check |
|---|---|
| 1 | A link with quantity 1 cannot be paid twice |
| 2 | A link cannot be edited while a payment is in progress |
| 3 | The buyer total equals price × quantity + shipping, in cents |
| 4 | The buyer never sees the fee |
| 5 | A blocked checkout shows `NT-D14` and never the reason |
| 6 | A second submit with the same idempotency key creates no second order |
| 7 | A paid order exists even if the buyer closes the browser before returning |
| 8 | An expired link cannot be paid and shows the expiry date |
| 9 | A sold-out link fails at BY-01 and BY-03 |
| 10 | The buyer's email is not shown to the seller |
| 11 | The checkout renders in the three languages and RTL without layout break |
| 12 | No card field exists on any Wassla domain |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-CHK-01 | A link is identified by an unguessable ID of at least 128 bits; a readable slug is optional | 128 bits | Prevents enumeration |
| BR-CHK-02 | Link expiry defaults to 7 days and is capped at 30 days | 7 / 30 days | Matches the screen default and limits stale stock |
| BR-CHK-03 | A payment session expires after 30 minutes and is idempotent | 30 minutes | Complements `BR-ORD-02` and `BR-SEC-08` |
| BR-CHK-04 | The buyer total is `price × quantity + shipping`; the buyer never sees the platform fee | Rule | Matches `BR-ORD-10` and the checkout design |
| BR-CHK-05 | A link cannot be edited while a payment on it is in progress | Rule | Replaces the conflicting `BR-LNK-02` proposal in the screen catalog |
| BR-CHK-06 | The return URL is never proof of payment; only the partner capture event is | Rule | Prevents fake paid states |
| BR-CHK-07 | A buyer block that must not reveal its cause uses `NT-D14` with neutral wording | Rule | Matches `BR-NTF-10` |
| BR-CHK-08 | The private buyer link is scoped to one order, expires after 90 days, and can only be re-sent to the same email | 90 days | Data minimisation and safe recovery |
| BR-CHK-09 | The seller never sees the buyer's email or phone | Rule | Privacy by design |
| BR-CHK-10 | No third-party advertising or tracking script runs on the checkout | Rule | Trust and data minimisation |
| BR-CHK-11 | Ops may disable a link for prohibited goods, fraud or a legal request; open legal orders are honoured or refunded | Rule | Takedown path |
| BR-CHK-12 | The buyer page meets WCAG 2.2 AA and works from 360 px | Rule | Accessibility commitment |

## Open questions

1. Is a maximum link expiry of 30 days right, or should a link stay open until paused?
2. Does the buyer pay shipping per unit or per order? The current total is per order, but a quantity above 1 with one parcel is the norm.
3. Can the seller offer a discount code on a link? Not in v1, but the field would change the total and the fee.
4. Does the partner support partial capture or multiple captures for one order? This changes the clearing rule.
5. Who bears a duplicate charge if the partner captures twice: the partner, the seller or Wassla `[CONFIRM]`?
6. Is the 90-day private buyer link long enough for a slow delivery and a late dispute?
7. Should the buyer be able to download the receipt without the private link, using only the order number and email?
8. Does the checkout need a cookie or consent banner? The current design uses only essential storage; legal must confirm `[CONFIRM]`.
