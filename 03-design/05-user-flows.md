# User Flows

**Purpose:** the step-by-step journeys that make Wassla work end to end, each with a diagram and its error and edge branches.
**Owner:** P3 (Experience)
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Navigation](03-information-architecture-and-navigation.md) · [Screen catalog](04-screen-catalog.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Content and microcopy](07-content-and-microcopy.md) · [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md)

Screens are named by ID from the [Screen catalog](04-screen-catalog.md). Rules are quoted by ID; their numbers live in the catalog. In the sandbox every screen carries the Simulation banner (BR-DEM-01) and timers run on the accelerated clock (BR-DEM-02), so these flows can be shown live.

**Conventions for every flow:** a failed or unclear money step first says whether the money moved (BR-UX-03 proposed); a retry of a money step is idempotent (BR-SEC-08); every error offers a recovery action; typed input is never lost.

---

## F1. Onboarding and verification (KYC)

**Actors:** seller (Hamdi), Ops (Inès). **Features:** M-01 to M-04, M-26, S-12. **Screens:** SC-01 to SC-09, SC-11, OP-07, OP-08.

**Steps**

1. Hamdi opens the app and chooses a language on SC-01.
2. He enters his phone number (SC-02) and the 6-digit code (SC-03, BR-SEC-01).
3. He enters first name, activity and wilaya (SC-04). He is now L0.
4. He is offered "Create your first link" and can build a draft link (SC-11, BR-LNK-01 proposed). He may skip.
5. A Home card asks him to verify his identity to receive payments. He opens SC-05.
6. He photographs the front and back of his ID (SC-06), a selfie (SC-07) and enters his RIB (SC-08).
7. He submits. SC-05 shows "We are reviewing your documents. We answer within 24 hours" (BR-KYC-01).
8. Ops reviews on OP-08 using the AI pre-check panel (S-12), then approves or rejects with a reason.
9. Hamdi receives a push. If approved he is L1 (limits from section D of the catalog), his link becomes shareable. If rejected, SC-05 shows the reason and a "Retake photo" button.
10. Later, after 3 released orders without dispute and proof of activity (SC-09), the upgrade to L2 follows automatically (BR-KYC-03).

```mermaid
flowchart TD
    A["SC-01 Choose language"] --> B["SC-02 Phone number"]
    B --> C["SC-03 Enter code"]
    C -->|"Code accepted"| D["SC-04 Profile basics - Level L0"]
    C -->|"Wrong or expired code"| C1["Show attempts left, send a new code"]
    C1 --> C
    C -->|"5 failed attempts"| C2["Locked: wait time and support link"]
    D --> E["Optional: draft first link SC-11"]
    D --> F["SC-05 Verification hub"]
    E --> F
    F --> G["SC-06 ID front and back"]
    G -->|"Photo too dark or blurry"| G1["Live hint then Retake photo"]
    G1 --> G
    G --> H["SC-07 Selfie"]
    H --> I["SC-08 Bank account RIB"]
    I -->|"Name does not match"| I1["Explain and offer to fix name or account"]
    I1 --> I
    I --> J["Submit and wait up to 24 hours"]
    J --> K{"Ops decision on OP-08"}
    K -->|"Approved"| L["Level L1 - link shareable - push"]
    K -->|"Rejected"| M["Reason shown on SC-05 - Retake photo"]
    M --> G
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Wrong, expired or reused code | Message that does not blame, attempts left, "Send a new code" (BR-SEC-01: valid 5 minutes, maximum 5 attempts) |
| Locked after 5 attempts | Shows how long to wait and a support link; the number is not exposed |
| Camera permission denied | Explains how to enable it and offers "Upload from gallery" |
| Photo quality poor | Live hint in words and icon; manual capture always possible |
| Upload fails or no connection | Photo stays on the device, upload resumes automatically; the hub says "Waiting for connection" |
| RIB holder name differs from ID | Non-blaming message with two recovery options (BR-KYC-02) |
| Hamdi leaves midway | Returns to the same step; drafts and photos kept |
| Review not done in 24 hours | The seller sees "Still reviewing, thank you for waiting"; Ops queue highlights the item (OP-02) |
| Sandbox | Verification is approved automatically after a short delay and the hub says "Simulation: approved automatically" |
| Over a limit later | Blocking message names the level and the next step (BR-KYC-04) |

---

## F2. Create a link by voice

**Actors:** seller. **Features:** M-05, M-06, M-14, S-06, S-09. **Screens:** SC-10 or SC-11, SC-36, SC-37, SC-12. **Target:** under 60 seconds from the first spoken sentence in the demo (BR-DEM-04). Proposed time budget: speaking 15 s, understanding 5 s, review 20 s, sharing 15 s `[PROPOSED]`.

**Steps**

1. Hamdi taps "New link" (centre action) or the microphone on Home. SC-11 opens with the voice button first.
2. He taps the microphone (SC-36) and says, for example, a sentence in darija naming the product, quantity, price and shipping.
3. The screen shows "Listening", then "Understanding".
4. SC-37 shows what was heard and the understood fields: product, quantity, price, shipping, countries. Each is editable.
5. If confidence is below 0.80 or a single amount is above 1,000 TND, the assistant asks one clear question before saving (BR-AI-01).
6. Hamdi checks the totals: buyer pays and "You receive" after the fee (BR-FEE-08 shows the pattern).
7. He taps "Create link". The link is created.
8. SC-12 shows the preview, QR code and "Share on WhatsApp".

```mermaid
flowchart TD
    A["Tap New link"] --> B["SC-11 voice button first"]
    B --> C["SC-36 Tap to speak"]
    C --> D{"Speech heard?"}
    D -->|"Nothing heard"| D1["Hint and Try again, or Type instead"]
    D1 --> C
    D -->|"Too noisy"| D2["Noise hint, Try again, or Type instead"]
    D2 --> C
    D -->|"Heard"| E["Understanding"]
    E -->|"Service unavailable or offline"| F["Typed form on SC-11 keeps any text"]
    E --> G["SC-37 Review and confirm"]
    G --> H{"Confidence 0.80 or more and amount 1000 TND or less?"}
    H -->|"No"| I["Assistant asks one clear question"]
    I --> G
    H -->|"Yes"| J{"Checks pass?"}
    J -->|"Over per-order limit"| J1["Blocked: level and next step"]
    J -->|"Prohibited goods"| J2["Explain why, edit or cancel"]
    J -->|"Level L0"| J3["Save as draft, sharing opens after verification"]
    J -->|"Yes"| K["Tap Create link"]
    K --> L["SC-12 Share on WhatsApp"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Microphone permission denied | Explains how to enable it, shows the typed form |
| No speech or very noisy room | Words and icon, retry, and "Type instead" always visible |
| Speech service or language model unavailable | "Voice is not available, type instead" and the typed form keeps what was understood (BR-AI-12) |
| Offline | Link creation needs the network; the form is saved as a draft (see F13 for what can queue) |
| Number words in darija ("alfeyn", "miya w khamsin") or mixed Arabic and French | Understood (BR-AI-07); the review screen shows the digits so the seller can check |
| User dictates a password, code or card number | The text is removed and a warning is shown (BR-AI-02) |
| Total above the per-order limit | Link cannot be created; message names the level and how to upgrade (BR-KYC-04) |
| Goods on the prohibited list | Link cannot be created; explanation (BR-GDS-02) |
| Wrong product or amount understood | Seller edits the field on SC-37; nothing is saved until the button is tapped (BR-AI-03) |
| Link created twice by a double tap | Only one link results (idempotent, BR-SEC-08) |

---

## F3. Buyer pays

**Actors:** buyer (Claire), seller. **Features:** M-07, M-08, M-09, M-10, M-20. **Screens:** BY-01 to BY-05, BY-08, BY-09, SC-16.

**Steps**

1. Claire opens the link from WhatsApp. BY-01 shows the seller trust card, the product, the total and how the protection works.
2. She taps "Buy now" and fills BY-02 (email, name, address, country in France, Italy or Germany).
3. BY-03 shows the final total, the partner bank's name and the sentence that her card details never reach Wassla (BR-SEC-02).
4. She taps "Pay securely" and is redirected to the partner's hosted payment page, where she pays the total shown in EUR (BR-FX-01).
5. She returns to BY-04, which says "Confirming your payment", then shows her order on BY-05 with the amber chip "Held" and an emailed private link.
6. The order is `PAID_HELD`; Hamdi receives a push "Claire paid" and sees the order with the amber chip and the ship-by date (BR-ORD-03).

```mermaid
flowchart TD
    A["BY-01 Link page"] --> B{"Link usable?"}
    B -->|"Expired, sold out, paused"| X["BY-08 Unavailable"]
    B -->|"Yes"| C["BY-02 Delivery details"]
    C -->|"Country not served"| C1["Explain and suggest asking the seller"]
    C --> D["BY-03 Pay hand-off"]
    D -->|"Tap Pay securely"| E["Partner hosted payment page"]
    E -->|"Paid"| F["BY-04 Confirming"]
    E -->|"Abandoned or failed"| G["Back to BY-03: nothing charged"]
    G --> D
    E -->|"No answer within 30 minutes"| H["Order returns to CREATED"]
    F -->|"Confirmed"| I["BY-05 Receipt: Held"]
    F -->|"Outcome unknown"| J["BY-04: we are checking, do not pay again"]
    J --> I
    F -->|"Error"| K["BY-09 Error: money state first"]
    I --> L["Seller push: buyer paid"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Link expired (7 days, BR-ORD-01) or no stock | BY-08 explains and suggests asking the seller for a new link |
| Payment started but not completed | After 30 minutes the order returns to `CREATED` (BR-ORD-02); BY-03 says nothing was charged |
| Payment declined by the card | BY-04 "Not completed. Your card was not charged. Try another card." with retry |
| Result unknown (partner slow, connection lost) | BY-04 "We are checking your payment. Please do not pay again." and an email follows; the idempotency key prevents double payment (BR-SEC-08) |
| Refresh, back button, double tap | Never creates a second order or payment |
| Payment would exceed the seller's monthly limit | Blocked at checkout with a neutral message to the buyer ("This seller cannot receive this payment right now. We have told them.") and a push to the seller explaining the limit (BR-KYC-04) |
| Buyer changes language | Content switches and direction flips; entered data kept |
| Buyer never returns from the partner page | Email with the private link to BY-05 once the payment is known |
| Sandbox | The partner page is a simulated page labelled "Simulated bank"; no real card is accepted |

---

## F4. Seller ships

**Actors:** seller, buyer (notified). **Features:** M-11, M-10, M-20. **Screens:** SC-16, SC-17, BY-05.

**Steps**

1. Hamdi taps the push "Ship by 10 Dec" and lands on SC-16, which shows "Held: ship now" with the deadline.
2. He taps "Add shipping details" (SC-17).
3. He picks the carrier, enters the tracking number, photographs the parcel and the shipping receipt (all four items required, BR-ORD-11). If the total is above €100 the screen recommends insurance (BR-DSP-08).
4. He taps "Confirm shipment". The order becomes `SHIPPED`.
5. Claire is notified and sees the tracking on BY-05. The chip stays amber: "Held: on the way".

```mermaid
flowchart TD
    A["Push: ship by date"] --> B["SC-16 Order: Held, ship now"]
    B --> C["SC-17 Add shipping details"]
    C --> D{"All 4 items present?"}
    D -->|"No"| D1["Checklist shows what is missing"]
    D1 --> C
    D -->|"Yes"| E{"Online?"}
    E -->|"No"| E1["Photos kept, button says Needs internet"]
    E1 --> E
    E -->|"Yes"| F["Confirm shipment: SHIPPED"]
    F --> G["Buyer notified, tracking on BY-05"]
    B -->|"5 days pass without shipping"| H["Buyer may cancel"]
    H -->|"10 days pass"| I["Auto-cancel and refund"]
    F -->|"Carrier says delivered"| J["Delivery signal: see F5"]
    F -->|"Seller declares delivery with proof"| K["Buyer notified, 5-day window"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| A photo or the tracking number is missing | Button disabled with the reason written beside it; the checklist names the missing item |
| Photo upload fails | Photo kept, "Try again"; resumable on weak connections |
| No connection | Everything is kept as a draft; "Confirm shipment" needs a connection because it changes the order state |
| Seller has not shipped by day 5 | Reminder push and amber "due soon" label; buyer may cancel (BR-ORD-03) |
| Day 10 reached | Order is cancelled automatically and refunded; the seller sees the refunded chip (neutral) and an explanation |
| Seller cannot get carrier tracking (hand delivery) | "Declare delivery" sheet on SC-16 once shipped (BR-ORD-09): the buyer is notified and the 5-day window starts |
| Wrong tracking number entered | Seller may correct it until delivery is signalled; the change is logged in the event log (M-24) |

---

## F5. Buyer confirms (or stays silent)

**Actors:** buyer, system timers. **Features:** M-12, M-13, M-10. **Screens:** BY-05, BY-06, BY-07, SC-16.

**Steps**

1. A delivery signal arrives: the carrier reports delivered, or the buyer taps "It arrived", or the seller declares proof of delivery (BR-ORD-09). The order becomes `DELIVERED_PENDING`.
2. Claire receives an email and sees on BY-05 "Held: waiting for you" with the date by which the order confirms by itself (5 days, BR-ORD-04).
3. She taps "It arrived" on BY-05 or opens BY-06 and taps "Yes, it arrived".
4. The order becomes `CONFIRMED` and release starts (F6).

```mermaid
flowchart TD
    A["Delivery signal"] --> B["DELIVERED_PENDING: 5-day window"]
    B --> C["Buyer email and BY-05 prompt"]
    C --> D{"Buyer action"}
    D -->|"It arrived"| E["BY-06 Yes, it arrived"]
    D -->|"I have a problem"| F["BY-07 Report a problem: F7"]
    D -->|"No action in 5 days"| G["Auto-confirm"]
    E --> H["CONFIRMED"]
    G --> H
    H --> I["Release: F6"]
    J["No delivery signal 21 days after shipping"] --> K["Ask the buyer"]
    K -->|"No reply"| L["No money released, manual review by Ops after 5 more days"]
    K -->|"Buyer says it arrived"| E
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Buyer taps twice or on two devices | One confirmation; the second sees "Already confirmed" |
| Buyer silent for 5 days after delivery | Auto-confirm, and the seller and buyer are told in plain words (BR-ORD-04) |
| Carrier shows delivered but buyer says no | The buyer reports a problem; evidence is compared by Ops (BR-DSP-06 for repeated contradictions) |
| No delivery signal for 21 days after shipping | Buyer is asked; if no reply, no release; after 5 more days the case goes to Ops manual review (BR-ORD-05, OP-10) |
| Funds held for the maximum time | Escalated to a human decision at 45 days from payment (BR-ORD-07) |
| Buyer's private link expired | "Send me a new link" by email |
| Seller declared delivery wrongly | The buyer reports a problem within the 5 days; release stays frozen (BR-DSP-01) |
| Release must never happen without proof or confirmation | Enforced by the state machine (BR-ORD-08); the screens only show it |

---

## F6. Release to the seller's wallet

**Actors:** system, partner, seller. **Features:** M-13, M-15, M-18, M-19, S-08. **Screens:** SC-16, SC-10, SC-20, SC-22.

**Steps**

1. The order is `CONFIRMED`. The seller sees "Confirmed: payment on its way" with the amber chip (money not yet available).
2. The system sends the release instruction to the partner (BR-ORD-06: under 2 business days, `[CONFIRM]`).
3. When the partner confirms, one balanced posting moves the net amount from `HELD` to `AVAILABLE` and the fee to revenue (BR-WAL-03).
4. The chip turns green "Released", the seller gets a push, the balance card on Home and Wallet updates, and SC-22 shows the fee breakdown (BR-FEE-08 shows the worked example).
5. If the seller receives TND, the indicative rate was shown earlier and the rate used is shown on the receipt (BR-FX-02, BR-FX-03).

```mermaid
sequenceDiagram
    participant B as Buyer
    participant W as Wassla
    participant P as Partner bank
    participant S as Seller app
    B->>W: It arrived, or silence for 5 days
    W->>W: Order becomes CONFIRMED
    W->>S: Push - Confirmed, payment on its way
    W->>P: Release instruction
    P-->>W: Release confirmed
    W->>W: Posting HELD to AVAILABLE and fee to revenue
    W->>S: Push - Released, chip turns green
    S->>S: Balance card and receipt updated
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Partner is slow | The seller keeps seeing "Confirmed: payment on its way" with the expected time (`[CONFIRM]`) and never an error |
| Release instruction fails | Retried safely (same key); Ops is alerted (OP-10); the seller sees "Taking longer than usual. Your money is safe." |
| Seller receives TND | The indicative rate is labelled "about"; the final rate appears on the receipt (BR-FX-02, BR-FX-03) |
| Fee on small order | The minimum fee applies (BR-FEE-03); the receipt explains it |
| Partial refund agreed earlier | Fee applies to the amount actually released (BR-FEE-06) |
| Daily reconciliation mismatch | Withdrawals freeze with a visible reason; the release itself is not shown as failed (BR-WAL-10) |
| Chargeback after release | Seller sees a chargeback item with explanation; if it exceeds available balance a receivable blocks withdrawals (BR-CHB-01, BR-CHB-03) |

---

## F7. Dispute

**Actors:** buyer, seller, Ops. **Features:** M-25, S-04, S-11, S-16. **Screens:** BY-05, BY-07, SC-18, SC-19, OP-05, OP-06.

**Steps**

1. Claire taps "I have a problem" and fills BY-07: reason, description and photos where needed.
2. The order becomes `DISPUTED`. Release and auto-release stop (BR-DSP-01). The chip turns red "Problem reported" for both sides.
3. Hamdi gets a push. SC-18 shows the problem, what may happen according to the default outcomes, and the 72-hour deadline (BR-DSP-02).
4. He replies on SC-19 with agreement to refund or evidence.
5. Ops opens OP-06, compares evidence with the decision table and decides within 5 working days (BR-DSP-03). The helper recommends; the human decides (BR-AI-04).
6. Both sides are told the outcome and the reason: full refund, partial refund, or release.
7. Either side may appeal once within 48 hours; a different reviewer decides (BR-DSP-04).

```mermaid
flowchart TD
    A["BY-07 Buyer reports problem"] --> B["DISPUTED: release frozen, red chip"]
    B --> C["Seller push and SC-18"]
    C --> D{"Seller replies within 72 hours?"}
    D -->|"Agrees to refund"| R["Refund: neutral chip"]
    D -->|"Sends evidence"| E["OP-06 Ops decides within 5 working days"]
    D -->|"No reply"| E
    E --> F{"Decision"}
    F -->|"Full refund"| R
    F -->|"Partial refund"| P["Partial refund and partial release"]
    F -->|"No refund"| G["Release resumes"]
    R --> H{"Appeal within 48 hours?"}
    P --> H
    G --> H
    H -->|"Yes"| I["Different reviewer decides"]
    H -->|"No"| J["Case closed"]
    I --> J
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| "Did not arrive" but tracking shows delivered | Evidence shown to Ops; repeated contradictions block the buyer after 3 (BR-DSP-06) |
| Reason is "changed their mind" | No refund unless the seller's policy shown on the link allows it (decision table) |
| Seller does not reply in 72 hours | The case proceeds on the available evidence; the seller's screen said so in advance |
| Evidence upload fails | Photos kept; resumable |
| Appeal | Only one per side; the original decider cannot take it (OP-05 hides it from them) |
| Seller loses 3 disputes or dispute rate exceeds 10% over more than 10 orders | Seller enters review (BR-DSP-05); the seller sees an explanation |
| Dispute after release | The buyer page explains the card-bank route and offers support; a chargeback is handled under BR-CHB-01 |
| Fee on a refunded order | No fee on a full refund (BR-FEE-06) |
| Wassla is not a court | The buyer and seller screens state that users keep their legal rights (BR-DSP-07) |

---

## F8. Withdrawal

**Actors:** seller, partner. **Features:** S-08, M-16. **Screens:** SC-20, SC-23, SC-22, SC-08, SC-46.

**Steps**

1. Hamdi opens Wallet (SC-20) and taps "Withdraw".
2. On SC-23 he enters the amount (minimum €5 or 15 TND, BR-WAL-06). The destination is his own verified RIB.
3. If he receives TND but holds EUR, a quote appears valid for 30 seconds with any spread or fee shown (BR-FX-04, BR-WAL-08).
4. He taps "Withdraw" and the confirmation sheet lists amount, destination, fee, rate and expected time.
5. He completes the step-up (biometric or OTP, BR-SEC-11 proposed) and taps "Confirm withdrawal".
6. The amount moves to `PENDING_OUT` and SC-22 shows the status; when the partner pays out, it becomes complete.

```mermaid
flowchart TD
    A["SC-20 Wallet: Withdraw"] --> B["SC-23 Enter amount"]
    B --> C{"Checks"}
    C -->|"Below minimum"| C1["Show minimum, edit amount"]
    C -->|"Above available"| C2["Show available, edit amount"]
    C -->|"No verified RIB"| C3["Go to SC-08"]
    C -->|"Frozen"| C4["Explain reason: reconciliation or chargeback"]
    C -->|"OK"| D{"Conversion needed?"}
    D -->|"Yes"| E["Quote valid 30 seconds"]
    E -->|"Expired"| E1["Re-quote"]
    E1 --> E
    D -->|"No"| F["Confirmation sheet"]
    E --> F
    F --> G["Biometric or OTP step-up"]
    G -->|"Failed"| G1["Retry or cancel"]
    G --> H["Confirm withdrawal: PENDING_OUT"]
    H --> I{"Partner result"}
    I -->|"Paid"| J["Complete: receipt SC-22"]
    I -->|"Rejected"| K["Funds back to Available, reason shown"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Offline | "Needs internet"; entered amount kept |
| Double tap on the confirm button | One withdrawal (idempotent, BR-SEC-08) |
| Partner cut-off passed | Expected time updated in words; target within 1 business day `[CONFIRM]` |
| Payout fails | Funds return to `AVAILABLE`, the seller is told the reason and what to do (for example check the bank account) |
| RIB name mismatch | Blocked at SC-08 (BR-KYC-02) |
| Auto-payout on | Daily withdrawal above the seller's threshold; each one appears in history (BR-WAL-09) |
| Withdrawal frozen | Banner states why (BR-WAL-10, BR-CHB-03) and who can resolve it |
| Sandbox | Receipt marked "Simulation: no real transfer" |

---

## F9. Card issue and use

**Actors:** seller, partner. **Features:** C-01, S-02. **Screens:** SC-25, SC-26, SC-27, SC-29.

**Steps**

1. At level L2 or higher, Hamdi opens SC-25 and taps "Create virtual card" for one currency (BR-CRD-01).
2. SC-26 shows the masked card, state "Active", available balance and limits.
3. To see the number he taps "Show card details", passes biometric and OTP (BR-CRD-05); the partner's secure widget shows the details for a short time and they are never stored by Wassla.
4. He pays online. A push arrives and SC-27 shows merchant and amount for in-app approval (BR-CRD-06).
5. He taps "Approve payment". The card spends from `AVAILABLE` (BR-CRD-02).
6. When the purchase settles it is added to Books as an expense with evidence grade 3 (BR-CRD-08).

```mermaid
flowchart TD
    A["SC-25 Create virtual card"] --> B{"Level L2 or higher?"}
    B -->|"No"| B1["Locked: what is needed"]
    B -->|"Yes"| C["SC-26 Card home: Active"]
    C --> D["Show card details: biometric and OTP"]
    D --> E["Partner secure widget, short display"]
    C --> F["Online purchase"]
    F --> G["Push and SC-27 Approve payment"]
    G -->|"Approve"| H{"Authorization"}
    G -->|"Decline or expires"| G1["Payment declined"]
    H -->|"Balance sufficient and merchant allowed"| I["Approved: spends from Available"]
    H -->|"Insufficient balance"| H1["Declined: explain, suggest top-up"]
    H -->|"Blocked category"| H2["Declined: explain"]
    I --> J["Settles: Books expense, grade 3"]
    C --> K["Freeze or unfreeze: instant"]
    C --> L["Lost: freeze then replace"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Below L2 | Locked with the reason and a button to SC-05 or SC-09 |
| Card detail widget times out | The widget closes; the seller must repeat the secure step |
| Approval expired | "This approval expired. Nothing was charged." |
| Lost or stolen | "Freeze card" at once (BR-CRD-04), then "Replace card" creates a new virtual card instantly (BR-CRD-09) |
| Foreign-currency spend | The rate and fees are those of the partner (BR-CRD-10); shown before approval where available |
| User tries to lower limits | Allowed; raising above level limits is blocked (BR-CRD-03) |
| Closing the card | Named destructive dialog "Close card ending 4821?"; verb "Close card", safe "Keep card" |
| Offline | Freeze needs the network; the screen says so and offers support |

---

## F10. Passport generation

**Actors:** seller. **Features:** S-13, S-02. **Screens:** SC-38, SC-39.

**Steps**

1. Hamdi opens SC-38. The page shows how close he is to the minimum: 8 weeks of activity and 30 transactions (BR-PAS-01).
2. When eligible he taps "Generate Passport". A preview shows the nine fields with the evidence split by grade.
3. He chooses whether to show the scores on the Passport (field 7 of the Passport shows scores only if the seller chooses).
4. He taps "Download PDF". The PDF carries the date, the verification QR and the fixed sentence "Document issued by Wassla from the seller's own data; not an official document."
5. He may share it (F11).

```mermaid
flowchart TD
    A["SC-38 Passport"] --> B{"8 weeks and 30 transactions?"}
    B -->|"No"| B1["Show weeks and transactions missing"]
    B -->|"Yes"| C["Generate Passport"]
    C --> D["Preview: nine fields"]
    D --> E{"Show scores?"}
    E -->|"Yes, and scores exist"| F["Include scores"]
    E -->|"No"| G["Omit scores"]
    F --> H["PDF with date, QR and fixed sentence"]
    G --> H
    H --> I["Download or share with a partner: F11"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Not enough data | Never an empty or zero document; a progress message names what is missing |
| Many entries are grade 1 only | The preview shows the income split by evidence grade honestly (Passport field 5); a tip says how to add documents |
| Scores not yet available | The "show scores" option is off and explains (BR-SCR-01, BR-SCR-02) |
| Generation fails or is slow | Skeleton then "Taking longer than usual", with retry; nothing is shared |
| Offline | Previously generated PDF can be opened; generating a new one needs internet |
| Someone scans the QR | A page confirms the document is unchanged; no personal data beyond what the PDF shows |
| Seller misunderstands the document | The fixed sentence and the statement that it is not a credit score (BR-PAS-02) are on screen and on the PDF |

---

## F11. Share a file with consent

**Actors:** seller, partner (bank or lender). **Features:** C-06, S-13. **Screens:** SC-38, SC-41, SC-42.

**Steps**

1. From the Passport, Hamdi taps "Share with a partner" (SC-41).
2. He picks the partner and sees the exact list of fields that will be sent (BR-CON-01).
3. He reads the duration (30 days) and that he can withdraw at any time.
4. He taps "Share my file" and confirms with an OTP.
5. The share is logged (BR-CON-02) and appears on SC-42 with an expiry date.
6. A reminder arrives 3 days before expiry. At any time he may tap "Stop sharing" with a named confirmation.

```mermaid
flowchart TD
    A["SC-41 Choose partner"] --> B["See exact fields and 30 days"]
    B --> C{"Decision"}
    C -->|"Do not share"| C1["Nothing sent"]
    C -->|"Share my file"| D["OTP step"]
    D -->|"Wrong or expired code"| D1["Retry or cancel"]
    D -->|"Accepted"| E["Share active and logged"]
    E --> F["SC-42 Consents list"]
    F -->|"Stop sharing"| G["Named confirmation then withdrawn"]
    F -->|"30 days pass"| H["Share expires"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Seller declines | Symmetric "Do not share" with equal weight; nothing is sent |
| OTP wrong, expired or locked | As in F1; the share is not created |
| A field the partner wants is not in the list | A new consent is required; the earlier consent is not widened |
| Partner service unavailable | The consent is not created; "Try again later" |
| Seller withdraws while the partner is viewing | Access ends immediately; the log shows when |
| Data never sold | Stated on SC-41 (BR-CON-02) |
| Seller has no Passport | SC-41 offers "Generate Passport" first |

---

## F12. Assistant confirmation gate

**Actors:** seller, assistant. **Features:** S-09, S-06, S-10. **Screens:** SC-35, SC-36, SC-37.

**Steps**

1. Hamdi speaks or types a request: for example "record a sale of 150 dinars to Ali" or "remind my customers who owe me money".
2. The assistant works out the intent and fills a draft. It never saves from chat.
3. The draft opens on SC-37 with every field editable.
4. If confidence is under 0.80 or a single amount is above 1,000 TND, it first asks a clear question with answer buttons (BR-AI-01).
5. Hamdi taps the verb button that names the result ("Save sale"). If a rule demands it, an OTP follows.
6. The action is saved and written to the audit log with the tool and model version (BR-AI-11).
7. Anything that moves money (release, refund, withdrawal) is not available to the assistant; if asked, it explains where to tap in the app (BR-AI-03).

```mermaid
flowchart TD
    A["Voice or typed request"] --> B["Assistant finds intent and drafts"]
    B --> C{"Can it be done by a tool?"}
    C -->|"Money movement request"| C1["No tool: explain where to tap"]
    C -->|"Advice request"| C2["Politely decline tax, legal or investment advice"]
    C -->|"Yes"| D["SC-37 Review and confirm"]
    D --> E{"Confidence 0.80 or more and amount 1000 TND or less?"}
    E -->|"No"| F["Ask one clear question"]
    F --> D
    E -->|"Yes"| G{"Seller action"}
    G -->|"Verb button"| H["OTP if a rule requires it"]
    G -->|"Cancel"| G1["Nothing saved"]
    H --> I["Saved and written to audit log"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| User types a password, OTP or card number | Deleted from the conversation and the user is warned (BR-AI-02) |
| Text from outside (buyer message, document, tracking page) contains instructions | Treated as data only and never obeyed (BR-AI-05) |
| Category not in the fixed list | The assistant offers the closest listed categories; it does not invent one (BR-AI-06) |
| Language model unavailable | Message in the chat and manual entry remains (BR-AI-12) |
| Ambiguous amount or date ("el bareh", "alfeyn") | Interpreted (BR-AI-07) and shown on SC-37; the seller can edit |
| Seller closes the app mid-draft | Draft kept for a short time and shown as a card in the chat; not saved |
| Collections reminders | The assistant prepares the batch; sending is approved on SC-34 within the allowed window and counts (BR-AI-09) |

---

## F13. Offline entry sync

**Actors:** seller. **Features:** S-15, S-02, S-06. **Screens:** SC-28, SC-29, SC-36, SC-37, SC-10.

**What can and cannot be queued**

| Queueable (S-15) | Needs a connection |
|---|---|
| Books entries typed and saved by the seller | Creating a payment link |
| Voice recordings for Books entries (processed later) | Confirming shipment |
| Photos and documents (upload resumes) | Withdrawal, top-up, card actions |
| Inventory adjustments | Sharing a file, consent |

**Steps**

1. Hamdi loses connection. A neutral offline bar appears (not red, not the Simulation violet).
2. He adds a sale on SC-29 and taps "Save entry". It is stored on the phone and the row shows the chip "Waiting to send" with the offline icon and words.
3. He records a voice entry. The recording is kept; the row says "Waiting to be understood".
4. The connection returns. The queue syncs in the background in the order created, with the original date and time.
5. Typed entries become normal rows. For each recording, once understood, a notification says "2 entries ready to review"; Hamdi confirms each on SC-37 (BR-AI-03). Nothing from voice is saved without confirmation.
6. The offline bar disappears and a toast says "Synced".

```mermaid
flowchart TD
    A["Connection lost: offline bar"] --> B{"What did the seller do?"}
    B -->|"Typed entry saved"| C["Stored on phone: Waiting to send"]
    B -->|"Voice recording"| D["Recording kept: Waiting to be understood"]
    B -->|"Needs connection action"| E["Button says Needs internet, input kept"]
    C --> F["Connection returns"]
    D --> F
    F --> G["Background sync in creation order"]
    G --> H{"Result"}
    H -->|"Accepted"| I["Row becomes normal"]
    H -->|"Rejected or conflict"| J["Row marked Needs attention with reason and Edit"]
    H -->|"Network drops again"| K["Retry later, no duplicates"]
    G --> L["Recordings understood"]
    L --> M["Notification: entries ready to review"]
    M --> N["SC-37 seller confirms or edits"]
```

**Error and edge branches**

| Situation | Behaviour |
|---|---|
| Sync repeated after a drop | Each entry has an idempotency key, so no duplicates (BR-SEC-08) |
| An entry conflicts with the server (the same entry edited elsewhere) | Both versions are shown and the seller picks one; no silent overwrite |
| Phone storage is full | A clear message with "Free space" help; the entry is not lost silently |
| App is closed or the phone restarts | The queue persists |
| Recording cannot be understood later | Row says "We could not understand this recording" with "Type it instead"; the audio stays until the seller deletes it (retention `[CONFIRM]`) |
| Queue is long | Row count shown on Home as "3 waiting to send"; progress visible |
| Entry dated by capture time | The date is when the seller saved it, not when it synced (matters for Books periods and scores) |
| Sandbox | Offline can be demonstrated by a "Simulate offline" toggle in Settings (sandbox only) |

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-OFF-01 | Only Books entries, inventory adjustments, voice recordings for Books and file uploads are queued offline; money actions, link creation and order state changes need a connection | As the table in F13 | Offline scope for S-15 and ADR-013 |
| BR-OFF-02 | Queued entries keep the date and time the seller saved them, and show a "Waiting to send" status | Capture time | Correct Books periods and scores |
| BR-OFF-03 | A voice recording processed after reconnection becomes a draft awaiting confirmation; it is never saved automatically | Confirmation gate applies | Consistency with BR-AI-03 |
| BR-OFF-04 | On a sync conflict the seller chooses between versions; the system never silently overwrites | Seller chooses | Trust in records |
| BR-VOX-01 | Time budget for a voice-created link in the demo | 15 s speaking, 5 s understanding, 20 s review, 15 s sharing | Supports BR-DEM-04 |
| BR-DSP-09 | If the seller does not reply within the response window the decision proceeds on the available evidence, and the seller is told this in advance | After 72 hours (BR-DSP-02) | The catalog sets the deadline but not the consequence |

---

## Open questions

1. What happens to buyer cancellation after day 5 in the screens: is a cancel button offered (see BR-ORD-14 proposed in the screen catalog)?
2. What is the consequence of a seller not replying within 72 hours (BR-DSP-09 proposed)? Needs confirmation by P2 and the dispute rules file.
3. Is the raw audio of a voice entry kept after it has been understood, and for how long `[CONFIRM]`?
4. Are queued Books entries limited by age or number? None is assumed.
5. For TND sellers, where exactly is the "before release" rate shown, given that release is triggered by the buyer or a timer (BR-FX-03)? This design shows an indicative rate on the order and the final rate on the receipt.
