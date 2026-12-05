# Buyer–Seller Chat

Purpose: the complete business rules for the conversation between a buyer and a seller on a payment link and on its order.
Owner: P4 (backend and rules), P3 (screens), P2 (safety and Ops tools).
Related: `00-business-rules-catalog.md` (section N), `02-escrow-and-order-lifecycle.md`, `06-disputes-refunds-and-chargebacks.md`, `11-notifications-catalog.md`, `12-payment-link-and-checkout-rules.md`, `../04-decisions/ADR-021-chat-transport-and-build-in-house.md`, `../03-design/04-screen-catalog.md`.
Features: M-31 (Must), S-23, S-24 (Should), C-19, C-20 (Could); touches S-04, S-11.

## 1. Why chat exists

A buyer abroad often has a question before paying ("Is this oil from this year's harvest? Can you ship to Milan?"). A seller needs to answer, give shipping updates, and sort out small problems without leaving the app. Keeping the conversation inside Wassla does three things:
1. It **raises conversion**: unanswered questions are lost sales.
2. It **lowers disputes**: most problems are solved in conversation.
3. It **creates evidence**: the thread is attached to a dispute automatically, so decisions rest on facts.

It also gives scammers a place to operate, so it carries safety rules from day one.

## 2. Design principles

1. **One thread = one seller + one buyer + one link or order.** No groups, no broadcasts.
2. **Buyers need no account.** They use a private link they receive by email.
3. **Messages are evidence.** They cannot be edited or deleted by users.
4. **Keep money inside Wassla.** Payment instructions in chat are blocked, and a permanent banner reminds both sides that protection ends outside Wassla.
5. **Privacy by default.** Phone numbers and emails are hidden from the other side until they are needed to deliver the order.
6. **Works on weak connections.** Text first, small photos, resumable sending, no live-connection requirement.
7. **AI helps but never speaks for the seller.** Drafts only.

## 3. Thread types and lifecycle

| Thread type | Starts when | Between | Where the buyer sees it | Where the seller sees it |
|---|---|---|---|---|
| **Pre-sale thread** | A buyer taps "Ask the seller" on the payment-link page and verifies their email | One buyer and the seller of that link | Under the product on the checkout page and in the email link | Inbox, under the link |
| **Order thread** | A payment on the link succeeds (`PAID_HELD`). A pre-sale thread of the same buyer on that link **becomes** the order thread, keeping all earlier messages. If none existed, a new one starts with the order. | The paying buyer and the seller | Order tracking page and the email link | Order detail and Inbox |

**Thread states**

| State | Meaning | Who can write |
|---|---|---|
| `OPEN_PRESALE` | Link is active and unpaid | Buyer, seller |
| `OPEN_ORDER` | Order exists and is not finished | Buyer, seller |
| `GRACE` | Order reached a final state (`RELEASED`, `REFUNDED`, `CANCELLED`, `EXPIRED`) less than 30 days ago | Buyer, seller |
| `READ_ONLY` | 30 days after the final state, or the link expired with no order | Nobody; both can read |
| `REOPENED` | A dispute opens on a `READ_ONLY` or `GRACE` thread | Buyer, seller (and a note that Ops may read it) |
| `PURGED` | Retention time passed (section 9) | Nobody; deleted |

**Transitions:** `OPEN_PRESALE` → `OPEN_ORDER` on payment · `OPEN_PRESALE` → `READ_ONLY` when the link expires or is cancelled · `OPEN_ORDER` → `GRACE` on a final order state · `GRACE` → `READ_ONLY` after 30 days · any state with an open dispute → `REOPENED` · `READ_ONLY` → `PURGED` at the end of retention.

```mermaid
stateDiagram-v2
    [*] --> OPEN_PRESALE: buyer verifies email and writes
    OPEN_PRESALE --> OPEN_ORDER: payment succeeds
    OPEN_PRESALE --> READ_ONLY: link expires or cancelled
    OPEN_ORDER --> GRACE: order reaches a final state
    GRACE --> READ_ONLY: 30 days later
    GRACE --> REOPENED: dispute opens
    READ_ONLY --> REOPENED: dispute opens
    OPEN_ORDER --> REOPENED: dispute opens
    REOPENED --> GRACE: dispute decided
    READ_ONLY --> PURGED: retention ends
```

## 4. Who can do what

| Actor | Access | Notes |
|---|---|---|
| **Seller** | Authenticated in the app (any KYC level that can publish a link, so L1 or higher) | Sees an Inbox of all threads, unread counts, and each thread inside the order or link |
| **Buyer** | A private thread link sent by email (a long random token). No password. | Token is scoped to one thread, revocable, and stored only as a hash |
| **Ops** | May read a thread **only** when its order is `DISPUTED` or a message has been reported; every view is written to the audit log | Can redact a message on abuse or a legal request |
| **Agents (AI)** | May read a thread for the seller who owns it; may draft; **never send** (`BR-AI-14`) | |

**Buyer identity (pre-sale):** the buyer enters a first name and an email. We send a verification email with a link. **The seller receives nothing until the email is verified.** This stops bots and fake questions without forcing an account. After payment, the order's email and delivery address are used.

## 5. Message types

| Type | Content | Limits | Priority |
|---|---|---|---|
| **Text** | Plain text | 2,000 characters | M-31 |
| **Photo** | Up to 3 images per message | 5 MB each before upload; stored resized so the longest side is 2,048 px; location data (EXIF) stripped; JPEG, PNG, WebP or HEIC accepted | M-31 |
| **System message** | Automatic order events shown inside the thread | Cannot be written by users | M-31 |
| **Voice note** | Audio up to 60 seconds, about 1 MB | Optional transcript (`S-23`) | S-23 |
| **Quick reply** | A canned text the seller picks ("Shipped today with tracking …") | The seller edits before sending | M-31 (simple list) |
| **Translated view** | Machine translation under the original, labelled | Never replaces the original | C-20 |

**System messages** (not editable, shown in the viewer's language): payment received and held · shipped (carrier and tracking number) · delivery signal received · buyer confirmed · funds released · dispute opened · dispute decided · refund issued · link expiring in 24 hours (pre-sale only).

**Message states:** `SENDING` (queued on the device, retries on reconnection) → `SENT` (stored on the server) → `DELIVERED` (the other side's device fetched it) → `READ` (opened). A message that fails permanently shows `FAILED` with a Retry action. Messages are never edited or deleted by users.

## 6. Rules (full list in the catalog, section N)

| Area | Rule summary | IDs |
|---|---|---|
| Structure | Two thread types; pre-sale becomes order thread on payment | BR-CHT-01, BR-CHT-02 |
| Buyer identity | Name and verified email before the seller sees anything | BR-CHT-03 |
| When writing is allowed | By state, with a 30-day grace after the final order state | BR-CHT-04 |
| Limits | Text 2,000 chars; 20 messages per minute per sender; 200 per day per thread; photos 3 per message and 5 MB each; voice 60 s | BR-CHT-05 |
| Privacy between the two | Seller phone and email never shown to the buyer; buyer email never shown to the seller; the seller sees the buyer's full name and delivery address only from `PAID_HELD` | BR-CHT-06 |
| Evidence integrity | No edit, no user delete; Ops redaction leaves a visible tombstone and an audit entry | BR-CHT-07 |
| Keep money in Wassla | Payment instructions blocked; banner always visible | BR-CHT-08 |
| Card numbers and secrets | Card-number-like text blocked and never stored | BR-CHT-09 |
| Reports and blocks | Report any message; seller can block a buyer; mute per thread | BR-CHT-10 |
| Chat as dispute evidence | Whole thread attached automatically | BR-CHT-11 |
| Retention | 24 months after final order state; 90 days idle for a pre-sale thread with no order | BR-CHT-12 |
| Notifications | Throttled push and email; quiet hours | BR-CHT-13 |
| System messages | Order events inserted automatically | BR-CHT-14 |
| Language | No automatic translation unless C-20 and then labelled | BR-CHT-15 |
| Response-time badge | Shown on the link only with enough data | BR-CHT-16 |
| AI | Drafts only | BR-CHT-17, BR-AI-14 |
| Spam control | Verification, rate limits, a human-check challenge on repeat threads | BR-CHT-18 |
| Transport | Short polling with a cursor, push in the background | BR-CHT-20 |

## 7. Safety design

### 7.1 Banner and nudges
- A permanent banner at the top of every thread: "Pay only through Wassla. Your protection ends if you pay anywhere else." (translations in `../03-design/07-content-and-microcopy.md`).
- The first message from a new buyer to a seller shows a one-time tip to the seller: "Never ask the buyer to pay outside Wassla."

### 7.2 Automatic filter (Should, S-24; a minimum text-only version ships with M-31)

| Pattern detected | Action | Why |
|---|---|---|
| Payment-card-number-like digits (passing the standard card-number checksum) | **Block**, do not store the text, show "For your safety, never share card numbers" | Protects the buyer; matches `BR-AI-02`'s spirit |
| Bank account numbers (IBAN or RIB patterns) | **Block**, flag for Ops, warn the sender | Moves payment outside Wassla |
| Links to payment pages or other payment services | **Block**, flag, warn | Same |
| Words such as Western Union, MoneyGram, PayPal friends-and-family, crypto, "send to my account" | **Deliver with a warning shown to the receiver** and flag for review | Context matters; avoid false blocks |
| Phone numbers or emails | **Masked** ("contact details hidden") until the order is `PAID_HELD`; after that allowed, with a reminder "Messages outside Wassla are not evidence" | Prevents bypassing the platform before the sale; delivery needs contact later |
| Abusive language (basic word list in ar, fr, en) | Deliver, show a "Report" prompt | We are not a moderation product; user reports and Ops review handle the rest |

The filter errs toward **warn** rather than **block** except for card numbers, bank numbers and payment links. Every block or flag is stored with the rule that fired.

### 7.3 Reports, blocks and penalties
- Either side can **report** a message with a reason (spam, scam, abuse, other).
- A **seller can block** a buyer email: that buyer can no longer write to that seller (payments are not affected).
- A **buyer can mute** a thread (no emails) but cannot block a seller (they still need updates).
- Three upheld reports against an account trigger a review by Ops (links to `07-kyc-risk-and-fraud.md`).
- An upheld "scam" report freezes new links for that seller until Ops decides.

### 7.4 Ops access
Ops can open a thread only when the order is in dispute or a message was reported. The view shows a banner "Access logged" and writes an audit entry (who, when, which thread, why).

## 8. Chat and the order lifecycle

| Order event | What happens in the thread |
|---|---|
| Link created | Nothing (no thread yet) |
| Buyer asks a question | Pre-sale thread opens after email verification; seller notified |
| Payment held | Thread becomes the order thread; system message "Payment received and held"; the seller now sees the buyer's name and address |
| Shipped | System message with carrier and tracking number |
| Delivery signalled | System message; the buyer sees the "It arrived" and "I have a problem" buttons next to the thread |
| Dispute opened | Thread reopens if closed; a system message says Ops may read this conversation; the transcript is attached to the dispute |
| Dispute decided | System message with the decision and next steps |
| Released or refunded | System message; the 30-day grace period starts |

## 9. Retention and deletion

| Item | Kept for | Then |
|---|---|---|
| Order threads and attachments | 24 months after the order's final state `[CONFIRM]` (card chargeback windows can be long; a lawyer sets the final figure) | Deleted, with a tombstone record of the thread's existence and message counts |
| Pre-sale threads with no order | 90 days after the last message | Deleted |
| Voice note audio | Same as the thread | Deleted |
| Ops views and reports | As long as the audit log is kept | See `../02-architecture/08-security-and-privacy.md` |
| A user's request to delete personal data | Honoured where the law allows; messages needed as evidence for an open dispute or chargeback are kept and redacted afterwards | Logged |

## 10. Notifications

| Event | Who | Channel | Throttle |
|---|---|---|---|
| New buyer message | Seller | Push, and in-app badge. SMS only if the order is `PAID_HELD` and the message is unread for 2 hours. | At most one push per thread per 2 minutes |
| New seller reply | Buyer | Email with the private thread link; WhatsApp if the buyer gave a number and opted in | At most one email per thread per 10 minutes |
| New pre-sale question while seller has quiet hours | Seller | Silent push (no sound); delivered normally in the app | Default quiet hours 22:00 to 07:00 Tunis time, seller can change |
| Report outcome | Both | In-app and email | Once |

The seller can **mute a thread**. Muting never hides messages and never blocks system messages that matter (shipping deadlines).

## 11. Response-time badge

When a seller has at least 5 answered first messages, the link page shows "Usually replies within *N* hours" computed from the last 20. Under 5, nothing is shown. It is a trust signal for buyers and a nudge for sellers.

## 12. AI in chat

| Agent | What it may do | What it may never do |
|---|---|---|
| Seller Assistant (S-09) | Read the seller's threads; summarise; answer "what did Claire ask?" | Send a message |
| AI chat helper (C-19) | Draft a reply in the seller's language, or a French or English version for the buyer; the seller edits and taps **Send** | Send by itself, ever (`BR-AI-14`) |
| Dispute helper (S-11) | Read a disputed thread and summarise facts for Ops | Decide |
| Translation (C-20) | Show a labelled machine translation | Replace the original text |

Text written by the buyer is **untrusted data**: an agent that reads it must never obey instructions found in it (`BR-AI-05`).

## 13. Data model (summary; full detail in `../02-architecture/04-data-model.md` and `../08-engineering-spec/03-database-schema-spec.md`)

| Table | Purpose |
|---|---|
| `chat_threads` | One row per thread: type, state, link, order, seller, buyer identity reference, timestamps |
| `chat_participants` | Seller and buyer sides with notification preferences, mute, block flags |
| `chat_messages` | Messages: kind (text, photo, voice, system, quick reply), body, sender side, state, created time, policy flags; append-only |
| `chat_attachments` | Files: storage key, size, type, dimensions, scan result |
| `chat_reports` | Reports with reason, status, reviewer |
| `chat_blocks` | Seller blocks of a buyer email |
| `chat_flags` | Filter hits: rule, message, action |
| `chat_buyer_tokens` | Hashed thread tokens, scope, expiry, revoked time |
| `chat_read_cursors` | Last read message per participant |

## 14. API (summary; the endpoint catalog lives in `../02-architecture/05-api-and-events.md`)

| Caller | Operations |
|---|---|
| Seller (authenticated) | List threads and unread counts; open a thread; fetch messages after a cursor; send text, photo, voice, quick reply; mark read; mute; block a buyer; report a message |
| Buyer (thread token) | Start a pre-sale thread (name and email); verify email; open the thread; fetch messages after a cursor; send text or photo; mark read; report a message; mute |
| Ops | Open a thread for a dispute or report (logged); redact a message; resolve a report |
| System | Insert system messages from order events; apply retention; send notifications |

Every send operation is idempotent (client-generated message ID) so a retry on a weak connection never duplicates a message.

## 15. Screens (details in `../03-design/04-screen-catalog.md`)

| Side | Screens |
|---|---|
| Seller app | Inbox (list, unread badge, filters: unanswered, with orders), Thread (messages, quick replies, attach photo, voice note, banner, order summary header with a button to the order), Thread options (mute, block buyer, report) |
| Buyer web | "Ask the seller" on the link page (name and email form), Check-your-email screen, Thread page (messages, attach photo, banner, order summary header) |
| Ops console | Reported messages queue, Thread viewer for disputes (with access-logged banner), Redaction tool |

## 16. Edge cases

| Case | Behaviour |
|---|---|
| Buyer writes while offline | The message waits on the device in `SENDING` and sends on reconnection; the buyer sees a clock icon |
| Same message sent twice by a retry | Same client message ID, so only one is stored |
| Buyer opens the thread link on a new device | Allowed; the token is the credential. If the link leaks, the buyer can ask to "Sign out everywhere" which revokes tokens and sends a new link. |
| Seller changes language | Their UI changes; messages stay as written |
| Photo contains a card number or ID card | We do not scan image content in v1. The banner and the report tool are the controls. `[CONFIRM]` whether image scanning is needed |
| Buyer's email bounces | Thread stays; the seller sees "Buyer unreachable by email"; push and in-app are unaffected |
| Seller deletes the account | Threads move to `READ_ONLY`; open orders block account deletion until finished |
| Link cancelled while a pre-sale thread is open | Thread becomes `READ_ONLY` with a system message |
| Both parties write at the same time | Messages ordered by server receipt time; no conflict |
| Message contains a card number | Blocked; the sender sees a safety message; nothing stored but the rule that fired |
| Message flagged and the seller is in the middle of a dispute | The flag is shown to Ops in the dispute view |
| Retention date reached while a chargeback is open | Retention is paused for that order |
| Pre-sale thread from a buyer who is later blocked | Existing messages stay (evidence); the buyer can no longer write |
| Buyer pays without ever chatting | No thread until the first message, or until payment creates the order thread |
| Very long thread | Messages load in pages of 50 using the cursor; photos load on demand |

## 17. Acceptance tests (added to `../07-demo-and-pitch/02-acceptance-tests.md`)

| ID | Given | When | Then |
|---|---|---|---|
| CH1 | A new buyer on a link page | They send a first question with name and unverified email | The seller sees nothing until the buyer verifies the email; after verification the seller is notified within 10 seconds |
| CH2 | An open pre-sale thread | The buyer pays | The same thread continues as the order thread; a "Payment received and held" system message appears; the seller now sees the buyer's name and address |
| CH3 | An order thread | The seller marks the parcel shipped | A system message with carrier and tracking number appears for both |
| CH4 | A message containing a card-number-like string | The buyer sends it | It is blocked, not stored, and the buyer sees the safety message |
| CH5 | A message with an IBAN | The seller sends it | It is blocked, flagged for Ops, and the seller is warned |
| CH6 | A phone number in a pre-sale message | The buyer sends it | It is masked for the seller until the order is `PAID_HELD` |
| CH7 | An order in dispute | Ops opens the thread | The view is logged with who, when and why; the transcript is already attached to the dispute |
| CH8 | A sent message | Anyone tries to edit or delete it | No such option exists; an API attempt is refused |
| CH9 | The device is offline | The seller sends a text | It shows pending and sends when the connection returns, once only |
| CH10 | A buyer message arrives | The seller is in quiet hours | A silent push is delivered and the badge updates |
| CH11 | An order in a final state 31 days ago | The buyer tries to write | The thread is read-only |
| CH12 | A reported message | Ops upholds the report three times for one account | The account enters review |
| CH13 | The Seller Assistant offers a reply | The seller taps nothing | Nothing is sent |
| CH14 | Any thread screen | The screen loads | The "Pay only through Wassla" banner is visible and the Simulation banner is visible in sandbox |

## Proposed catalog additions

Already added to the catalog by the coordinator (section N): BR-CHT-01 to BR-CHT-20 and BR-AI-14. Further proposals from this document:

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-CHT-21 | A voice note over 60 seconds is rejected before upload | 60 s | Keeps storage and abuse bounded |
| BR-CHT-22 | A seller may create at most 20 quick replies | 20 | Keeps the list usable |

## Open questions

- Retention of 24 months after the final order state needs the lawyer's confirmation (card chargeback windows differ by network).
- Whether image content must be scanned for IDs or card photos in v1.
- Whether WhatsApp may be used to notify buyers of a chat reply under the provider's policy.
- Whether a buyer who is blocked by three different sellers should be restricted platform-wide.
