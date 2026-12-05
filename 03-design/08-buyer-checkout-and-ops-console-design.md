# Buyer Checkout and Ops Console Design

**Purpose:** the layouts and behaviour of the two web surfaces: the buyer's checkout page (no account, no install) and the operations console used to review sellers and decide disputes.
**Owner:** P3 (buyer checkout) and P2 (ops console), with P3 for shared components and design system
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Design system](02-design-system.md) · [Navigation](03-information-architecture-and-navigation.md) · [Screen catalog](04-screen-catalog.md) · [User flows](05-user-flows.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Content and microcopy](07-content-and-microcopy.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Disputes, refunds and chargebacks](../01-business-logic/06-disputes-refunds-and-chargebacks.md) · [KYC, risk and fraud](../01-business-logic/07-kyc-risk-and-fraud.md)

Screens are `BY-xx` (buyer) and `OP-xx` (ops), defined in the [Screen catalog](04-screen-catalog.md). Both surfaces use the same design tokens and components as the app, with the web grid in the [Design system](02-design-system.md). In the sandbox both show the Simulation banner (BR-DEM-01).

---

# Part A. Buyer checkout (`apps/checkout-web`)

## A1. Goals and constraints

| Topic | Decision |
|---|---|
| Goal | Claire, a stranger to Wassla and to the seller, understands the offer, trusts it, pays the exact total, and later confirms or reports a problem, in two to three minutes on her phone |
| Technology | Mobile-first web, server-rendered so that the WhatsApp and social link preview shows the product (fixed technical choice, M-06, M-07) |
| Account | None. Identified by email and delivery address per order (glossary) |
| Minimum width | 360 px; single column up to 767 px; two columns from 768 px; content maximum 960 px |
| Languages | Arabic (darija, right-to-left), French, English, equal (`ADR-014`) |
| Environment | Simulation banner when sandbox (BR-DEM-01); every screen |
| Payment | On the partner's hosted page; Wassla never sees card data (BR-SEC-02) |
| Weight | The first view of BY-01 works without client scripts and is light: a budget of about 150 KB of markup, styles, scripts and fonts, plus one optimised product image `[PROPOSED]` |
| No dark patterns | No countdown pressure, no pre-ticked boxes, no hidden costs; a symmetrical "Decline" for each "Accept" |

## A2. Trust elements

Claire's fear is "paying and receiving nothing" (persona). Each trust element answers a specific fear.

| Fear | Element | Where | Notes |
|---|---|---|---|
| "Is this seller real?" | **Seller trust card:** first name, business name, city and country, verification level and completed orders (BR-REP-01) | BY-01, BY-03, BY-05 | No scores, no raw ID data |
| "Will I lose my money?" | **Protection explainer** in three steps: You pay; The bank holds your money; You confirm delivery and the seller is paid | BY-01, BY-03 | One short sentence per step; a "How it works" sheet gives more |
| "What if it never arrives?" | **Refund promise** stated plainly: if the order does not arrive, you can report a problem and be refunded under the dispute rules | BY-01, BY-05, BY-07 | Wording `[CONFIRM]` with legal; no absolute promise outside the rules (BR-DSP-07) |
| "Who holds the money?" | **Partner named** (sandbox: "Simulated bank") and the sentence that card details never reach Wassla | BY-03, footer | BR-SEC-02 |
| "Is the price final?" | **Exact total** in EUR, shown before any form and repeated on every step (BR-ORD-10, BR-FEE-02: the buyer pays exactly the displayed total) | BY-01 to BY-03 | Item, shipping and total as separate lines |
| "Is this page safe?" | HTTPS padlock is the browser's job; the page shows the Wassla mark, a "Help" link and a contact route | Header, footer | No fake security badges |
| "What if I need help?" | Persistent "Help" link to a short answers page and a support form with the order reference | Footer, errors | |
| "What happens next?" | Next step and date on every state (BR-UX-04 proposed) | BY-05, BY-06 | |
| "Is my data safe?" | Short privacy note at the data form: why we ask, who sees the address (the seller, for shipping), retention `[CONFIRM]` | BY-02 | GDPR applies to EU buyers (BR-SEC-10) |

## A3. Link preview card (the WhatsApp and social preview)

The preview is generated on the server from the link and is the first thing Claire sees (M-06).

| Element | Content |
|---|---|
| Image | The seller's product photo at a fixed 1.91 to 1 ratio, with the Wassla mark small in the bottom end corner; kept light (about 300 KB or less, to be verified against the messaging apps `[PROPOSED]`) |
| Title | "<Product> by <seller first name>" and the total in EUR |
| Description | "Pay safely: your money is held until you confirm delivery." |
| Language | The **link language**: the seller chooses it when creating the link (default from the language of the product text). The preview cannot adapt to each recipient because messaging apps fetch it once |
| Expired or unavailable link | The preview says "This link is no longer available" with no product data |
| Sandbox | The title is prefixed "Simulation" |
| Privacy | No buyer data; no seller phone number or full name |

The same card, at page width, is the header of BY-01 (see the link preview card in the design system).

## A4. Language detection and switching

| Step | Rule |
|---|---|
| 1 | A language the buyer saved earlier in this browser or in the private link from an email |
| 2 | The browser's language list: the first supported language (Arabic, French, English) |
| 3 | If none is supported (for example only German or Italian), the link language |
| 4 | If none is available, English |
| Switcher | In the header on every screen, each language written in its own script; switching keeps the form data and position; right-to-left flips immediately |
| Direction | Set from the language; mixed content follows the rules in [i18n](06-i18n-rtl-accessibility-and-voice-ux.md) section 2.3 (numbers, emails, addresses left-to-right) |
| Emails and receipts | In the language chosen at checkout |
| Italian and German buyers | Italy and Germany are allowed destinations (BR-ORD-12) but only Arabic, French and English are supported languages. These buyers see English or French; see Open questions |

## A5. Layouts

**Common frame (all screens)**

| Order | Block |
|---|---|
| 1 | Simulation banner (sandbox only), full width, not dismissible |
| 2 | Header: Wassla mark at the start, language switcher at the end |
| 3 | Step indicator for BY-02 to BY-04: "Details, Pay, Done" with words |
| 4 | Content, single column, 16 px margins |
| 5 | Sticky bottom bar with the total and the primary button (BY-01 to BY-03) |
| 6 | Footer: Help, privacy, terms, "Protected by our partner bank" statement |

**BY-01 Link page**

| Order | Block (mobile) | Desktop (768 px and up) |
|---|---|---|
| 1 | Product photo, fixed 4 to 3 ratio, reserved space (no layout shift) | Left column |
| 2 | Product name and short description | Left column |
| 3 | Price, shipping, **total** (large, tabular figures) | Right column, sticky purchase card |
| 4 | Seller trust card | Right column |
| 5 | Protection explainer, three steps | Right column |
| 6 | Seller policy and destination countries (expandable "Details") | Left column |
| 7 | Expiry date in words | Right column |
| 8 | Sticky "Buy now" with the total beside it | In the purchase card |

**BY-02 Delivery details**

| Order | Block | Notes |
|---|---|---|
| 1 | Collapsible order summary with the total | Always visible in the sticky bar |
| 2 | Fields: email, full name, country (France, Italy, Germany), street, postal code, city, phone (optional) | Visible labels; autocomplete types set; country first so the address format adapts; validation on blur, errors clear when valid |
| 3 | Privacy note | Short, with a link |
| 4 | Terms checkbox (unchecked) | Link to terms |
| 5 | "Continue to payment" | Enabled when valid; reason shown if not |

**BY-03 Pay hand-off**

| Order | Block |
|---|---|
| 1 | Summary card: product, quantity, shipping, **total** |
| 2 | Delivery address with "Change" |
| 3 | Statement of who holds the money and that card data never reaches Wassla |
| 4 | Protection explainer (short) |
| 5 | Sandbox note: "You will see a simulated payment page. No real card is accepted." |
| 6 | "Pay securely" (the button shows the total) |

**BY-04 Processing and return**

| Block | Content |
|---|---|
| Status | Icon, one-line state in words, and a calm sentence. Updates automatically; "Check again" button available |
| States | Confirming your payment; Paid (moves on by itself); Not completed (nothing charged, "Try payment again"); Unknown ("We are checking your payment. Please do not pay again.", with an email promised) |
| Reference | Short order reference for support |

**BY-05 Receipt and tracking**

| Order | Block |
|---|---|
| 1 | Order number, status chip and money line (colour, icon, words) |
| 2 | Next step and date |
| 3 | Order timeline with tracking when shipped |
| 4 | Order summary and receipt download |
| 5 | Action area: "It arrived" when shipped; "Cancel order" when the seller missed the deadline (BR-ORD-03); "I have a problem" |
| 6 | Seller trust card (compact) |
| 7 | Help and "Email me this page" |

**BY-06 Confirm arrival**: a summary, one paragraph on what confirming means ("<seller> will be paid"), the primary "Yes, it arrived" with a confirmation step, and "I have a problem" as the equal secondary action.

**BY-07 Report a problem**: reason as large radio options matching the decision table (did not arrive; not as described; arrived broken; changed my mind), a free-text box, photo upload slots with required markers where the decision table needs them, a "What happens next" block (release frozen, seller has 72 hours, decision within 5 working days, BR-DSP-01 to BR-DSP-03), and "Send report".

**BY-08 and BY-09**: an icon, one sentence on what happened, one sentence on what it means for the money (for errors), a primary action ("Back", "Try again", "Get help"), and the reference.

## A6. Private access to an order (no account)

| Topic | Decision `[PROPOSED]` |
|---|---|
| Access | An email after payment contains a private link to BY-05 for that order only |
| Token | Long, unguessable, tied to the order; not shown in logs (BR-SEC-06) |
| Lifetime | Valid while the order is open and for 90 days afterwards |
| Re-send | "Send me a new link" asks for the order email and always replies "If this email matches an order, we have sent a link", so nobody can test which emails exist |
| Actions | Confirm and report are available on the same link; sensitive steps (cancel, confirm) ask a second tap |
| Sharing risk | The page says "Anyone with this link can see this order. Do not share it." |

## A7. Accessibility and performance for the web checkout

| Area | Requirement |
|---|---|
| Standard | WCAG 2.2 AA (see [i18n and accessibility](06-i18n-rtl-accessibility-and-voice-ux.md) section 4) |
| Keyboard | Every step usable with the keyboard; visible focus; focus moved to the first error on failed submit; skip link |
| Screen readers | Landmarks and headings; each language span tagged; money-state changes announced; step indicator as an ordered list |
| Forms | Visible labels, instructions before fields, errors with icon and text, correct input types for email, phone and postal code, autofill supported |
| Contrast and size | Palette from the design system; body text 16 px minimum; targets 48 px |
| Zoom and reflow | Works at 200% text size and reflows without horizontal scroll |
| Motion | Reduced-motion respected; no animation beyond a 100 to 200 ms fade |
| Speed | Server-rendered; the first view needs no client script; images have fixed dimensions; fonts fall back to system fonts while loading |
| Cookies and tracking | Only strictly necessary storage by default (language, order session); any analytics requires an opt-in with an equally prominent "Decline" `[CONFIRM]` legal |
| Resilience | A refresh or back button never creates a second order or payment (BR-SEC-08) |

---

# Part B. Ops console (`apps/ops-console`)

## B1. Goals and principles

Inès, the ops agent, makes many decisions a day that affect real people's money. The console exists to make correct decisions fast and defensible.

| # | Principle | Consequence |
|---|---|---|
| O1 | **Decide with the rules in view.** | The decision table and the deadlines are always on screen when a decision is made. |
| O2 | **Nothing is hidden that affects a decision.** | Evidence, timeline and previous decisions are on the same screen or one click away. |
| O3 | **No button moves money by itself.** | Release follows confirmation or decision (BR-ORD-08); refunds follow a recorded decision; there is no "release now" or free refund. |
| O4 | **Recommendations assist, humans decide.** | AI panels are labelled "Recommendation, not a decision" (BR-AI-04). |
| O5 | **Everything is audited.** | Every view of personal data and every action is logged with who, what and when (BR-SEC-05). |
| O6 | **Deadlines are visible.** | Queues show age against the rule (24 hours for verification, 72 hours seller reply, 5 working days decision, 48 hours appeal). |
| O7 | **Dense but legible.** | 14 px minimum text, 40 px table rows, same tokens as the app. |
| O8 | **Fair by design.** | Reviewers see the same fields in the same order for every case; protected attributes are never used (BR-SCR-07 spirit). |

## B2. Layout shell

| Region | Content |
|---|---|
| Top bar | Wassla mark, environment indicator and Simulation banner (full width in sandbox), global search (order number, seller, email), user menu with language and sign-out |
| Sidebar | Navigation as in [Navigation](03-information-architecture-and-navigation.md) section 10, with counts per queue |
| Content | Breadcrumbs, title, filters, table or detail |
| Context panel (detail screens) | Case facts, deadlines, notes, audit trail for this case; collapsible |
| Minimum width | 1024 px; 12-column grid with 24 px margins and gutters |
| Language | English or French by default; Arabic available with right-to-left layout `[CONFIRM]` demand |

Common behaviours: stable URLs; saved filters; keyboard shortcuts (next case, previous case, open evidence) documented and switchable; sticky table headers; sortable columns announced to screen readers; empty states that say what to do ("No files waiting. Check again later or clear the filters").

## B3. Order queue (OP-03) and order detail (OP-04)

**Order queue**

| Column | Content |
|---|---|
| Order | Number (link) |
| Seller | Name, level chip |
| Buyer | First name and country |
| Amount | EUR with money display |
| State | Status chip (colour, icon, words, same mapping as the app) |
| Age and deadline | Time since the last change and the next timer (BR-ORD-03, BR-ORD-04, BR-ORD-05, BR-ORD-07) |
| Risk | Flag icon with words if a rule raised it (S-03) |

Filters: state, age band, deadline due within 24 hours, risk flag, country, seller. Default sort: nearest deadline first. Bulk actions limited to "Assign" and "Add flag"; there is no bulk money action.

**Order detail**

| Block | Content |
|---|---|
| Header | Order number, chip, money line, amounts (total, fee, net) |
| Timeline | The immutable event log (M-24) with actor and time; read-only |
| Ledger view | Postings for the order, read-only, with the balanced debit and credit lines (M-27) |
| Proof | Shipping photos, tracking, buyer confirmation log |
| People | Seller and buyer with masked contact details; "Reveal" shows a value after choosing a reason and writes to the audit log |
| Related | Dispute, seller profile, notes |
| Actions | Add note, flag order, open the dispute if one exists. No money buttons |

## B4. Dispute decision screen (OP-06)

**Layout**

| Zone | Content |
|---|---|
| Left | **Buyer's case:** reason, text, photos, date; delivery evidence (tracking) |
| Centre | **Seller's reply:** text, photos, tracking and pre-shipping photos; or "No reply yet" with the deadline |
| Right | **Decision panel:** the decision table with the row that matches the buyer's reason highlighted; outcome choice; effect preview; reason and note; "Record decision" |
| Top | Case header: order, amount, deadlines (seller reply 72 hours, decision 5 working days, appeal 48 hours, BR-DSP-02 to BR-DSP-04), role of the reviewer (first decision or appeal) |
| Bottom | Timeline of the case and previous decisions |

**The decision table on screen** (default outcomes from section E of the catalog; the screen adds what it checks and the effect on money)

| Reason | Evidence required | Default outcome | What the screen checks | Money effect preview |
|---|---|---|---|---|
| Did not arrive | Tracking shows not delivered or lost | Full refund; seller may submit evidence within 72 hours | Tracking status and date; whether the seller replied | Full refund; no fee (BR-FEE-06) |
| Arrived but not as described | Buyer photos and seller's pre-shipping photos | Wrong or empty item: full refund. Small difference: partial refund by agreement of both sides. | Both sets of photos opened; for a partial refund, that both sides agreed | Full refund (no fee), or partial refund: the fee applies to the amount actually released (BR-FEE-06) |
| Arrived broken | Buyer photos and carrier note | Full refund | Buyer photos opened; carrier note present | Full refund; no fee |
| Changed their mind | None | No refund, unless the seller's written policy shown on the link allows it | The policy text shown on the link at the time of purchase | No refund: release resumes with the 4% fee (BR-FEE-01); or refund if the policy allows |
| Buyer does not respond | None | Automatic release 5 days after delivery | Delivery date and window (BR-ORD-04) | Release with fee; not a manual decision |

The screen does not offer outcomes that the table does not allow for the selected reason. A different outcome needs "Escalate" to a senior reviewer with a written reason.

**Decision form**

| Field | Rule |
|---|---|
| Outcome | Full refund; Partial refund (amount required, with the buyer's and seller's agreement for "small difference"); No refund and release resumes; Request more evidence (extends the deadline for the side concerned) |
| Reason code | One of: not delivered; wrong or empty item; small difference agreed; broken in transit; changed mind, no policy refund; changed mind, policy allows refund; evidence insufficient, more requested; buyer contradicted by delivery evidence (counts toward BR-DSP-06) |
| Note | Required, in the reviewer's own words; this text is shown to both sides in plain language together with the outcome (principle: every decision shows its reason) |
| Evidence checklist | The evidence items the table needs must have been opened before "Record decision" is enabled |
| Effect preview | Amounts for buyer, seller and fee, before the reviewer confirms |
| Confirmation | A named confirmation: "Record: refund €80.00 to Claire for order #1042?" with a verb button "Record decision" and a safe "Go back" |

**Appeal** (BR-DSP-04): one per side within 48 hours; the console routes it to a different reviewer and does not show it in the first decider's queue; the appeal screen shows the first decision, its reason and the new evidence. Both reviewers' names are in the audit record.

**AI dispute helper (S-11):** a collapsible panel "Recommendation, not a decision" shows an evidence summary and a suggested outcome with the reason, and which evidence it used. It appears after the reviewer has opened the evidence. The reviewer must write the note in their own words. The audit log records whether the recommendation was followed (BR-AI-11). Text from buyers or documents is displayed as data and never as instructions (BR-AI-05).

```mermaid
flowchart TD
    A["OP-05 Dispute queue"] --> B["OP-06 Open case"]
    B --> C["Open all required evidence"]
    C --> D["Read decision table row for the reason"]
    D --> E["Optional: open recommendation panel"]
    E --> F["Choose outcome and reason code"]
    D --> F
    F --> G{"Outcome allowed by the table?"}
    G -->|"No"| H["Escalate to senior reviewer with written reason"]
    G -->|"Yes"| I["Write note in own words and see effect preview"]
    I --> J["Named confirmation: Record decision"]
    J --> K["Both sides told the outcome and the reason"]
    K --> L{"Appeal within 48 hours?"}
    L -->|"Yes"| M["Different reviewer decides"]
    L -->|"No"| N["Case closed"]
    M --> N
```

## B5. KYC review (OP-08) with the AI pre-check panel

**Layout**

| Zone | Content |
|---|---|
| Left | **Document viewer:** ID front and back, selfie, RIB paper, proof of activity; zoom, rotate, side-by-side ID and selfie; files fetched by signed links that expire in 10 minutes with a "Reload file" button (BR-SEC-04) |
| Centre | **Checklist and AI pre-check panel** (below) |
| Right | **Decision panel:** requested level, decision, reasons, note, SLA timer |
| Top | Seller name, level requested, submission time, age against 24 hours (BR-KYC-01) |

**AI pre-check panel (S-12)**

| Item | What it shows | Notes |
|---|---|---|
| Image quality | Per photo: blur, glare, cropped edges, resolution | Pass, warn or fail with a one-line reason and the crop highlighted |
| Document type | Detected type against the type the seller chose | Mismatch is flagged |
| Data consistency | Name and date on the document compared with the profile the seller entered | Differences listed side by side |
| Face match | A similarity indicator between selfie and ID photo | Presented as an indicator, never as proof; method and threshold `[CONFIRM]` with P2 and P4 |
| RIB holder | Account holder name compared with the verified person (BR-KYC-02) | Mismatch blocks approval until resolved |
| Duplicates | Whether the same document or RIB appears on another account | Link to the other account profile |
| Summary | "Recommendation, not a decision" with the suggested action and reasons (BR-AI-04) | Collapsible; unavailable state: "Pre-check is not available. Review manually." (BR-AI-12) |

**Decision options:** approve the requested level; ask for a new photo (choose which one, with a reason template); reject with a reason. Each reason is shown to the seller in plain language in the app (a rejection always shows the reason and a one-tap retake). The L1 to L2 upgrade is automatic when conditions are met and Ops has seen the proof of activity (BR-KYC-03); Ops sees the proof and the three released orders on one screen. Sensitive fields (ID number, RIB) are masked; "Reveal" requires choosing a reason and is logged (BR-SEC-05).

```mermaid
flowchart LR
    A["OP-07 Queue: oldest first"] --> B["OP-08 Open file"]
    B --> C["Review documents in viewer"]
    C --> D["Read AI pre-check panel"]
    D --> E{"Decision"}
    E -->|"Approve"| F["Level granted: seller notified"]
    E -->|"Ask new photo"| G["Reason template: seller retakes"]
    E -->|"Reject"| H["Reason shown to seller"]
    E -->|"Unclear or high risk"| I["Escalate to compliance"]
    G --> B
```

## B6. Audit viewer (OP-11)

| Aspect | Design |
|---|---|
| Purpose | Prove who did what and when, including Ops access to personal data (BR-SEC-05) and every agent action (BR-AI-11) |
| Columns | Time (UTC and Africa/Tunis), actor (seller, buyer, Ops user, agent, system), action, object (order, seller, dispute, file), outcome, source (screen or API), and for agents the tool and model version |
| Filters | Actor, role, object type and ID, action type, date range, outcome; free text on IDs |
| Detail drawer | Full record, previous value and new value (without raw personal data, BR-SEC-06), related records |
| Immutability | The log is append-only; the viewer has no edit or delete; corrections are new entries |
| Export | CSV or PDF for Compliance and Admin; the export itself is logged; large exports run in the background |
| Views of personal data | "Revealed ID number for order #1042, reason: duplicate check" is an audit line |
| Speed | Server-side paging; filters applied before loading rows |
| Partner analyst | Read-only view of a defined subset, with no personal data beyond what the agreement allows `[CONFIRM]` |

## B7. Roles and permissions

Roles follow the personas and the glossary (Ops, Admin, partner analyst). Authoritative matrix:

| Permission | Ops agent | Senior reviewer | Compliance | Admin | Partner analyst |
|---|---|---|---|---|---|
| View orders and timelines | Yes | Yes | Yes | Yes | Read-only, reduced fields |
| Add note, flag order | Yes | Yes | Yes | No | No |
| Decide a dispute (first instance) | Yes | Yes | No | No | No |
| Decide an appeal (not own earlier decision, BR-DSP-04) | No | Yes | No | No | No |
| View dispute cases | Yes | Yes | Read-only | Read-only | Read-only |
| Review KYC files and decide L1 | Yes | Yes | Yes | No | No |
| Decide L2, L3 and high-risk files | No | Yes | Yes | No | No |
| Reveal masked values (with reason, logged) | Limited fields | Yes | Yes | No | No |
| Change a seller's limit | No | Yes | Yes | No | No |
| Move a seller to review or clear review | Request | Yes | Yes | No | No |
| View wallet and card summary of a seller (read-only) | Yes | Yes | Yes | No | No |
| Resolve manual review and risk cases (OP-10) | No | Yes | Yes | No | No |
| View reconciliation status | Yes | Yes | Yes | Yes | Yes |
| View audit log | No | No | Yes | Yes | Yes (subset) |
| Export audit log | No | No | Yes | Yes | No |
| Manage users and roles, reset MFA | No | No | No | Yes | No |
| Release or refund money outside a rule or decision | No one | No one | No one | No one | No one |

**Safeguards**

| Safeguard | Rule |
|---|---|
| Authentication | MFA for every user; sign-in on OP-01 |
| Session | Idle time-out after 15 minutes with a warning one minute before; draft decisions saved `[PROPOSED]` |
| Least privilege | New users start as Ops agent or Partner analyst; elevation is an Admin action that is logged and notifies the other admins |
| Four eyes | Appeals by a different reviewer (BR-DSP-04); role changes and audit exports are visible to all admins; limit changes record a reason |
| No self-service on own cases | A user cannot review an account or order they are personally linked to (declared conflict) `[PROPOSED]` |
| Data minimisation | Each role sees only the fields it needs; masked by default (BR-CON-03, BR-SEC-05) |
| Last admin | The last remaining Admin cannot be removed or demoted |
| Offline | The console has no offline mode; with no connection it blocks decisions and says why |

## B8. Ops console accessibility, language and performance

| Area | Requirement |
|---|---|
| Accessibility | WCAG 2.2 AA; full keyboard use; focus visible; tables with headers and sortable column announcements; status chips with icon and words; dialogs trap and return focus |
| Language | English and French at first; Arabic with right-to-left available if needed `[CONFIRM]` |
| Dates | Africa/Tunis with a UTC toggle; deadlines in hours and days with absolute time |
| Performance | Server-side paging, filters before rows, skeleton rows, images and documents loaded on demand |
| Measures | Median and 90th percentile time to decision; share of verification files reviewed within 24 hours; disputes decided within 5 working days; share of appeals overturned (a fairness signal); share of AI recommendations followed |

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-BUY-02 | The buyer's private order link is valid while the order is open and afterwards for a fixed time; re-send never reveals whether an email has an order | 90 days after closure | Access without an account; privacy |
| BR-BUY-03 | The link preview language is chosen by the seller when creating the link (the link language) | One of ar-TN, fr, en | Previews cannot adapt to each recipient; needs a field on SC-11 |
| BR-BUY-04 | Buyer language order: saved choice, browser list among supported languages, link language, English | As section A4 | Predictable language |
| BR-OPS-01 | Ops roles and permission matrix | As section B7 | Authoritative roles and least privilege |
| BR-OPS-02 | A dispute decision requires a reason code, a note in the reviewer's own words and review of the required evidence; the decision screen offers only outcomes the table allows, and anything else is escalated | As section B4 | Fair, defensible decisions (BR-DSP-03) |
| BR-OPS-03 | The AI recommendation is shown after the evidence is opened, is labelled as a recommendation, and whether it was followed is logged | As sections B4 and B5 | Reduces anchoring; supports BR-AI-04 and BR-AI-11 |
| BR-OPS-04 | Ops console idle session time-out | 15 minutes | Protects personal data |
| BR-OPS-05 | Revealing a masked value requires a reason and is written to the audit log | Always | Strengthens BR-SEC-05 |

---

## Open questions

1. Italy and Germany are allowed destinations (BR-ORD-12) but Italian and German are not supported languages. Should the checkout add Italian and German later, or is English and French enough for the pilot?
2. May the seller choose the link language on SC-11 (BR-BUY-03)? The screen catalog entry for SC-11 includes the field.
3. Face-match method and threshold for the KYC pre-check, and whether it may be shown to Ops at all `[CONFIRM]` with the lawyer and P4.
4. Does the partner analyst receive a console login, or a separate report export (BR-OPS-01)?
5. Is the 90-day post-closure validity of the buyer's private link acceptable under GDPR retention advice `[CONFIRM]`?
6. Who owns the console components that are not shared with the app (tables, filters): P2 or P3? Proposed: P2 builds, P3 reviews against the design system.
