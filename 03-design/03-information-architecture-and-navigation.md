# Information Architecture and Navigation

**Purpose:** how the seller app, the buyer checkout and the ops console are organised, how people move between screens, and who sees what.
**Owner:** P3 (Experience)
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Design system](02-design-system.md) · [Screen catalog](04-screen-catalog.md) · [User flows](05-user-flows.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md)

Screen IDs (`SC-xx`, `BY-xx`, `OP-xx`) are defined in [Screen catalog](04-screen-catalog.md).

---

## 1. Navigation principles

| # | Principle | Consequence |
|---|---|---|
| N1 | The seller's daily questions are: "Did someone pay? What must I do? How much can I take out?" | Home, Orders and Wallet are always one tap away. |
| N2 | Creating a link is the core action, the one that earns money. | It has a permanent, centred, always-visible action in the tab bar. |
| N3 | Few choices at the top level. | At most five bottom slots (including the central action); everything else is reached from Home or the profile hub. |
| N4 | Voice is first-class for darija sellers. | The Assistant is a tab, and voice entry appears inside the forms where it saves time. |
| N5 | Locked is better than hidden. | Features above the seller's level are visible, greyed with the reason and the next step ("Unlock with level 2"). |
| N6 | The same destination is reachable from a notification, a deep link and the app. | Every notification maps to one screen ID. |
| N7 | Tabs keep their place. | Switching tabs never resets the stack; tapping the active tab returns to its root and scrolls to top. |
| N8 | Right-to-left is the primary layout. | Tab order, back arrows and chevrons mirror; see [i18n](06-i18n-rtl-accessibility-and-voice-ux.md). |

---

## 2. Seller app map

```mermaid
flowchart TD
    A["App start"] --> B{"Signed in?"}
    B -->|"No"| C["Onboarding: SC-01 to SC-04"]
    B -->|"Yes, app lock on"| D["Unlock"]
    B -->|"Yes"| H
    D --> H
    C --> H["SC-10 Home"]
    H --> T1["Tab: Orders SC-15"]
    H --> T2["Centre action: New link SC-11"]
    H --> T3["Tab: Wallet SC-20"]
    H --> T4["Tab: Assistant SC-35"]
    H --> P["Avatar: Settings SC-44"]
    H --> BELL["Bell: Notification centre SC-43"]
    H --> TOOLS["Home tools"]
    T1 --> O1["SC-16 Order detail"]
    O1 --> O2["SC-17 Add shipping details"]
    O1 --> O3["SC-18 Dispute detail"]
    O3 --> O4["SC-19 Respond and appeal"]
    T2 --> L1["SC-12 Link ready and share"]
    L1 --> L2["SC-13 Links list"]
    L2 --> L3["SC-14 Link detail"]
    T3 --> W1["SC-21 Transaction history"]
    W1 --> W2["SC-22 Receipt detail"]
    T3 --> W3["SC-23 Withdraw"]
    T3 --> W4["SC-24 Top up"]
    T3 --> W5["SC-25 Card intro and issue"]
    W5 --> W6["SC-26 Card home"]
    W6 --> W7["SC-27 Card payment approval"]
    T4 --> A1["SC-36 Voice capture"]
    A1 --> A2["SC-37 Review and confirm draft"]
    TOOLS --> K1["SC-28 Books overview"]
    K1 --> K2["SC-29 Entry form and detail"]
    TOOLS --> K3["SC-30 Inventory list"]
    K3 --> K4["SC-31 Product stock detail"]
    TOOLS --> K5["SC-32 Customers list"]
    K5 --> K6["SC-33 Customer detail"]
    K6 --> K7["SC-34 Collections reminders approval"]
    TOOLS --> R1["SC-38 Passport"]
    TOOLS --> R2["SC-39 Scores"]
    R2 --> R3["SC-40 Score explanation"]
    R1 --> R4["SC-41 Share file with partner"]
    R4 --> R5["SC-42 Consents list"]
    P --> S1["SC-45 Profile and business"]
    P --> S2["SC-46 Payout and currency"]
    P --> S3["SC-47 Security and devices"]
    P --> S4["SC-05 Verification hub"]
    S4 --> S5["SC-06 to SC-09 capture and proof"]
    P --> S6["SC-48 Help and support"]
    P --> S7["SC-49 About, terms and environment"]
    P --> S8["SC-42 Consents list"]
```

### 2.1 Information architecture in a table

| Area | Screens | Reached from | Build phase |
|---|---|---|---|
| Onboarding and sign-in | SC-01 to SC-04 | First launch, sign-out | Must (M-01, M-02) |
| Verification | SC-05 to SC-09 | Home next-step card, profile hub, any limit message | Must (M-03, M-04) |
| Home | SC-10 | Tab "Home", launch | Must (M-19) |
| Links | SC-11 to SC-14 | Centre action, Home, Orders | Must (M-05, M-06) |
| Orders and shipping | SC-15 to SC-17 | Tab "Orders", notifications | Must (M-11, M-18) |
| Disputes | SC-18, SC-19 | Order detail, notifications | Must minimal (M-25), Should full (S-04) |
| Wallet | SC-20 to SC-24 | Tab "Wallet" | Must history and payout (M-16, M-18), Should wallet (S-08) |
| Card | SC-25 to SC-27 | Wallet, Home tools | Could (C-01) |
| Books, stock, customers | SC-28 to SC-34 | Home tools, Assistant | Should (S-02, S-07, S-10) |
| Assistant and voice | SC-35 to SC-37 | Tab "Assistant", create-link voice entry | Should (S-06, S-09) |
| Passport, scores, sharing | SC-38 to SC-42 | Home tools, profile hub | Should and Could (S-13, C-06, C-07, C-08) |
| Notifications | SC-43 | Bell on top-level screens | Must (M-20) |
| Settings and help | SC-44 to SC-49 | Avatar | Must and Could (M-02, S-14, C-05) |

---

## 3. Bottom tabs and the primary action

**Rule:** at most five slots. The centre slot is an action, not a destination.

### 3.1 The five slots

| Slot (visual order, left-to-right in left-to-right layouts; mirrored in right-to-left) | Label (English) | Label (darija) `[CONFIRM]` | Content | Badge |
|---|---|---|---|---|
| 1 | **Home** | الرئيسية | SC-10: balance summary, what needs action, next step, tools | None |
| 2 | **Orders** | الطلبيات | SC-15: orders and links in two segments ("Orders", "Links"); order and link detail | Number of orders needing the seller's action |
| 3 (centre, raised) | **New link** | رابط جديد | Opens SC-11 (create link); not a tab | None |
| 4 | **Wallet** | المحفظة | SC-20: balances, history, withdraw, top-up, card entry | Dot when a withdrawal needs attention |
| 5 | **Assistant** | المساعد | SC-35: text chat with a prominent voice button | None |

In a right-to-left layout the order is mirrored: Home sits at the start (right edge). The centre action stays in the centre.

### 3.2 Why this arrangement

| Decision | Reason |
|---|---|
| Home first | Answers the three daily questions without navigation. |
| Orders second | The order is the unit of trust and the thing the seller must act on (ship, answer a dispute). |
| Centre "New link" | The core action, thumb reachable, labelled with text and a plus icon. Supports the target of a first link in under two minutes (BR-DEM-04). |
| Wallet fourth | Money questions: balance, history, withdraw. |
| Assistant fifth | A differentiator (darija voice) with its own place, instead of a floating button that overlaps lists and causes layout shift. |
| Books, Customers, Inventory, Card, Passport, Scores not in the bar | They are periodic, not daily. They sit in the "Tools" grid on Home. Putting them in the bar would exceed five slots or push the core action out. |

**Alternatives rejected**

| Alternative | Why not |
|---|---|
| Six or more tabs, or a "More" tab | Exceeds the five-slot rule and hides important destinations behind a generic label that low-literacy users do not understand. |
| A floating mic button over all screens | Overlaps content, shifts layout on small screens and is easy to tap by mistake. |
| Books as a tab | Should-level and weekly use; Home tools are sufficient. Reconsider after usability round 2. |

### 3.3 Feature flags change the bar, not the structure

| Build | Bar | Note |
|---|---|---|
| Must only (before S-09) | Home, Orders, New link, Wallet (four slots, centre action kept in the middle) | The Assistant slot is simply absent; no empty tab |
| Should (S-09 live) | Home, Orders, New link, Wallet, Assistant | Full bar |
| Sandbox | Same as the build above, with the Simulation banner above the app bar | Banner is not part of the bar |

### 3.4 Behaviour of the tab bar

1. Each tab keeps its own back stack; tapping the active tab pops to its root, then scrolls to top.
2. The bar is hidden on full-screen capture (SC-06, SC-07, SC-36), during keyboard entry on forms, and on SC-27 (payment approval).
3. Every slot has an icon and a text label (never icon only), a 48 dp-plus target and an accessible name including the badge count ("Orders, 2 need action").
4. Selection is shown by a filled icon, a teal label and a 2 dp indicator bar (not by colour alone).
5. The centre action opens SC-11 as a full screen (so the form has room and the keyboard does not fight a sheet). After sharing, the back stack returns to the tab where the seller started.
6. No more than one badge number per slot; "99+" caps.

### 3.5 The "New link" action

| Aspect | Decision |
|---|---|
| Presence | Centre of the tab bar on all tab roots (Home, Orders, Wallet, Assistant). Not shown on detail screens (it would compete with the screen's own primary action); a "New link" button also appears in the Orders empty state and in Home's next-step card. |
| Entry mode | Opens the create-link screen with the voice button first when voice (S-06) is available and the typed form always visible beneath it. |
| At level L0 | Creates a draft link only; the share step explains that sharing opens after verification (BR-LNK-01 proposed; L0 cannot receive any payment). |
| Over limit | The form blocks a total above the per-order limit with the explanation and next level (BR-KYC-04). |
| Accessibility | Accessible name "New link"; works as a normal tab-bar button with the keyboard. |

---

## 4. Where the Assistant lives

| Entry point | Behaviour |
|---|---|
| **Tab "Assistant" (SC-35)** | Main home of the assistant: chat history, suggestion chips ("Record a sale", "How much did I sell this week?", "Create a link"), the large voice button, the "Type instead" field. |
| **Voice on "New link" (SC-11)** | A large voice button at the top of the form ("Tell me what you sell"). The answer fills the form and opens SC-37 to confirm. No chat is shown. |
| **Voice on Books (SC-28, SC-29)** | A compact voice button beside "Add entry" for quick sales and expenses; result confirmed on SC-37. |
| **Home "Ask Wassla" card (SC-10)** | One card with the microphone and an example sentence; opens SC-36 directly. |
| **Contextual help** | On SC-16 (order), SC-23 (withdraw) and fee explanations a link "Explain this" opens the assistant with the context attached (read-only explanation). |
| **Notifications** | Collections batch ready (S-10) opens SC-34, not the chat. |

**Rules**

1. The assistant never completes a change in chat. Any creation, change, sharing or money step ends on SC-37 or the relevant screen with an explicit verb button (BR-AI-03).
2. Voice results always pass through SC-37 "Review and confirm".
3. If the language model is down or voice is unavailable, the voice button shows "Voice is not available, type instead" and the typed form and chat remain (BR-AI-12).
4. The assistant has no entry on the buyer page or in the ops console.
5. The Assistant tab never shows an empty chat: first use shows three suggestion chips and a one-line explanation of what it can and cannot do (no tax, legal or investment advice, BR-AI-10).

---

## 5. Home structure (SC-10)

| Order | Block | Notes |
|---|---|---|
| 1 | Simulation banner (sandbox only) | Above the app bar (BR-DEM-01) |
| 2 | App bar: avatar (settings), language chip, notification bell | Bell shows unread count |
| 3 | Balance card (Available; Held for open orders; In transit to bank) | Hide-balance toggle (privacy) |
| 4 | "What needs your action" list (max 3, "See all" goes to Orders filtered) | Ship now, reply to a problem, verify identity |
| 5 | Next best step card (one only) | For example "Verify your identity to receive payments" |
| 6 | Recent orders (3) | Order cards |
| 7 | Tools grid: Books, Inventory, Customers, Card, Passport, Scores | Locked items show lock icon and reason (N5) |
| 8 | "Ask Wassla" card | Microphone with an example sentence |

Rule: the primary button on Home is the centre "New link" action; the screen has no second filled button.

---

## 6. Profile hub (avatar)

The avatar opens SC-44 (Settings home), which is the profile hub. It groups:

| Group | Destinations |
|---|---|
| My account | SC-45 Profile and business, SC-05 Verification hub (level and limits), SC-46 Payout and currency |
| Safety | SC-47 Security and devices, SC-42 Consents list |
| Preferences | Language and text size (inline controls on SC-44), notification preferences (inline section on SC-44), the sandbox/environment indicator |
| Help | SC-48 Help and support, SC-49 About, terms and environment |

---

## 7. Navigation rules

| Rule | Detail |
|---|---|
| Back | System back and the app bar back arrow behave identically; in right-to-left the arrow points toward the end. Back never loses a draft. |
| Stack depth | Maximum four levels deep from a tab root. Deeper flows are modal or stepper flows. |
| Modal versus push | Short choices and confirmations are bottom sheets. Multi-field tasks are pushed screens. Capture is full-screen modal. |
| Steppers | KYC capture (SC-06 to SC-08) and onboarding show "Step x of y" and allow back without data loss. |
| Unsaved changes | Leaving a form with unsaved input saves a draft automatically; no "discard changes?" dialog unless the draft cannot be saved. |
| Confirmation after money action | After withdraw, ship and similar actions, the user lands on the detail screen with the updated status chip, not on a dead-end success page. |
| Offline | Cached screens open; actions that need the network show "Needs internet". Queued items appear in their lists as "Waiting to send" (see [user flows](05-user-flows.md), offline entry sync). |
| App lock | If biometric or device lock is on (S-14), the app asks on launch and after 5 minutes in the background `[PROPOSED]`; deep links wait for the unlock and then continue. |
| Session expiry | Expired session returns to SC-02 with a message "Please sign in again. Your data is safe." and then continues to the original destination. |
| Language switch | Switching language reloads the same screen in the new direction and keeps the draft. |

---

## 8. Deep links

Deep links open a specific screen from a notification, a message or a web page. The domain and the app-link set-up are decided with infrastructure `[CONFIRM]`.

| Destination | Trigger | Link pattern (concept) | Screen |
|---|---|---|---|
| Order | Push "Claire paid", reminders, release | orders / order id | SC-16 |
| Add shipping | Push "Ship by 10 Dec" | orders / order id / ship | SC-17 |
| Dispute | Push "Problem reported" | orders / order id / dispute | SC-18 |
| Dispute reply | Push "Reply within 72 hours" | orders / order id / dispute / respond | SC-19 |
| Link detail | Push "Link expires tomorrow" | links / link id | SC-14 |
| Verification result | Push "Identity approved or needs a new photo" | verification | SC-05 |
| Withdrawal receipt | Push "Withdrawal sent" | wallet / transactions / transaction id | SC-22 |
| Card approval | Push "Approve this payment" | card / approvals / approval id | SC-27 |
| Collections batch | Push "Reminders ready to approve" | customers / reminders | SC-34 |
| Consent expiring | Push "Sharing ends in 3 days" | consents | SC-42 |
| Scores | Push "Your score is ready" | scores | SC-39 |
| Passport | Passport ready | passport | SC-38 |
| Notification centre | Any | notifications | SC-43 |

**Rules**

1. A deep link for another account, a deleted object or an expired object shows "This is not available" with a button to the nearest list, never an error page.
2. Authentication first: sign-in (and app lock) then continue to the destination.
3. Deep links carry identifiers only, never amounts or names (privacy, BR-SEC-06).
4. A payment link (the seller's shared link, `BY-01`) always opens in the browser, never in the app, even on a seller's phone, so the seller sees what the buyer sees.
5. The ops console and buyer pages have normal web URLs (see sections 10 and 11).

---

## 9. Notification centre (SC-43)

| Aspect | Decision |
|---|---|
| Purpose | A durable inbox of everything the app told the seller, including push, SMS or WhatsApp messages that could be missed. Supports M-20. |
| Access | Bell in the app bar of Home, Orders, Wallet; badge with unread count; accessible name "Notifications, 3 unread". |
| Groups | "Needs action" (pinned), "Money" (payments, releases, withdrawals, refunds), "Orders" (shipping, delivery, disputes), "Account" (verification, security, consent), "Tips" (Books, Academy; off by default for marketing). |
| Item | Icon, title, one line, relative time, unread dot (with words "New" for screen readers), optional action button. Tap opens the deep link destination. |
| Money items | Always carry the money-state chip (BR-UX-01). |
| Actions | "Mark all as read"; swipe or button to dismiss non-actionable items. "Needs action" items cannot be dismissed until the action is done or expired. |
| Retention | Items are kept 90 days then removed from the list; the records remain in order history `[PROPOSED]`. |
| Empty | "No notifications yet. When someone pays or a deadline is near, you will see it here." Button "Create a link". |
| Offline | Shows cached items; new ones arrive on reconnect. |
| Preferences | Channel and category toggles on SC-44; mandatory messages (money state, security, dispute deadlines) cannot be turned off, only their channel can be chosen. Catalogue of messages in [notifications catalog](../01-business-logic/11-notifications-catalog.md). |
| Simulation | In the sandbox each item carries a small "Simulation" tag. |

---

## 10. Ops console navigation

Desktop web (apps/ops-console). Persistent left sidebar (start side in right-to-left if the console is shown in Arabic; the default console language is English or French, with Arabic available), top bar with global search, environment indicator and user menu.

```mermaid
flowchart LR
    S["Sidebar"] --> O2["OP-02 Overview"]
    S --> Q["Orders: OP-03 queue"]
    Q --> O4["OP-04 Order detail"]
    S --> D["Disputes: OP-05 queue"]
    D --> D6["OP-06 Decision screen"]
    S --> K["Verification: OP-07 queue"]
    K --> K8["OP-08 KYC review"]
    S --> SP["Sellers: OP-09 profile via search"]
    S --> M["OP-10 Manual review and risk alerts"]
    S --> A["OP-11 Audit log"]
    S --> R["OP-12 Roles and users"]
    O4 --> D6
    K8 --> SP
    D6 --> SP
    M --> O4
```

| Sidebar item | Screens | Visible to |
|---|---|---|
| Overview | OP-02 | All roles |
| Orders | OP-03, OP-04 | Ops agent, Senior reviewer, Compliance, Partner analyst (read-only) |
| Disputes | OP-05, OP-06 | Ops agent, Senior reviewer, Compliance (read-only), Partner analyst (read-only) |
| Verification | OP-07, OP-08 | Ops agent, Senior reviewer, Compliance |
| Sellers | OP-09 | Ops agent, Senior reviewer, Compliance, Partner analyst (limited fields) |
| Manual review | OP-10 | Senior reviewer, Compliance |
| Audit log | OP-11 | Compliance, Admin, Partner analyst |
| Roles and users | OP-12 | Admin |
| Sign-in | OP-01 | Everyone (before access) |

Navigation rules for the console: breadcrumbs on detail screens; queues remember filters and sort; keyboard shortcuts for next and previous case; every screen has a stable URL; the Simulation banner spans the full width in the sandbox; each queue shows count and the oldest item's age so that deadlines (BR-KYC-01 24 hours, BR-DSP-03 five working days) are visible. Layout details are in [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md).

---

## 11. Buyer page structure

The buyer has no app and no account. The checkout is a short linear sequence with a persistent header (language switcher, Wassla mark, Simulation banner in sandbox) and a persistent trust footer.

```mermaid
flowchart LR
    A["BY-01 Link page"] --> B["BY-02 Delivery details"]
    B --> C["BY-03 Pay hand-off"]
    C --> D["Partner hosted payment page"]
    D --> E["BY-04 Processing and return"]
    E --> F["BY-05 Receipt and tracking"]
    F --> G["BY-06 Confirm arrival"]
    F --> H["BY-07 Report a problem"]
    A --> X["BY-08 Expired or unavailable"]
    C --> Y["BY-09 Error"]
    E --> Y
```

| Rule | Detail |
|---|---|
| Entry | Seller's link opened from WhatsApp, social media, QR code or a message; server-rendered so the preview shows the product (M-06). |
| Progress | A three-step indicator for "Details, Pay, Done". BY-01 is step 0 (the offer). |
| Return access | After paying, the buyer receives an email with a private link to BY-05 (no account). The link shows only that order. Token lifetime and re-send `[PROPOSED]` in [file 08](08-buyer-checkout-and-ops-console-design.md). |
| Back and refresh | Refreshing never creates a second order or a second payment (BR-SEC-08); a refresh after payment shows BY-04 or BY-05. |
| Language | Detected from the browser, overridable at any time; the choice persists in the session and in later emails. |
| No tab bar | A single column with a sticky bottom action. |

---

## 12. Role-based visibility

### 12.1 Seller app by verification level

Locked features are visible with the reason (N5). Levels and limits come from section D of the catalog.

| Feature or screen | L0 | L1 | L2 | L3 |
|---|---|---|---|---|
| Browse app, Home, settings | Yes | Yes | Yes | Yes |
| Create draft link and preview (BR-LNK-01) | Yes | Yes | Yes | Yes |
| Share link and receive payments | Locked: "Verify your identity" | Yes, limits L1 | Yes, limits L2 | Yes, limits L3 |
| Orders, shipping, disputes | Empty states only | Yes | Yes | Yes |
| Wallet balance, history, withdrawal to own RIB (BR-WAL-06) | Hidden balance 0 | Yes | Yes | Yes |
| Top-up (BR-WAL-07) | Locked | Locked: "Level 2 needed" | Yes | Yes |
| Virtual card (BR-CRD-01) | Locked | Locked: "Level 2 needed" | Yes | Yes |
| Books, inventory, customers | Yes (own data, no payment link needed) | Yes | Yes | Yes |
| Assistant and voice | Yes (no money steps) | Yes | Yes | Yes |
| Passport (BR-PAS-01) | Locked: data requirements shown | Per data | Per data | Per data |
| Scores (BR-SCR-01, BR-SCR-02) | "Not enough data" with what is missing | Per data | Per data | Per data |
| Share file with partner (BR-CON-01) | Locked | Per data | Per data | Per data |

### 12.2 Seller team roles (Could)

With the business account (C-02) `[PROPOSED]`:

| Role | Can do | Cannot do |
|---|---|---|
| Owner | Everything, including withdrawal, card, settings, roles | |
| Staff | Create links, add shipping, reply to buyers' issues, add Books entries | See wallet balance, withdraw, card, consents, roles |

Until C-02 exists, each account has one owner and the roles are not shown.

### 12.3 Ops roles

| Role | Orders | Disputes | Verification | Sellers | Manual review | Audit | Users and roles |
|---|---|---|---|---|---|---|---|
| Ops agent | View, add note | Decide first-instance | Review and decide | View, set flags | No | No | No |
| Senior reviewer | View, add note | First-instance and **appeal** (not own decision, BR-DSP-04) | Decide, escalate | View, set flags and limits | Yes | No | No |
| Compliance | View | View | Decide high-risk | View | Yes | View and export | No |
| Admin | View | View | View | View | View | View and export | Manage |
| Partner analyst | View (read-only, reduced fields) | View (read-only) | No | Limited fields | No | View | No |

The authoritative role and permission matrix, including audit, is in [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md).

### 12.4 Buyer

No roles. Access to an order is by the private link sent by email. The buyer cannot see any other order, and the seller cannot see the buyer's full card or payment data (BR-SEC-02).

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-NAV-01 | The seller app bottom bar has at most five slots, including the central "New link" action | Five | Navigation simplicity |
| BR-NAV-02 | The seller's own payment link always opens in the browser, never in the app | Always | The seller sees what the buyer sees |
| BR-NAV-03 | App lock is requested after a period in the background | 5 minutes | Balance of safety and convenience (with S-14) |
| BR-NTF-01 | Notification centre retains items for a fixed time | 90 days | Inbox size and privacy |
| BR-NTF-02 | Money, security and dispute-deadline notifications are mandatory; the seller may choose their channel but not turn them off | Mandatory | Trust and safety |
| BR-NAV-04 | Features above the seller's level are shown locked with the reason and next step, not hidden | Locked, not hidden | Clarity and motivation |

---

## Open questions

1. Is the Assistant tab acceptable as a top-level slot when S-09 is a Should item and may slip? The bar adapts (section 3.3), but the team must confirm.
2. Domain and app-link configuration for deep links and the buyer page `[CONFIRM]` (infrastructure decision).
3. Does the seller team role (section 12.2) enter the pilot scope, or stay a later Could (C-02)?
4. Should Books become a tab after usability round 2 if sellers use it daily?
5. Should the ops console default language be French or English, and does Inès need Arabic?
