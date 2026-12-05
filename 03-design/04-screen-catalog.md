# Screen Catalog

**Purpose:** every screen of the seller app, the buyer checkout and the ops console, with its purpose, entry points, data, actions, states and the features and rules it serves.
**Owner:** P3 (Experience)
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Design system](02-design-system.md) · [Navigation](03-information-architecture-and-navigation.md) · [User flows](05-user-flows.md) · [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md) · [Content and microcopy](07-content-and-microcopy.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md)

**Totals:** 49 seller screens (`SC-01` to `SC-49`), 9 buyer screens (`BY-01` to `BY-09`), 12 ops screens (`OP-01` to `OP-12`). The seller count is above the "about 40" target; 41 of the 49 serve Must or Should features, and 8 (SC-25 to SC-27, SC-39 to SC-42, SC-48) belong to Could items (card, scores, sharing, help) that are built only after the Should wave.

---

## 1. How to read this catalog

### 1.1 Columns

| Column | Meaning |
|---|---|
| ID and screen | Screen ID, name, and the archetype in brackets, with the purpose in one sentence |
| Entry | Where the user comes from (screens, notifications, deep links) |
| Data shown | What the user sees |
| Actions | What the user can do; buttons are verb-first |
| Special states | States beyond the standard ones in section 1.2 |
| Refs | Feature IDs (M-, S-, C-) and rule IDs (BR-) |

Phases: **M** Must, **S** Should, **C** Could, from the MoSCoW file.

### 1.2 Standard states by archetype

Every screen has all of its archetype's states. The tables list only what is **special** to a screen.

| Archetype | Loading | Empty | Error | Offline | Simulation |
|---|---|---|---|---|---|
| **[L] List** | Skeleton rows after 1 s (nothing under 100 ms; inline indicator in between) | Empty-state component: what this is, what to do, one verb button | Banner above the cached list with "Try again"; cached rows stay | Offline bar; cached rows with "Updated hh:mm"; actions needing network say "Needs internet" | Banner at the top; items created in the sandbox carry a small "Simulation" tag |
| **[D] Detail** | Skeleton of the final layout, no shift | n/a (not found shows "This is not available" with a button to the list) | Full-page message with "Try again" and "Back", and a short reference | Cached read-only view; action buttons disabled with the reason | Banner at the top |
| **[F] Form** | Skeleton only for prefilled fields | n/a | Field errors under fields (validated on blur, cleared as soon as valid); a banner for server errors; input preserved | Draft saved on every blur; the submit button says "Needs internet" unless the screen is marked queueable | Banner at the top |
| **[C] Capture** | Camera starting message | n/a | Reason in words with "Retake photo" or "Upload from gallery"; camera permission denied explains how to enable | Photos kept on device; upload resumes when online | Banner at the top (above the camera view) |
| **[H] Hub** | Per-block skeletons, blocks load independently | Per-block empty states | A failed block shows its own retry; other blocks stay usable | Cached blocks with age; offline bar | Banner at the top |

**Simulation (BR-DEM-01, M-26):** in the sandbox the violet banner with the word "Simulation" appears on every screen listed here, in the three apps, and is never dismissible or covered. It is not repeated in each table row.

**Overlays** (sheets and dialogs) are not screens and have no IDs; they are listed in section 6.

---

## 2. Seller app screens

### 2.1 Onboarding and sign-in

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-01** Language and welcome [F]. Choose the language and start. | First launch; after sign-out | Three language choices, each written in its own script; tagline; in the sandbox, one line explaining Simulation | "Continue" in the chosen language; "I already have an account" | Default selected from the device language, else darija; works offline (bundled text) | M-29, M-01, M-26 |
| **SC-02** Phone number [F]. Enter the number to receive a code. | SC-01; session expiry | Country prefix (+216 default), number, terms and privacy link, language chip | "Send code" | Invalid number (on blur); too many requests with the time to wait (BR-SEC-01); offline "Needs internet" | M-01, BR-SEC-01 |
| **SC-03** OTP verification [F]. Confirm the phone with a 6-digit code. | SC-02 | Masked number, six-cell code field, expiry countdown, resend | "Verify code" (also automatic at the sixth digit); "Send a new code"; "Change number" | Wrong code (no blame, shows attempts left); expired (5 minutes); locked after 5 attempts with wait and support link (BR-SEC-01); SMS auto-fill | M-01, BR-SEC-01 |
| **SC-04** Profile basics [F]. First name, activity type, wilaya. | SC-03 (new users) | Name, activity chosen from the allowed goods groups, wilaya list | "Continue" | Prohibited goods selected shows why (BR-GDS-02) and offers another activity | M-02, BR-GDS-01, BR-GDS-02 |

### 2.2 Verification (KYC)

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-05** Verification hub [H]. Level, limits, checklist, review status. | Home next-step card; avatar menu; any limit message | Current level L0 to L3; per-order and monthly limit for the level and the next level (section D of the catalog); checklist (ID, selfie, bank account, proof of activity, tax or company ID) with status; review status | "Continue verification"; "Retake photo" on a rejected item | Pending review ("We review within 24 hours", BR-KYC-01); rejected with reason and one-tap retake; approved; sandbox auto-approval stated | M-03, M-04, BR-KYC-01, BR-KYC-03 |
| **SC-06** ID document capture [C]. Photograph the ID card, front then back. | SC-05 | Camera with frame, live hints (dark, blur, glare), review of each photo | "Take photo"; "Use this photo"; "Retake photo"; "Upload from gallery" | Permission denied; low light; upload failed (resumable); offline (kept, uploads later) | M-03, S-12, BR-SEC-03, BR-SEC-04 |
| **SC-07** Selfie capture [C]. Photograph the face for matching. | SC-06 completion | Oval guide, hints, review. Liveness method decided by P2 `[CONFIRM]` | "Take photo"; "Use this photo"; "Retake photo" | Glasses or light hints; permission denied; offline | M-03 |
| **SC-08** Bank account (RIB) [F]. Enter the account where money is paid out. | SC-05; SC-23 when no RIB | RIB field with grouped example, account holder name (must match the verified person), optional photo of the paper | "Save bank account" | Name mismatch (non-blaming message with recovery, BR-KYC-02); format error on blur (rule per partner `[CONFIRM]`); changing an existing RIB requires OTP | M-03, M-16, BR-KYC-02 |
| **SC-09** Upgrade proof [F]. Proof of activity (L2), company or tax ID (L3). | SC-05; auto prompt when 3 orders are released | Progress "2 of 3 orders released with no dispute"; upload for proof; for L3 the tax or registration ID | "Upload proof"; "Take photo" | Not yet eligible (shows what is missing); waiting for Ops to see the proof; upgrade confirmation (BR-KYC-03 automatic) | M-03, M-04, BR-KYC-03 |

### 2.3 Home and links

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-10** Home [H]. Daily overview. | Launch; tab "Home" | Block order from [Navigation](03-information-architecture-and-navigation.md) section 5: balance card (Available, Held, In transit), what needs action (max 3), next best step, recent orders, tools grid, "Ask Wassla" | "New link" (centre action); open an order; open the wallet by tapping the balance; open a tool; "Hide balance" | New seller: welcome block replaces recent orders with "Share your first link"; locked tools with reason; stale data label | M-19, M-18, S-08, M-26 |
| **SC-11** Create link [F]. Make a payment link. | Centre "New link"; Home; empty states | Voice button, product name, photo, price (EUR amount input), quantity or stock, shipping cost, destination countries (France, Italy, Germany), expiry (default 7 days), optional policy text, receive currency (default EUR); live "Buyer pays" total and "You receive" after the fee | "Create link"; "Save draft"; "Speak"; "Add photo" | Over per-order limit (blocked with level and next step, BR-KYC-04); prohibited goods warning (BR-GDS-02); L0 draft-only (BR-LNK-01); offline: draft saved, "Needs internet" on create; voice unavailable: typed form remains | M-05, M-14, M-15, S-06, BR-ORD-01, BR-ORD-10, BR-ORD-12, BR-ORD-13, BR-FEE-01 to BR-FEE-04, BR-FEE-08 |
| **SC-12** Link ready and share [D]. Share the link. | SC-11; SC-14 | Link preview card (as the buyer sees it), URL, QR code, expiry date | "Share on WhatsApp"; "Copy link"; "Show QR code"; "Save QR image"; "View as buyer" (opens browser) | L0: sharing locked with the reason and a button to SC-05 (BR-LNK-01); offline: copy and QR work from cache | M-06, BR-ORD-01 |
| **SC-13** Links list [L]. All links (segment "Links" of the Orders tab). | Orders tab | Product, price, status (Draft, Active, Expired, Paused), number of orders, expiry | Open; "Share"; "New link" | Empty: "No links yet. Create your first link." with button "Create a link" | M-05, M-06 |
| **SC-14** Link detail [D]. One link and its orders. | SC-13; deep link | Preview card, status, stock left, orders from this link, expiry | "Share"; "Edit link"; "Pause link"; "Duplicate link" | Payment in progress: edit disabled with reason (BR-ORD-02); expired: "Create a new link like this"; pause needs a named confirmation | M-05, BR-ORD-01, BR-ORD-02, BR-ORD-13 |

### 2.4 Orders and shipping

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-15** Orders list [L]. Orders and the link segment. | Tab "Orders"; Home; notifications | Filters: Needs action, Held, Released, Problems, All; order cards (buyer first name, product, total, status chip, money line, deadline) | Open an order; filter; "Add shipping details" from a card | Empty: "No orders yet. Share your link to get your first order." with "Share a link"; filtered zero: "Clear filters" | M-18, M-19, M-10 |
| **SC-16** Order detail [D]. Everything about one order. | SC-15; Home; push; deep link | Status chip and money line; total, fee, amount you receive (BR-FEE-08), indicative rate if TND (BR-FX-03); timeline; deadlines (BR-ORD-03, BR-ORD-04); buyer first name, country, delivery address once paid; shipping proof; link to dispute if any | State-dependent primary action: "Add shipping details" (held); "Declare delivery" (shipped, BR-ORD-09, via sheet); "Reply to the problem" (disputed); secondary: "Download receipt", "Explain this" | One variant per order state (see [principles](01-design-principles-and-ux.md) section 5); Simulation tag on sandbox orders; accelerated-clock note in sandbox (BR-DEM-02) | M-10, M-11, M-12, M-13, M-15, M-18, BR-ORD-03 to BR-ORD-11, BR-FEE-01 |
| **SC-17** Add shipping details [F, C]. Carrier, tracking, two photos. | SC-16; push "Ship by" | Carrier picker, tracking number, parcel photo slot, shipping receipt photo slot, checklist of the four required items, insurance suggestion above €100 (BR-DSP-08), ship-by date | "Confirm shipment" (enabled when all four items exist); "Take photo" | Missing item list beside the button; upload failed keeps the photo; offline: photos kept, the shipment confirmation says "Needs internet" (it changes the order state) | M-11, BR-ORD-03, BR-ORD-11, BR-DSP-08 |

### 2.5 Disputes

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-18** Dispute detail [D]. A problem the buyer reported. | SC-16; push | Reason, buyer's text and photos, timeline, seller reply deadline (72 hours), "What may happen" using the default outcomes of the decision table, Ops decision when made, appeal window (48 hours) | "Reply to this problem"; "Appeal decision" | Awaiting seller; awaiting Ops (5 working days); decided (refund, partial, release) with reason; appealed; closed | M-25, S-04, BR-DSP-01 to BR-DSP-05 |
| **SC-19** Respond to dispute or appeal [F, C]. Add reply and evidence. | SC-18 | Choice "I agree to refund" or "I disagree and will send evidence"; text; photo slots; tracking proof; for appeal the reason and new evidence | "Send reply"; "Send appeal"; "Take photo" | Deadline passed (explains the consequence, offers support); named confirmation before agreeing to a refund; uploads resumable | S-04, BR-DSP-02, BR-DSP-04 |

### 2.6 Wallet

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-20** Wallet overview [H]. Balances and money actions. | Tab "Wallet" | Balance card per currency (EUR, TND): Available as the main figure, Held for open orders, Pending out; recent transactions; maximum balance for the level (BR-WAL-05) when near | "Withdraw"; "Top up"; "Convert" (sheet, 30-second quote, BR-WAL-08); "Card" entry | Withdrawals frozen (reconciliation, BR-WAL-10; chargeback receivable, BR-CHB-03) with reason banner; L0 shows zero and "Verify to receive money"; Must-only build shows Held, Released and history without the Convert, Top up and Card actions | S-08, M-19, M-16, M-18, BR-WAL-02, BR-WAL-05, BR-WAL-08, BR-WAL-10 |
| **SC-21** Transaction history [L]. Every money movement. | SC-20; Home | Rows: orders paid, releases, refunds, fees, withdrawals, top-ups, card spend, conversions; filters by type, date and currency | Open a row; filter; search | Empty: "No transactions yet. When someone pays you, it appears here."; pending and failed rows labelled in words | M-18, S-08, C-03 |
| **SC-22** Receipt detail [D]. One movement explained. | SC-21; order detail; push | Amount, type, date, status, reference, fee breakdown, rate used and rate source, link to the order | "Download receipt" (PDF); "Share receipt" | Failed withdrawal shows the reason and the next step; pending shows the expected time (BR-ORD-06 `[CONFIRM]`) | M-18, S-01, BR-FEE-08, BR-FX-03 |
| **SC-23** Withdraw [F]. Send money to the seller's own bank account. | SC-20 | Available balance, amount field (minimum €5 or 15 TND, BR-WAL-06), destination (own RIB, last 4 digits), expected time `[CONFIRM]`, fee and rate if converting | "Withdraw" opens the confirmation sheet with biometric or OTP step-up (BR-SEC-11 proposed); "Confirm withdrawal" | Below minimum; above available; no verified RIB sends to SC-08; frozen (reason); conversion quote with 30-second timer and re-quote (BR-FX-04); processing state returns to SC-22 | S-08, M-16, BR-WAL-06, BR-WAL-08, BR-WAL-10 |
| **SC-24** Top up [D, F]. Add money by bank transfer. | SC-20 | Partner account details with a unique reference, "from an account in your name only" notice, pending incoming transfers | "Copy reference"; "Copy account number"; "Share instructions" | Locked below L2 with reason (BR-WAL-07); sandbox adds "Simulate incoming transfer" labelled as simulation | S-08, BR-WAL-07 |

### 2.7 Card (Could)

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-25** Card intro and issue [F]. Create the virtual card. | SC-20; Home tools | What the card is (debit from Available, virtual only), limits for the level, currency choice, terms | "Create virtual card" | Locked below L2; one active card per currency (BR-CRD-01) so an existing card goes to SC-26; partner unavailable | C-01, BR-CRD-01, BR-CRD-02, BR-CRD-03 |
| **SC-26** Card home [H]. See and control the card. | SC-25; wallet; push | Masked card face, state chip (Active, Frozen, Terminated), available balance, limits, recent card transactions | "Show card details" (secure sheet after biometric and OTP, short display, BR-CRD-05); "Freeze card" and "Unfreeze card" (instant, BR-CRD-04); "Change limits" (sheet, can only lower, BR-CRD-03); "Replace card" (BR-CRD-09); "Close card" (named confirmation) | Frozen banner; secure widget timeout; decline explanations (insufficient balance BR-CRD-02, blocked category BR-CRD-07) | C-01, BR-CRD-01 to BR-CRD-09 |
| **SC-27** Card payment approval [D]. Approve an online purchase. | Push; SC-26 | Merchant, amount, currency, time left | "Approve payment"; "Decline payment" | Expired; already handled; biometric required | C-01, BR-CRD-06 |

### 2.8 Books, stock and customers

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-28** Books overview [H]. Income and expenses. | Home tools; assistant | Period selector (week, month), income, expenses, net, split by evidence grade, categories from the fixed list (BR-AI-06), recent entries | "Add entry"; voice button; open entry | Empty: "No entries yet. Record your first sale." with "Add a sale"; waiting-to-send entries listed | S-02, S-15, BR-AI-06 |
| **SC-29** Entry form and detail [F, D]. Add, view or edit an entry. | SC-28; SC-37; order and card events | Type (sale or expense), amount, currency, category (fixed list), date, product, customer, note, evidence photo, evidence grade label (1 Declared, 2 Document, 3 Third-party verified) | "Save entry"; "Add photo"; "Delete entry" (named confirmation) | Queueable offline (shows "Waiting to send", S-15); entries from released orders and settled card purchases are read-only, grade 3 (BR-CRD-08); conflict after sync shows both versions | S-02, S-15, BR-CRD-08 |
| **SC-30** Inventory list [L]. Products and stock. | Home tools | Product, stock, low-stock flag | Open; "Add product" | Empty: "No products yet. Add a product to track your stock." | S-07 |
| **SC-31** Product stock detail [F, D]. One product. | SC-30 | Name, stock, unit, price, linked links, movements | "Adjust stock"; "Save product" | Stock reaches zero shows effect on linked links (BR-ORD-13) | S-07, BR-ORD-13 |
| **SC-32** Customers list [L]. People who owe or bought. | Home tools | Name, amount due, last purchase | Open; "Add customer" | Empty: "No customers yet. Add the people you sell to." | S-07 |
| **SC-33** Customer detail [D]. One customer's ledger. | SC-32 | Contact, purchases, payments, amount due, overdue items | "Add payment received"; "Send reminder" (to SC-34); "Edit customer" | No overdue item hides the reminder action with the reason | S-07, S-10 |
| **SC-34** Collections reminders approval [F]. Approve a batch of reminders. | Push; SC-33 | Eligible customers with overdue items, template text (editable), send window and count rules | "Approve and send" for the batch; remove a customer; "Edit message" | No eligible customer; outside the 08:00 to 20:00 window (will send at 08:00); 3-reminder limit reached (BR-AI-09) | S-10, BR-AI-09 |

### 2.9 Assistant and voice

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-35** Assistant chat [H]. Ask and act by voice or text. | Tab "Assistant"; Home card; contextual "Explain this" | Conversation, suggestion chips, voice button, text field, a short "what I can and cannot do" line, draft cards | "Speak"; "Send"; open a draft card (SC-37) | First use: three suggestions; model unavailable: "The assistant is resting. You can still add entries in Books." (BR-AI-12); typed password, OTP or card number is removed with a warning (BR-AI-02); offline: "Assistant needs internet" | S-09, BR-AI-02, BR-AI-03, BR-AI-10, BR-AI-12 |
| **SC-36** Voice capture [C]. Speak a sentence. | SC-35; SC-11; SC-28 | Large microphone, level indicator, state words (Listening, Understanding), the transcript after processing, example sentence | "Tap to speak"; "Tap to stop"; "Type instead"; "Cancel" | Permission denied; no speech heard; too noisy (hint and retry); processing over 3 seconds ("Still working"); offline: for Books entries the recording is queued (S-15), for links "Needs internet"; speech service down: typed fallback | S-06, S-15, BR-AI-07, BR-AI-08 |
| **SC-37** Review and confirm draft [F]. Confirmation gate for any assistant or voice draft. | SC-36; SC-35 | "Heard" transcript; each understood field, editable; low-confidence fields marked; the question when confidence is under 0.80 or a single amount is above 1,000 TND (BR-AI-01) | Verb button naming the result ("Save sale", "Create link"); "Edit"; "Cancel" | Clarifying question with answer buttons; expired draft; OTP step where a rule demands it; offline: Books drafts queued, link drafts saved but not created | S-09, S-06, BR-AI-01, BR-AI-03 |

### 2.10 Passport, scores and sharing

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-38** Passport [H, D]. Activity record as a PDF. | Home tools | Readiness bar (8 weeks and 30 transactions), preview of the nine fields, generation date, verification QR, the fixed sentence "Document issued by Wassla from the seller's own data; not an official document." | "Generate Passport"; "Download PDF"; "Share with a partner" (SC-41) | Not enough data: shows weeks and transactions missing (BR-PAS-01); generating; outdated passport with "Update Passport" | S-13, BR-PAS-01, BR-PAS-02, BR-PAS-03 |
| **SC-39** Scores [H]. Business Health and Financing Readiness. | Home tools | Two gauges with number and level word (Start, Improving, Strong, Excellent); "partial" tag; peer comparison only with 10 or more peers; the fixed text "Readiness indicator, not a financing decision."; toggle "Show scores on my Passport" | Open an explanation; toggle | Not enough data states for BHS (8 weeks and 30 transactions) and FRS (12 weeks and a BHS), never shown as 0 (BR-SCR-01, BR-SCR-02); partial cannot show Strong or Excellent (BR-SCR-03) | C-07, C-08, BR-SCR-01 to BR-SCR-08 |
| **SC-40** Score explanation and plan [D]. Why this score and what to do. | SC-39 | Indicators with weight, value and reason; the two largest improvable gaps (BR-SCR-05); lesson suggestion | "Start lesson" (Academy, Could); "Back to scores" | Time-only indicators are explained but not offered as actions | C-07, C-08, C-09, BR-SCR-05 |
| **SC-41** Share file with partner [F]. Consent to share. | SC-38; push | Partner (list `[CONFIRM]`), the exact fields that will be sent, duration 30 days, withdrawal note | "Share my file" (with OTP); "Do not share" | No Passport yet; OTP errors; partner unavailable | C-06, BR-CON-01, BR-CON-02 |
| **SC-42** Consents list [L]. Who has my data. | SC-41; avatar menu; push | Active and past shares: partner, fields, start, expiry, access log | "Stop sharing" (named confirmation) | Empty: "You have not shared your file with anyone."; expiring in 3 days highlighted | C-06, BR-CON-01, BR-CON-02 |

### 2.11 Notifications, settings and help

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **SC-43** Notification centre [L]. Inbox of alerts. | Bell; push | Groups and items as in [Navigation](03-information-architecture-and-navigation.md) section 9 | Open item; "Mark all as read"; dismiss | Empty: "No notifications yet..."; simulation tag per item | M-20, BR-NTF-01 |
| **SC-44** Settings home [H]. Profile hub. | Avatar | Name, level, links to account groups, language switcher, text size, notification preferences (inline), app lock, environment indicator | Change language; change text size; toggle preferences; "Sign out" (named confirmation) | Mandatory notifications shown as locked on with the reason (BR-NTF-02) | M-02, M-29, M-20, S-14 |
| **SC-45** Profile and business [F]. Personal and business details. | SC-44 | Name, activity, wilaya, business name, pickup address, policy text for links, phone | "Save changes" | Phone change requires OTP | M-02 |
| **SC-46** Payout and currency [F]. Where and how the seller is paid. | SC-44; SC-23 | Verified RIB (masked), receive currency EUR or TND (default EUR) with a plain explanation, auto-payout switch and threshold (default off), minimum withdrawal | "Save settings"; "Change bank account" (to SC-08) | Changing the RIB re-triggers verification (BR-KYC-02); auto-payout needs a verified RIB | M-15, M-16, S-08, BR-FX-02, BR-WAL-09 |
| **SC-47** Security and devices [L, F]. App lock and sessions. | SC-44 | App lock switch (biometric or device lock), trusted devices, active sessions, recent security events | "Turn on app lock"; "Sign out of all devices" (named confirmation); "Remove device" | Biometric unavailable on device: explains and offers device lock | S-14, M-21, BR-SEC-05 |
| **SC-48** Help and support [L]. Answers and contact. | SC-44; error screens | Short answers in context, "How Wassla protects the money", "What is Simulation", contact form with reference | "Contact support"; open an answer | Offline: cached answers; ticket queued | C-05 |
| **SC-49** About, terms and environment [D]. Legal and environment. | SC-44 | Version, terms, privacy, environment (Simulation or Production), what is simulated and what is real (BR-DEM-03), data location statement `[CONFIRM]` | "Open terms"; "Open privacy notice" | Production disabled until partner agreement (see fixed technical choices) | M-26, BR-DEM-03, BR-SEC-10 |

---

## 3. Buyer checkout screens (web, no account)

All buyer screens: server-rendered first paint, single column from 360 px, language switcher and Simulation banner in the header, trust footer. Layouts are in [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md). The standard states are as for [F] and [D]; the error state of each screen uses the wording rules of the error philosophy.

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **BY-01** Link page [D]. The offer and the reasons to trust it. | Seller's link, QR, WhatsApp preview | Seller trust card (verification level, completed orders, BR-REP-01); product photo, name, description; price, shipping, **total in EUR**; destination countries; the seller's policy; the three-step protection explainer (pay, held, confirm); expiry; language switcher | "Buy now" (continues to BY-02) | Link expired, paused, sold out or cancelled go to BY-08; country not served explained; unavailable preview image shows a neutral placeholder of the same size | M-07, M-06, BR-ORD-01, BR-ORD-10, BR-ORD-12, BR-REP-01 |
| **BY-02** Delivery details [F]. Where to send the order. | BY-01 | Email, full name, phone (optional), street, postal code, city, country (France, Italy, Germany), privacy note `[CONFIRM]`, terms checkbox (unchecked), sticky total | "Continue to payment" | Unsupported country message with recovery; email typo hint; progress restored after refresh | M-07, BR-ORD-12, BR-SEC-10 |
| **BY-03** Pay hand-off [D]. Final review before the partner's payment page. | BY-02 | Item, shipping, total, partner named ("held by our partner bank", sandbox: "Simulated bank"), sentence that card details never reach Wassla, 30-minute note | "Pay securely" (redirects) | Double tap protected (idempotent); stock or expiry changed goes to BY-08; offline: "Needs internet" | M-08, M-09, BR-ORD-02, BR-SEC-02, BR-SEC-08 |
| **BY-04** Processing and return [D]. After the payment page. | Redirect from partner | One of: Confirming your payment; Paid (then BY-05); Not completed (money not taken, retry); Unknown (we are checking, do not pay again) | "Try payment again"; "View my order" | Auto-refresh with a manual "Check again"; unknown state keeps a reference and sends an email | M-08, M-09, BR-UX-03 |
| **BY-05** Receipt and tracking [D]. The order after payment. | BY-04; email link | Order number, status chip and money line, timeline, tracking, delivery deadlines, receipt, language switcher | "It arrived" (shipped); "I have a problem"; "Cancel order" (offered when the seller has not shipped within 5 days, BR-ORD-03); "Download receipt"; "Email me this page" | Per order state; auto-confirmed after 5 days of silence (BR-ORD-04) explained in plain words; private link expired: "Send me a new link" | M-18, M-12, S-01, BR-ORD-03 to BR-ORD-05, BR-ORD-09 |
| **BY-06** Confirm arrival [F]. Tell Wassla the parcel arrived. | BY-05; email | Order summary, what happens next ("Hamdi will be paid"), what confirming means | "Yes, it arrived" with a confirmation step; "I have a problem" | Already confirmed or auto-confirmed; disputed; confirmation sent (success) | M-12, BR-ORD-04, BR-ORD-08 |
| **BY-07** Report a problem [F, C]. Open a dispute. | BY-05; BY-06 | Reason (did not arrive, not as described, arrived broken, changed my mind), description, photos (required where the decision table needs them), what happens next (release frozen, seller has 72 hours, decision in 5 working days) | "Send report"; "Add photo" | After release the page explains the card-bank route and offers support; upload failed keeps photos; changed-my-mind explains the seller's policy | M-12, M-25, S-04, BR-DSP-01 to BR-DSP-03 |
| **BY-08** Expired or unavailable [D]. The link cannot be used. | BY-01 and others | Reason in words (expired, sold out, paused, order cancelled), what to do (ask the seller for a new link) | "Back"; "Get help" | Expired shows the expiry date (BR-ORD-01) | M-07, BR-ORD-01 |
| **BY-09** Error [D]. Something went wrong. | Any buyer screen | What happened, what it means for the money, what to do, short reference | "Try again"; "Contact support" | Payment error variant states that nothing was charged or that the payment is being checked | M-07, BR-UX-03 |

---

## 4. Ops console screens (web)

Desktop first, usable on a 1024 px laptop; all screens have a stable URL, breadcrumbs, and the Simulation banner across the full width in the sandbox. Standard states: tables show skeleton rows, an empty message that says what to do, an error row with retry; the console has no offline mode (it shows a connection banner and blocks decisions). Every view of personal data and every action is written to the audit log (BR-SEC-05).

| ID and screen | Entry | Data shown | Actions | Special states | Refs |
|---|---|---|---|---|---|
| **OP-01** Sign-in [F]. | URL; session expiry | Email, one-time code or SSO, environment label | "Sign in"; "Send a new code" | Locked after repeated failures; session timeout notice | M-21, M-22 |
| **OP-02** Overview [H]. Work and risk at a glance. | After sign-in; sidebar | Counts and oldest age per queue (verification against 24 hours BR-KYC-01; disputes by deadline; stuck orders; manual reviews), reconciliation status (BR-WAL-10), queue lag, my assigned items | Open a queue; open an item | Reconciliation mismatch shows a red banner with the freeze status | M-22, BR-KYC-01, BR-DSP-03, BR-WAL-10 |
| **OP-03** Order queue [L]. All orders needing attention or searchable. | Sidebar; OP-02 | Order, seller, buyer first name, amount, state chip, age, deadline, risk flag | Search; filter; open order | Empty: "No orders match. Clear the filters."; pagination | M-22, M-10, S-03 |
| **OP-04** Order detail [D]. Full record of an order. | OP-03; search | Summary; immutable event timeline (M-24); read-only ledger postings; shipping proof and photos; masked buyer and seller details; notes; related dispute | "Add note"; "Flag order"; "Open dispute" if one exists | No action here moves money; release and refund only follow rules and decisions (BR-ORD-08) | M-22, M-24, M-27, BR-ORD-08 |
| **OP-05** Dispute queue [L]. Open disputes by deadline. | Sidebar; OP-02 | Dispute, reason, amount, seller response deadline (72 hours), decision deadline (5 working days), appeal window (48 hours), assignee | Filter; "Take case" | Appeals shown separately and hidden from the first decider (BR-DSP-04) | M-22, M-25, S-04, BR-DSP-02 to BR-DSP-04 |
| **OP-06** Dispute decision [D, F]. Decide with the table. | OP-05; OP-04 | Evidence side by side (buyer, seller, tracking), the decision table with the matching row highlighted, helper recommendation (S-11, recommendation only, BR-AI-04), effect preview (amounts, fee per BR-FEE-06) | "Record decision" with reason code and note; "Request more evidence"; "Escalate" | Appeal: reviewer must differ from the first decider; seller has not replied yet; evidence missing | S-04, S-11, BR-DSP-03, BR-DSP-04, BR-AI-04 |
| **OP-07** Verification queue [L]. Documents waiting for review. | Sidebar; OP-02 | Seller, level requested, submitted time, age against 24 hours, AI pre-check outcome | "Open review" | Empty: "No files waiting."; items near 24 hours highlighted with words | M-22, M-03, S-12, BR-KYC-01 |
| **OP-08** KYC review [D, F]. Review one file. | OP-07 | ID front and back, selfie, RIB and name match (BR-KYC-02), proof of activity; AI pre-check panel (quality, consistency, recommendation); files by signed link valid 10 minutes (BR-SEC-04) | "Approve level"; "Reject with reason"; "Ask for new photo" | Link expired: "Reload file"; pre-check unavailable: manual review works (BR-AI-12); AI recommendation never auto-decides (BR-AI-04) | M-22, M-03, S-12, BR-KYC-01 to BR-KYC-03, BR-AI-04 |
| **OP-09** Seller profile [D]. A seller's standing. | Search; OP-04; OP-06; OP-08 | Level and limits, reputation (BR-REP-02), dispute rate and lost disputes (BR-DSP-05), flags, orders summary, wallet summary (read-only), notes, history | "Add flag"; "Move to review"; "Change limit" (senior role) | Seller in review shows the reason and the exit criteria | M-22, S-03, BR-DSP-05, BR-REP-02 |
| **OP-10** Manual review and risk alerts [L, D]. Cases that rules could not close. | Sidebar; OP-02 | Orders awaiting manual review after no delivery signal (BR-ORD-05), orders approaching the 45-day cap (BR-ORD-07), fraud rule hits (S-03), chargebacks (S-16), reconciliation mismatches | "Assign to me"; "Resolve with note" | Each case shows the rule that raised it | M-22, S-03, S-16, BR-ORD-05, BR-ORD-07, BR-CHB-03 |
| **OP-11** Audit log viewer [L]. Who did what. | Sidebar | Time, actor (user, ops, agent), action, object, outcome, model version for agents (BR-AI-11) | Filter by actor, object, action, date; "Export" (role limited) | Large result sets paginated; export is itself logged | M-21, BR-SEC-05, BR-AI-11 |
| **OP-12** Roles and users [L, F]. Who may do what. | Sidebar | Users, roles, last sign-in, MFA status | "Invite user"; "Change role"; "Deactivate user" (named confirmation); "Reset MFA" | Cannot remove the last admin | M-21, M-22 |

---

## 5. Traceability: Must features to screens

| Feature | Screens |
|---|---|
| M-01 Sign-up and login | SC-01 to SC-03 |
| M-02 Profile and settings | SC-04, SC-44, SC-45 |
| M-03, M-04 KYC and limits | SC-05 to SC-09, OP-07, OP-08 |
| M-05, M-06 Link and sharing | SC-11 to SC-14, BY-01 |
| M-07, M-08 Buyer checkout and card payment | BY-01 to BY-04 |
| M-09, M-10, M-13 Escrow, state machine, release | SC-16, BY-05, OP-04 |
| M-11 Shipping entry | SC-17 |
| M-12 Buyer actions | BY-05 to BY-07 |
| M-15 Currency | SC-11, SC-16, SC-46 |
| M-16, M-17 Payout and refunds | SC-23, SC-22, SC-46, OP-06 |
| M-18, M-19 History and dashboard | SC-10, SC-15, SC-21, SC-22 |
| M-20 Notifications | SC-43, SC-44 |
| M-22 Ops back office | OP-01 to OP-12 |
| M-25 Minimal dispute | SC-18, SC-19, BY-07, OP-05, OP-06 |
| M-26 Simulation banner | All screens (section 1.2) |
| M-29 Design system and shell | All screens; SC-01, SC-44 for language |

---

## 6. Overlays used by the screens

| Overlay | Used on | Component |
|---|---|---|
| Confirmation sheet (money action, draft, consent) | SC-23, SC-37, SC-41, SC-16 (declare delivery) | Confirmation sheet |
| Declare delivery sheet (seller proof of delivery, BR-ORD-09) | SC-16 | Bottom sheet |
| Currency conversion sheet (30-second quote) | SC-20, SC-23 | Bottom sheet with timer |
| Card details secure sheet | SC-26 | Partner's secure widget in a sheet |
| Card limits sheet | SC-26 | Bottom sheet |
| Step-up sheet (biometric or OTP) | SC-23, SC-26, SC-41, SC-46 | Bottom sheet with OTP input |
| "What is this?" explanation | Wherever a term appears | Bottom sheet |
| Language sheet | SC-01, SC-44, BY-01 | Language switcher |
| Named destructive dialogs | SC-14, SC-26, SC-29, SC-42, SC-44, SC-47, OP-12 | Dialog |
| Offline and error banners | All | Banner |

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-SEC-11 | Withdrawal, card-detail display, RIB change and consent require step-up authentication (biometric if available, otherwise OTP) | Step-up on these four actions | The catalog requires OTP for card details (BR-CRD-05) and consent (BR-CON-01) but is silent on withdrawals and RIB change |
| BR-ORD-14 | The buyer may cancel an unshipped order after the shipping deadline | Offered after 5 days, per BR-ORD-03 | BR-ORD-03 allows buyer cancellation but M-12 lists only "It arrived" and "I have a problem" |
| BR-LNK-02 | A link cannot be edited while a payment on it is in progress | Blocked until the payment completes or returns to CREATED (BR-ORD-02) | Prevents price changes under a paying buyer |
| BR-BUY-01 | Buyer access to an order after payment is by a private emailed link, no account | Link expiry and re-send in [file 08](08-buyer-checkout-and-ops-console-design.md) | Glossary says the buyer needs no account |

---

## Open questions

1. Is the 49-screen seller count acceptable, or should the Could screens (SC-25 to SC-27, SC-39 to SC-42, SC-48) be postponed from the first design pass?
2. Who decides the liveness method for the selfie (SC-07), P2 or the partner?
3. May the buyer cancel an unshipped order (BR-ORD-14 proposed)? It needs a feature ID in the MoSCoW list.
4. Are RIB validation rules supplied by the partner, or does Wassla validate the format itself?
5. Does the seller see the buyer's full delivery address on SC-16 only after payment (proposed) or only after shipping is confirmed?
