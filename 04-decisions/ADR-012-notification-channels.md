# ADR-012: Notification channels (push first, WhatsApp where allowed, SMS fallback, email for receipts)

Purpose: record which channel carries which message and what happens when a channel fails.
Owner: P4
Related: [Notifications catalog](../01-business-logic/11-notifications-catalog.md) · [Payment link and checkout rules](../01-business-logic/12-payment-link-and-checkout-rules.md) · [Backend architecture](../02-architecture/02-backend-architecture.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md)

**Status:** Accepted for hackathon (provider choice is open)
**Date:** 2026-12-05

## Context

Time matters in Wassla: a seller must ship within days of payment (`BR-ORD-03`), a buyer has a confirmation window (`BR-ORD-04`), a seller has a dispute response window (`BR-DSP-02`). Sellers use WhatsApp daily, buyers are abroad and have no app, and push notifications can fail or be switched off. The notification service (M-20) must reach people reliably without spamming, and must follow each channel's policy.

## Decision

1. **Seller, in order:** push notification first; **WhatsApp** where its policy allows (approved templates, opt-in) `[CONFIRM]`; **SMS** as the fallback when push is not delivered or not opened within a window for a critical event.
2. **Buyer:** **email** for receipts, tracking links and confirmation requests, since the buyer is identified by email (`ADR-003`). WhatsApp or SMS to the buyer only if the buyer gave a number and consent.
3. **OTP** goes by SMS, with WhatsApp as an option later (`BR-SEC-01`).
4. **Critical events** (payment held, dispute opened, release done, refund done, order needs action) use a fallback chain. Informational events use one channel.
5. A **template registry** holds each message in `ar-TN`, `fr` and `en`, per channel, with the event that triggers it. Messages in the demo carry the simulation marker (`ADR-020`).
6. **User preferences** and quiet hours apply, except for security events. Collections reminders follow `BR-AI-09`.
7. Messages never contain card data, full IDs or OTPs in the body of non-OTP messages, and keep personal data to the minimum (`BR-SEC-06`, `BR-CON-03`).
8. Delivery attempts and outcomes are logged without message content that contains personal data.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Push first, WhatsApp, SMS fallback, email receipts** (chosen) | Matches where sellers are; resilient; email suits buyers without an app | Several providers to manage; per-channel cost and policy |
| Push only | Cheapest, simplest | Fails when push is off or the phone is offline; buyers have no app |
| WhatsApp first for everyone | Very high reach with sellers | Depends on provider and business policy approval; policy may restrict content `[CONFIRM]` |
| SMS only | Works everywhere | Cost; poor formatting; less trusted for links |
| Email only | Cheap; good for receipts | Slow to be read by sellers; not urgent enough |

## Consequences

**Good**
- Critical events reach the seller even if the app is closed.
- The buyer receives proof of every step by email, which is also evidence in a dispute.

**Bad**
- Templates in three languages for several channels is a lot of content.
- Fallback rules add complexity and cost.

**Risks**
- WhatsApp policy changes or template rejection (`RSK-25`). Mitigation: all WhatsApp use sits behind the same interface; SMS and email keep working; the share-link button (M-06) does not depend on the notification provider.
- SMS delivery issues to some countries or carriers. Mitigation: monitor delivery rates; email fallback for buyers.
- Over-notification harms trust. Mitigation: preferences, quiet hours, one message per event.

## Related rules, features and ADRs

- Rules: BR-SEC-01, BR-SEC-06, BR-CON-03, BR-AI-09, BR-ORD-03, BR-ORD-04, BR-DSP-02.
- Features: M-20, M-06, M-01, S-10.
- ADRs: [ADR-003](ADR-003-buyer-web-checkout-no-install.md), [ADR-014](ADR-014-i18n-and-rtl-first-class.md), [ADR-020](ADR-020-simulation-transparency.md).

## Review trigger

- A provider is chosen, and its policy or price changes the order of channels.
- WhatsApp refuses our templates or use case.
- Delivery data shows push or SMS under-performs for a market.
- Legal advice on consent for buyer notifications and marketing `[CONFIRM]`.

## Open questions

- Which WhatsApp provider, and who applies for business access?
- After how long without delivery does a critical event fall back to SMS `[PROPOSED]`?
- Do buyers receive anything on WhatsApp in the demo, or only email?
