# ADR-003: Buyer pays on a mobile web checkout, with no install and no account

Purpose: record why the buyer side is a server-rendered web page and not an app or an account.
Owner: P3
Related: [Payment link and checkout rules](../01-business-logic/12-payment-link-and-checkout-rules.md) · [Buyer checkout and ops console design](../03-design/08-buyer-checkout-and-ops-console-design.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Notifications catalog](../01-business-logic/11-notifications-catalog.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Claire, the buyer in Lyon, receives a link from the seller, usually in WhatsApp or another chat. She does not know the seller and has no reason to install an app or create an account for one purchase. If the page asks for either, the sale is likely to die. The link must also look trustworthy in the chat: a preview with the product name, a picture and the seller's name, and not a bare address.

## Decision

1. The buyer pays on a **mobile-first web page** (`apps/checkout-web`, Next.js) in Arabic, French and English.
2. **No app install and no account.** The buyer is identified for each order by email and delivery address (glossary).
3. The page is **server-rendered** so that WhatsApp and other social link previews can read the title, image and description without running scripts.
4. Card data is entered only on the partner's hosted page (`BR-SEC-02`, M-08). Wassla's page never sees card numbers.
5. After payment, the buyer gets an email with a private tracking link. "It arrived" and "I have a problem" are actions on that page (M-12).
6. The page shows the seller's verification level and number of completed orders (`BR-REP-01`) and states plainly where the money is.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Mobile web, server-rendered, no account** (chosen) | Lowest friction; link previews work; works on any phone; fast to ship; one page for all sellers | Less persistent relationship with the buyer; tracking relies on email links |
| Require an app install | Richer experience; push to the buyer | Kills conversion for a one-time buyer; store review; unfamiliar for a first purchase |
| Require a buyer account | Stronger identity; saved details | Friction; password and data burden; GDPR surface grows |
| Embedded card form on our own page | Fully custom look | Puts card data in our scope; breaks `BR-SEC-02` |
| Client-rendered single-page app | Simple to build | Link previews often fail to read it |

## Consequences

**Good**
- A buyer can pay within a minute of tapping the link.
- Buyer data is limited to email, delivery address and order data (`BR-CON-03`).
- The seller's chat shows a credible preview.

**Bad**
- No account means a lost email link needs a safe recovery path (re-send to the same email).
- Buyer-side fraud signals are thinner than with an account.

**Risks**
- Link previews cached by chat apps may show an old price or title. Mitigation: test on real WhatsApp on iOS and Android; keep the preview limited to stable fields.
- A link preview or a crawler could expose order data. Mitigation: previews carry only public product fields, never buyer data.
- Tracking and confirmation links can be forwarded. Mitigation: unguessable tokens, expiry, and a step-up check for actions that matter.
- Phishing copies of the page. Mitigation: a consistent domain, and the partner's hosted card page showing the partner identity.

## Related rules, features and ADRs

- Features: M-05, M-06, M-07, M-08, M-12, M-26.
- Rules: BR-ORD-01, BR-ORD-02, BR-ORD-12 (France, Italy, Germany), BR-SEC-02, BR-REP-01, BR-CON-03.
- ADRs: [ADR-014](ADR-014-i18n-and-rtl-first-class.md) (languages), [ADR-012](ADR-012-notification-channels.md) (email for receipts), [ADR-015](ADR-015-data-residency-and-privacy.md) (EU buyer data), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- Checkout abandonment shows that buyers want to save details or return to see past orders.
- The partner requires buyer identification beyond email and address `[CONFIRM]`.
- EU consumer-law advice requires information or flows the page does not provide `[CONFIRM]`.
- WhatsApp changes how link previews behave.

## Open questions

- Which email-delivery approach protects a lost tracking link without creating an account?
- Does the checkout need an explicit consent step for the buyer's data under EU rules `[CONFIRM]`?
- Which domain will the checkout use, given the name check (`ADR-001`)?
