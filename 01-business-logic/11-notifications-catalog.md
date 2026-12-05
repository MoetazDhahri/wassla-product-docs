# Notifications Catalog

**Purpose:** define every notification Wassla sends, to whom, on which channel, whether it is mandatory, when it falls back, how it is deduplicated, and the testable rules behind it, so that the other files can reference a single canonical ID list.
**Owner:** P4 (Business & Intelligence)
**Features:** M-20 (notifications), S-09 (assistant), S-10 (collections)
**Related:** [Rules catalog](./00-business-rules-catalog.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Disputes, refunds and chargebacks](./06-disputes-refunds-and-chargebacks.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Cards](./05-cards.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Passport and scores](./08-passport-and-scores.md) · [Buyer and seller chat](./14-buyer-seller-chat.md) · [Content and microcopy](../03-design/07-content-and-microcopy.md) · [Screen catalog](../03-design/04-screen-catalog.md) · [Notification channels](../04-decisions/ADR-012-notification-channels.md)

---

> **Status:** the `NT-*` IDs in this file become the canonical list. Rows marked `[PROPOSED]` are new IDs; existing rows are referenced by other documents and are `[v1]`. Channel timings and retention values are `[PROPOSED]` and partly `[CONFIRM]` with providers. All Darija (Arabic script) templates are `[CONFIRM]` pending native review. Exact copy lives in [content and microcopy](../03-design/07-content-and-microcopy.md); this file owns behaviour and data.

## 1. Principles

| # | Principle |
|---|---|
| 1 | One meaningful event produces at most one message per recipient, even if the event is retried |
| 2 | A notification never carries a secret, a full card number, an OTP, a full RIB or a signed link that grants money movement |
| 3 | Mandatory notifications cannot be switched off; optional ones can |
| 4 | Security and money-safety messages bypass quiet hours and channel preferences |
| 5 | The in-app centre is the record; push, WhatsApp, SMS and email are delivery attempts |
| 6 | Every send has an event ID, a template key and a template version, so it can be traced and re-rendered |
| 7 | The simulation banner and the simulation tag are part of the contract in the sandbox (`BR-DEM-01`, `M-26`) |
| 8 | Wording is neutral: no blame, no promise of a date the system does not control, no legal threat |
| 9 | A buyer who never created an account still receives transactional email for their order |
| 10 | A failed channel is not a failed event: the outbox retries and the in-app record stays |

## 2. Channels and audiences

| Audience | Primary | Fallback 1 | Fallback 2 | In-app record |
|---|---|---|---|---|
| Seller | Push (Expo) | WhatsApp approved template (opt-in) | SMS (critical only) | Yes |
| Buyer | Email | WhatsApp (only with number and consent) | SMS (critical only, with consent) | No account; email link is the record |
| Ops staff | Ops console in-app | Email | none | Yes, with audit |
| Partner or provider | Webhook to their endpoint | none | none | Delivery log only |

ADR-012 governs the channel choice. WhatsApp templates require provider approval and opt-in `[CONFIRM]`; until approved, the fallback is email for buyers and SMS for critical seller events.

## 3. Priority, quiet hours and fallback

| Priority | Meaning | Quiet hours | Fallback chain |
|---|---|---|---|
| **Critical** | Money safety, security, a deadline that loses a right | Bypass | Push → WhatsApp 10 min → SMS 30 min `[PROPOSED]` |
| **Action** | The user must do something before a deadline | Bypass if the deadline is under 24 hours | Push → WhatsApp 30 min → in-app only |
| **Informational** | A state change the user should know | Held until 08:00 | Push or email only; no SMS |
| **Marketing** | Tips, offers, re-engagement | Held until 08:00, never on Friday afternoon | One channel, opt-in only |

Quiet hours: 21:00–08:00 Africa/Tunis `[PROPOSED]`. Critical and security messages bypass. A held informational message is sent at 08:00, not dropped. The seller can change quiet hours in SC-44; critical messages ignore the setting.

Fallback timings are delivery attempts, not guarantees: if push is not delivered or not opened within the window, the next channel is tried for Critical and Action. A channel is skipped if the user has no address or has withdrawn consent for it.

## 4. Preferences (SC-44)

| Group | Default | Can be turned off | Notes |
|---|---|---|---|
| Orders and money | On | No for Critical; yes for informational | Payment, release, refund, cancellation |
| Disputes and deadlines | On | No | Deadline messages are mandatory |
| Security and account | On | No | Sign-in, device, freeze, review |
| KYC and verification | On | No | Decision and expiry |
| Books, stock and reminders | On | Yes | Low stock, overdue, weekly summary |
| Cards | On | No for declined/fraud; yes for settled | Spend messages can be daily digest |
| Passport and sharing | On | Yes | Share expiry and access |
| Product news and tips | Off | Yes | Marketing consent separate |
| Channel choice | Push + email | Yes | SMS and WhatsApp need a number and consent |

Mandatory notifications show as locked with the reason (`BR-NTF-02`). Turning off an optional group stops new sends; it does not delete the in-app history.

## 5. Anatomy of a notification

| Field | Rule |
|---|---|
| `notification_id` | Stable `NT-*` ID from this file |
| `event_id` | The domain event that caused it, used for deduplication |
| `template_key` | Stable key, e.g. `order.held.seller` |
| `template_version` | Integer, bumped on copy change |
| `audience` | Seller, buyer, ops, partner |
| `priority` | Critical, Action, Informational, Marketing |
| `channels` | Ordered chain actually attempted |
| `data` | Only the fields the template needs; no secrets |
| `locale` | `ar-TN`, `fr` or `en` |
| `scheduled_at` | UTC; rendered in Africa/Tunis |
| `dedupe_key` | `event_id + audience + template_key` |
| `status` | Queued, sent, delivered, opened, failed, suppressed |

The in-app centre stores the rendered title, body, deep link, timestamp and read state. Push and email store the provider message ID. Delivery logs never store the full body when it contains personal data that is not needed for support.

## 6. Seller order notifications (`NT-O`)

| ID | Audience | Trigger | Priority | Mandatory | Channels | Timing | Data | Dedupe |
|---|---|---|---|---|---|---|---|---|
| `NT-O01` `[PROPOSED]` | Seller | Link expires within 24 hours and is still active | Informational | No | Push, in-app | 24 h before expiry | product, expiry | link + day |
| `NT-O02` | Seller | Link expired (T-07) | Informational | No | Push, in-app | On expiry | product, link, orders count | link |
| `NT-O03` | Seller | Payment held (T-04/T-05) | Critical | Yes | Push, WhatsApp, SMS | Immediately | buyer first name, product, amount, ship-by date | order + state |
| `NT-O04` | Buyer | Payment received and held (T-04/T-05) | Critical | Yes | Email | Immediately | order number, seller first name, amount, next step | order + state |
| `NT-O05` | Seller | Ship reminder, day 3 | Action | Yes | Push, in-app | Day 3 after hold | order, deadline | order + day |
| `NT-O06` | Buyer | Buyer may cancel from today (TM-04) | Action | Yes | Email | When the window opens | order, how to cancel, deadline | order + stage |
| `NT-O07` | Seller | Buyer may cancel from today (TM-04) | Action | Yes | Push, in-app | When the window opens | order, deadline | order + stage |
| `NT-O08` | Seller | Final ship reminder, day 8 | Critical | Yes | Push, WhatsApp, SMS | Day 8 | order, hours left | order + day |
| `NT-O09` | Buyer | Order auto-cancelled and refund started (T-12) | Critical | Yes | Email | On cancel | order, amount, refund route, expected time | order + state |
| `NT-O10` | Seller | Order auto-cancelled (T-12) | Critical | Yes | Push, WhatsApp, SMS | On cancel | order, reason, stock note | order + state |
| `NT-O11` | Buyer | Refund initiated for cancelled order (T-10/T-11) | Critical | Yes | Email | On refund start | order, amount, route | order + state |
| `NT-O12` | Seller | Order cancelled (T-10/T-11) | Action | Yes | Push, in-app | On cancel | order, reason | order + state |
| `NT-O13` | Buyer | Seller declared shipment (T-09) | Action | Yes | Email | On shipment | order, tracking, delivery window | order + state |
| `NT-O14` | Buyer | Delivery was declared; confirm or report a problem (T-14/T-15/T-16) | Critical | Yes | Email, push if app installed | On declaration | order, 5-day window, two actions | order + state |
| `NT-O15` | Seller | Delivery declared; buyer window running (T-14/T-15/T-16) | Informational | No | Push, in-app | On declaration | order, auto-confirm date | order + state |
| `NT-O16` | Buyer | Confirmation reminder, 48 hours left | Action | Yes | Email | 48 h before auto-confirm | order, actions | order + day |
| `NT-O17` | Buyer | Confirmation reminder, 24 hours left | Critical | Yes | Email, SMS if consented | 24 h before auto-confirm | order, actions | order + day |
| `NT-O18` | Buyer | No delivery signal, day 21: did it arrive? | Critical | Yes | Email, push if installed | Day 21 | order, two actions, no blame | order + stage |
| `NT-O19` | Seller | No delivery signal, day 21: has it arrived? | Action | Yes | Push, WhatsApp | Day 21 | order, ask for tracking | order + stage |
| `NT-O20` | Seller | Order under manual review after no delivery signal (TM-09) | Critical | Yes | Push, WhatsApp, SMS | Review opened | order, neutral wording, what to send | order + stage |
| `NT-O21` | Buyer | Order under manual review after no delivery signal (TM-09) | Critical | Yes | Email | Review opened | order, neutral wording, no promise | order + stage |
| `NT-O22` | Seller | Buyer confirmed arrival (T-17/T-18/T-25) | Action | Yes | Push, in-app | On confirm | order, release timing | order + state |
| `NT-O23` | Seller | Release posted to wallet (T-23) | Critical | Yes | Push, WhatsApp, SMS | On release | amount, fee, net, balance | order + posting |
| `NT-O24` | Buyer | Order complete; seller paid (T-23) | Informational | No | Email | On release | order, short thank-you | order + state |
| `NT-O25` | Seller | Release review opened (T-20) | Critical | Yes | Push, WhatsApp, SMS | Review opened | order, reason in neutral words, no date promise | order + review |

`NT-O03` and `NT-O04` always fire together. `NT-O09` and `NT-O10` always fire together. A message that depends on a state that has already changed is suppressed at send time, not only at queue time.

## 7. Dispute notifications (`NT-D`)

| ID | Audience | Trigger | Priority | Mandatory | Channels | Timing | Data | Dedupe |
|---|---|---|---|---|---|---|---|---|
| `NT-D01` | Buyer | Dispute received | Action | Yes | Email | Immediately | dispute, next step, seller deadline | dispute + state |
| `NT-D02` | Seller | Buyer reported a problem; reply by date | Critical | Yes | Push, WhatsApp, SMS | Immediately | reason, 72-hour deadline, evidence checklist | dispute + state |
| `NT-D03` | Seller | 24 hours left to reply | Critical | Yes | Push, SMS | 24 h before deadline | dispute, deadline | dispute + day |
| `NT-D04` | Buyer | Seller replied | Informational | No | Email | On reply | dispute, next step | dispute + state |
| `NT-D05` | Seller | Reply window ended; Ops reviewing | Informational | No | Push, in-app | On window end | dispute, review note | dispute + state |
| `NT-D06` | Buyer | Decision made | Critical | Yes | Email | On decision | outcome, reason, appeal note | dispute + decision |
| `NT-D07` | Seller | Decision made | Critical | Yes | Push, WhatsApp, SMS | On decision | outcome, reason, appeal window | dispute + decision |
| `NT-D08` | Seller | 48-hour appeal window reminder | Critical | Yes | Push, SMS | 24 h before appeal end | dispute, how to appeal | dispute + day |
| `NT-D09` | Buyer | Decision becomes final after the appeal window | Informational | No | Email | On appeal end | dispute, outcome | dispute + state |
| `NT-D10` | Buyer | Decision executed (refund or release) | Critical | Yes | Email | On execution | amount, route, expected time | dispute + execution |
| `NT-D11` | Seller | Decision executed (refund or release) | Critical | Yes | Push, WhatsApp | On execution | amount, effect on balance | dispute + execution |
| `NT-D12` | One party | More evidence requested | Action | Yes | Email, push | On request | dispute, what is needed, deadline | dispute + request |
| `NT-D13` | Both parties | Appeal outcome | Critical | Yes | Email, push | On appeal decision | outcome, reason, finality | dispute + appeal |
| `NT-D14` | Buyer | Payment cannot be processed at checkout | Critical | Yes | Email if email captured; screen otherwise | On block | no reason detail, reference, next step | checkout attempt |

`NT-D14` lives in the `D` block because it shares the neutral-wording policy, not because it is a dispute. It is the "We cannot process your payment" message and never reveals whether the cause is a limit, a risk rule or a partner decline.

## 8. Refund and chargeback notifications (`NT-R`)

| ID | Audience | Trigger | Priority | Mandatory | Channels | Timing | Data | Dedupe |
|---|---|---|---|---|---|---|---|---|
| `NT-R01` | Buyer | Refund initiated (T-06, T-10, T-11) | Critical | Yes | Email | On initiation | amount, route, expected time | refund + state |
| `NT-R02` | Buyer | Refund paid or credited | Critical | Yes | Email | On settlement | amount, date | refund + state |
| `NT-R03` | Seller | Refund recorded against an order | Action | Yes | Push, in-app | On refund | order, amount, fee effect | refund + state |
| `NT-R04` | Seller | Chargeback opened; evidence needed | Critical | Yes | Push, WhatsApp, SMS | On receipt | amount, deadline, evidence list | chargeback + state |
| `NT-R05` | Seller | Chargeback evidence deadline reminder | Critical | Yes | Push, SMS | 48 h before | chargeback, deadline | chargeback + day |
| `NT-R06` | Seller | Chargeback lost; receivable created | Critical | Yes | Push, WhatsApp, SMS | On outcome | amount, effect on balance | chargeback + outcome |
| `NT-R07` | Seller | Receivable opened for a shortfall | Critical | Yes | Push, in-app | On creation | amount, why, next step | receivable |
| `NT-R08` `[PROPOSED]` | Seller | Chargeback won; hold released | Informational | No | Push, in-app | On outcome | amount, hold released | chargeback + outcome |

A refund that fails at the partner stays in "in progress" and does not produce `NT-R02`; the reconciler retries and Ops sees the case. `NT-R02` is sent only when the partner confirms settlement.

## 9. Limit, wallet, card, KYC and Passport notifications

### 9.1 Limits (`NT-LM`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-LM01` | Seller | 80% of a monthly limit used | Action | Yes | When crossed | limit type, used, remaining |
| `NT-LM02` | Seller | Checkout blocked by a limit | Critical | Yes | On block | buyer attempt, limit, next step |

The buyer never sees `NT-LM02`; the buyer sees the neutral `NT-D14` or the relevant checkout message. The seller message does not reveal the buyer's identity.

### 9.2 Wallet (`NT-W`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-W01` | Seller | Incoming top-up received | Critical | Yes | On credit | amount, reference |
| `NT-W02` | Seller | Currency conversion completed | Informational | No | On completion | from, to, rate, fee |
| `NT-W03` | Seller | Withdrawal requested | Action | Yes | On request | amount, destination last 4, expected time |
| `NT-W04` | Seller | Withdrawal paid | Critical | Yes | On settlement | amount, date |
| `NT-W05` | Seller | Withdrawal failed | Critical | Yes | On failure | reason in words, next step |
| `NT-W06` | Seller | Wallet dormant for 90 days | Informational | No | Day 90, then monthly | balance, how to use or withdraw |
| `NT-W07` | Seller | Wallet frozen by compliance | Critical | Yes | On freeze | neutral reason, support link |
| `NT-W08` | Seller | Withdrawals delayed (reconciliation, chargeback receivable or review) | Critical | Yes | On restriction | "Withdrawals are delayed for a short time. Your money is safe.", no date promise |
| `NT-W09` `[PROPOSED]` | Seller | Restricted withdrawals lifted | Action | Yes | On lift | amount available, next step |

### 9.3 Cards (`NT-C`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-C01` `[PROPOSED]` | Seller | Card issued | Action | Yes | On issuance | masked card, limits |
| `NT-C02` | Seller | In-app 3-D Secure challenge | Critical | Yes | Immediately | merchant, amount, currency, 3-minute window |
| `NT-C03` | Seller | Card spend settled | Informational | No (daily digest allowed) | On settlement | merchant, amount, category, balance |
| `NT-C04` | Seller | Card authorization declined | Action | Yes | On decline | merchant, amount, neutral reason, next step |
| `NT-C05` | Seller | Card frozen, unfrozen, blocked, terminated or closed | Critical | Yes | On change | state, reason if blocked, next step |
| `NT-C06` | Seller | Card replaced after loss | Critical | Yes | On replacement | new masked card, old card terminated |

`NT-C02` never includes a code; the challenge happens in the app. A user who cannot receive push gets the SMS fallback challenge, never a code typed into chat (`BR-AI-02`).

### 9.4 KYC and verification (`NT-K`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-K01` `[PROPOSED]` | Seller | Documents received and queued | Informational | No | On submission | level requested, review time |
| `NT-K02` | Seller | Level approved | Critical | Yes | On decision | level, new limits |
| `NT-K03` | Seller | Level rejected or more evidence needed | Critical | Yes | On decision | reason in words, retake link |
| `NT-K04` | Seller | ID document expiring | Action | Yes | 60, 30 and 7 days before `[PROPOSED]` | expiry date, how to update |

### 9.5 Passport and sharing (`NT-P`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-P01` | Seller | Passport eligible or issued | Informational | No | On eligibility or generation | what is included, share action |
| `NT-P02` `[PROPOSED]` | Seller | Shared file accessed by a partner | Informational | No | On access | partner, fields, time |
| `NT-P03` | Seller | Share expiring in 3 days | Action | Yes | Day 27 of 30 | share, expiry, renew action |
| `NT-P04` | Seller | Share ended or withdrawn | Informational | No | On end | partner, fields, time |

## 10. Account and exception notifications (`NT-X`)

| ID | Audience | Trigger | Priority | Mandatory | Timing | Data |
|---|---|---|---|---|---|---|
| `NT-X01` | Seller | Account under review, card or account blocked | Critical | Yes | On state change | "We are checking your account. This usually takes less than a day.", support link |
| `NT-X02` | Seller | Information required to keep an account usable | Action | Yes | On request | what is needed, deadline, how to send |
| `NT-X03` `[PROPOSED]` | Seller | Security event: new device, sign-in from a new place, device removed | Critical | Yes | Immediately | device, time, "not you?" action |
| `NT-X04` | Seller | Hold or restriction lifted | Action | Yes | On lift | what is available again |

## 11. Ops alerts (`NT-A`) `[PROPOSED]`

Ops alerts are internal, never sent to sellers or buyers, and always mirrored in the ops console. Escalation is reviewer, then lead, then Admin.

| ID | Trigger | Threshold | Escalation | Channel |
|---|---|---|---|---|
| `NT-A01` | Daily reconciliation mismatch | Any unexplained difference | Lead immediately; freeze affected currency | Ops in-app + email |
| `NT-A02` | Order stuck after confirmation | `CONFIRMED` for more than 15 minutes | Lead at 30 minutes | Ops in-app + email |
| `NT-A03` | Outbox lag | Oldest unpublished event over 30 seconds | Lead at 2 minutes | Ops in-app |
| `NT-A04` | Timer or queue lag | Oldest due timer over 60 seconds | Lead at 5 minutes | Ops in-app |
| `NT-A05` | KYC review age | 80% of 24 hours to reviewer; 100% to lead; 150% to Admin | As stated | Ops in-app + email |
| `NT-A06` | Dispute decision age | 80% of 5 working days to reviewer; 100% to lead; 150% to Admin | As stated | Ops in-app + email |
| `NT-A07` | Chargeback evidence deadline | 48 hours before | Reviewer, then lead at 24 hours | Ops in-app + email |
| `NT-A08` | Partner error rate | Over 5% for 5 minutes, or 3 timeouts in a row | Lead | Ops in-app + email |
| `NT-A09` | AI budget | 80% and 100% of the monthly budget | Lead at 100%, feature degrades | Ops in-app |
| `NT-A10` | Notification delivery failure | Over 10% failures in 15 minutes for a channel | Lead | Ops in-app |
| `NT-A11` | Security anomaly | Card-testing pattern, credential stuffing, webhook replay | Compliance immediately | Ops in-app + email + phone |
| `NT-A12` | Backup or restore failure | Any failed scheduled backup or drill | Lead immediately | Ops in-app + email |

Thresholds are starting values and are tuned after the first month; changing one is a config change, not a code change.

## 12. Templates, languages and data minimisation

1. Every template exists in `ar-TN`, `fr` and `en`; a missing translation blocks release of that template.
2. The template key and version are stored with every send; changing copy bumps the version but does not resend old messages.
3. Push and lock-screen text never contains the full amount combined with the buyer's full name, a full address, a card number, an OTP or a RIB. The in-app detail has the full context after authentication.
4. Email is the buyer's record: it includes the order number, status, amount, next step and a private order link.
5. Placeholders are typed in angle brackets and filled from the event payload only; no free-text model output is inserted into a template.
6. Marketing copy is separate from transactional templates and never reuses a transactional sender identity.
7. The word "Simulation" appears in the sandbox on push, in-app and email, and the email footer states that no real money moved.

## 13. Delivery, retries, deduplication

| Concern | Behaviour |
|---|---|
| Retry | Outbox retries with exponential backoff; critical events up to 8 attempts over 24 hours `[PROPOSED]` |
| Provider failure | Try the next channel in the chain; record each attempt separately |
| Duplicate event | Deduplicate by `event_id + audience + template_key` for 24 hours |
| Rapid repeats | Collapse to a digest for informational messages within 5 minutes |
| Stale event | Re-check the domain state before send; suppress if the state has moved on |
| Bounce | Email hard bounce marks the address unusable and raises an Ops task |
| Invalid push token | Remove the token after the provider says it is invalid; seller sees "notifications off" in settings |
| Opt-out | Respect immediately for the channel; mandatory messages still go on another lawful channel |
| Clock | All scheduling in UTC, rendered in Africa/Tunis; accelerated sandbox clock still sends in order |

## 14. Retention

| Data | Retention | Note |
|---|---|---|
| In-app notification | 90 days (`BR-NTF-01`, proposed in the information architecture) | The user may dismiss; dismissal is not deletion |
| Rendered push or email body | 90 days `[PROPOSED]` | Only metadata after that |
| Delivery log | 90 days `[PROPOSED]` | Provider IDs for support |
| Consent evidence | Life of the account plus the legal period `[CONFIRM]` | Marketing consent |
| Ops alert | 24 months | Audit and incident review |
| Security event | Life of the account plus the legal period `[CONFIRM]` | Audit |

## 15. Testing

| # | Check |
|---|---|
| 1 | A retried `payment.held` event sends `NT-O03` and `NT-O04` once |
| 2 | A stale `ship reminder` is suppressed after the order ships |
| 3 | A mandatory notification cannot be disabled in SC-44 |
| 4 | A critical message bypasses quiet hours; an informational one waits until 08:00 |
| 5 | Push failure falls back to WhatsApp, then SMS for a critical event, in order |
| 6 | No template renders a card number, OTP, full RIB or full address |
| 7 | Every template renders in the three languages with the sandbox tag |
| 8 | `NT-D14` never reveals the block reason |
| 9 | An appeal notification does not reach the first decider |
| 10 | A provider outage raises `NT-A10` and does not lose the in-app record |

## Proposed catalog additions

`BR-NTF-01` (in-app retention of 90 days) and `BR-NTF-02` (mandatory groups) are already proposed in the [information architecture](../03-design/03-information-architecture-and-navigation.md) and are adopted here; the rows below add the rest.

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-NTF-03 | For the fallback chain in `BR-NOT-01`, critical messages try WhatsApp at 10 minutes and SMS at 30 minutes when the earlier channel is not delivered or opened | 10 / 30 minutes | Makes ADR-012 testable without duplicating `BR-NOT-01` |
| BR-NTF-04 | Quiet hours are 21:00–08:00 Africa/Tunis; critical and security messages bypass | 21:00–08:00 | Reduces night noise without hiding deadlines |
| BR-NTF-05 | Deduplicate by event, audience and template for 24 hours; collapse rapid informational messages into a digest | 24 hours / 5 minutes | Prevents duplicate sends |
| BR-NTF-06 | Rendered message bodies and delivery logs are kept 90 days; ops alerts 24 months | 90 days / 24 months | Privacy and support balance |
| BR-NTF-07 | No notification carries a card number, OTP, full RIB or full delivery address | Rule | Data minimisation |
| BR-NTF-08 | Every template exists in three languages and is versioned; a missing translation blocks release | Rule | Language and audit |
| BR-NTF-09 | Buyer transactional email needs no account but does need consent for WhatsApp and SMS | Rule | Matches ADR-012 |
| BR-NTF-10 | `NT-D14` and `NT-X01` use neutral wording that never reveals the cause | Rule | Prevents tipping off and blame |
| BR-NTF-11 | Ops alerts escalate reviewer → lead → Admin at 80 / 100 / 150% of the SLA | 80 / 100 / 150% | Makes SLA visible |
| BR-NTF-12 | A notification is suppressed at send time if the domain state has moved on | Rule | Prevents contradictory messages |

## Open questions

1. Which WhatsApp business provider is used, and when are the templates approved? Until then the WhatsApp row is a plan, not a channel.
2. Are the fallback windows 10 and 30 minutes right for Tunisian users, or should SMS be the first fallback for critical seller events?
3. Does the buyer email contain a private order link that works without a login for 30 days, and can it be re-sent safely?
4. Is a daily digest acceptable for card spend, or does every settlement need its own message?
5. Who owns template approval and translation review: P3 for copy, P4 for behaviour, or a shared checklist?
6. Should `NT-W06` (dormant wallet) be informational or a legal requirement in Tunisia `[CONFIRM]`?
7. Are the Ops alert thresholds right for a team of four, or will they create noise during the hackathon?
8. Do we need a separate `NT-O26` for "delivery disputed" to the seller, or does `NT-D02` cover it fully?
