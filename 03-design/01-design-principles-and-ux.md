# Design Principles and UX

**Purpose:** the experience rules that every Wassla screen follows, and how we will prove that real people can use them.
**Owner:** P3 (Experience)
**Related:** [Vision and brand](../00-product/01-vision-and-brand.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Design system](02-design-system.md) · [Navigation](03-information-architecture-and-navigation.md) · [Screen catalog](04-screen-catalog.md) · [User flows](05-user-flows.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Content and microcopy](07-content-and-microcopy.md)

Tags follow the README: `[v1]`, `[CONFIRM]`, `[PROPOSED]`. Rules that are new in this file are listed in "Proposed catalog additions" at the end.

---

## 1. Who we design for

| Persona | Device and context | Design consequence |
|---|---|---|
| **Hamdi** (seller, Kef) | Mid- or low-end Android phone, cracked screen possible, weak or intermittent data, used standing up, often outdoors in bright light. Speaks darija, some French. Limited financial vocabulary. | Large type, large targets, voice first, one task per screen, plain words, readable in sunlight, works offline for notes, never blocks on a slow network without saying what is happening. |
| **Claire** (buyer, Lyon) | Her own phone browser, opened from a WhatsApp or social link. No account, no install. Fear: paying a stranger. | Trust first: who is the seller, where the money goes, how she gets it back. Total price before any form. Fast on mobile data. |
| **Inès** (ops agent) | Desktop browser, many cases per day, decisions must be defensible. | Dense but legible tables, the decision table always visible, nothing hidden that affects a decision, every action audited. |
| **Sami** (later) | Phone and laptop. | Not designed in v1; the tokens and components must not block him. |

**Reference device for every performance and layout decision** `[PROPOSED]`: a 2 GB RAM Android phone with a 360 dp wide screen, on a throttled connection of about 400 kbit/s. If a screen is usable there, it is usable everywhere.

---

## 2. Design principles

Each principle is derived from a brand principle in [Vision and brand](../00-product/01-vision-and-brand.md) section 7 and is written so that a reviewer can answer yes or no.

| # | Principle | Derived from | Review question | Example |
|---|---|---|---|---|
| D1 | **Say where the money is.** Every screen that shows an amount also shows its state and who can touch it. | Brand 1, 2 | Can a person read, in one glance, whether the money is held, released, refunded or disputed? | Order card: amber chip "Held" plus the line "Protected until Claire confirms." |
| D2 | **Words, icon and colour together.** Colour alone never carries meaning. | Brand 2; accessibility | If the screen is printed in grey, is every state still obvious? | Status chip (see section 5). |
| D3 | **One thing per screen.** One main question, one primary button. | Brand 4; low literacy | Is there exactly one primary button, and can it be named with a verb? | "Add shipping details", not a screen with five equal buttons. |
| D4 | **Darija first, three languages equal.** Layouts are designed in right-to-left first and checked in left-to-right. | Brand 3 | Does any string, icon or layout only work in one language? | Language switcher always reachable. |
| D5 | **Show the number before it matters.** Fee, total, rate and limit appear before the user commits. | Brand 5 | Does the user see the cost before the confirm button? | Create-link form shows "You receive €76.80" as the price is typed (BR-FEE-08 example). |
| D6 | **Speak, then check.** Voice proposes; the user confirms on a screen. | Brand 8; BR-AI-03 | Is there a confirm card between the voice input and any saved change? | Confirmation sheet (see design system). |
| D7 | **Honest simulation.** The sandbox never looks real. | Brand 7; BR-DEM-01; M-26 | Is the Simulation banner visible, unobscured and not dismissible on this screen? | Banner under the status bar on every sandbox screen. |
| D8 | **Calm and quiet.** No decorative motion, no decorative colour, no marketing clutter on money screens. | Brand "Motion", Visual identity | Does every visual element carry information or affordance? | Skeletons instead of spinners for long loads; no confetti. |
| D9 | **Explain every outcome.** A fee, a score point, a decision shows its reason one tap away. | Brand 9 | Is there a "Why?" for each computed number? | "How is this calculated?" on fees and scores (BR-SCR-05). |
| D10 | **Small steps, early wins.** Limits and tasks grow with trust; never ask for everything up front. | Brand 6 | Does the screen ask only for what the next step needs? | Phone and name first, documents only when the first payment is near. |
| D11 | **Never leave the user guessing.** Every state names what happens next and when. | Tone of voice | Does the screen contain a next step and a date or duration? | "Claire has 5 days to confirm; if she does nothing the order confirms on 14 Dec." |
| D12 | **Private by default.** Sensitive values are masked and shown on request. | Brand 10 | Does the screen reveal more than the task needs? | Balance can be hidden with one tap; RIB shown as last 4 digits. |

### 2.1 Design rules that apply to every screen

1. **Spacing rhythm:** all spacing, sizes and line heights are multiples of 4 dp; larger blocks use multiples of 8 dp. Tokens are in [Design system](02-design-system.md).
2. **Colour balance, 60/30/10:** about 60% neutral sand surfaces, 30% ink text and structure, 10% action teal. Status colours are meaning, not decoration, and appear only on status elements.
3. **Borders before shadows:** surfaces are separated by a 1 dp border. Shadow is allowed only on elements that float above content (bottom sheet, toast, menu).
4. **Verb-first buttons:** "Create link", "Share on WhatsApp", "Confirm withdrawal". Never "OK", "Submit", "Proceed", "Yes/No" alone.
5. **Visible label on every input.** A placeholder shows only a format hint (for example "name@example.com").
6. **Validate on blur, clear on fix.** An error appears when the user leaves the field and disappears the moment the value becomes valid. No errors on first focus; no validation on every keystroke except to clear an error.
7. **Loaders by duration:** nothing under 100 ms; an inline indicator for 100 ms to 1 s; a skeleton for anything longer; a skeleton that lasts more than 8 seconds is replaced by a message with a retry (see section 6).
8. **No layout shift:** reserve space for images, errors, banners and counters. A message that appears must not push the tapped button away.
9. **Named destructive confirmation:** a destructive action names the object ("Cancel order #1042 for Claire?") and uses a verb button ("Cancel order"), with the safe choice labelled "Keep order".
10. **Respect reduced motion** and keep full keyboard and screen-reader access (see [i18n, RTL, accessibility](06-i18n-rtl-accessibility-and-voice-ux.md)).

---

## 3. UX for low literacy and low-end devices

### 3.1 Language and comprehension

| Practice | Rule |
|---|---|
| Plain vocabulary | One short sentence per idea. No banking jargon (no "escrow", "disbursement", "ledger", "KYC" in seller-facing text). Use the glossary in [Content and microcopy](07-content-and-microcopy.md). |
| Numbers | Western digits 0-9, grouped consistently, always with currency (see [i18n](06-i18n-rtl-accessibility-and-voice-ux.md)). Never abbreviate amounts ("1k"). |
| Icons help, words decide | Every icon that carries meaning has a visible text label. Icon-only controls are limited to universally known ones (back, close, search) and still have an accessible name. |
| Audio | Where voice input exists, a typed alternative is always one tap away. Optional read-aloud of key confirmations is a `[PROPOSED]` Could. |
| Examples over explanations | Format hints show a real example (for a Tunisian RIB, a sample layout), not a rule. |
| Numbers with meaning | Money amounts are the largest type on the screen; dates are written with the month name, not only digits, to avoid day/month confusion. |
| Photos over forms | Where evidence is needed, the camera is the first option (ID, receipt, parcel), with a framing guide. |
| Help in context | A "What is this?" link on every financial term opens a one-sentence explanation in a bottom sheet, never a separate page. |

### 3.2 Low-end device and weak connection

| Constraint | Design rule |
|---|---|
| Slow CPU | Animate only opacity and transform. No blur, no large shadows, no full-screen gradients. Lists are virtualised. No animation longer than 300 ms. |
| Small memory | Images in lists are thumbnails at the size shown; full-size images only on demand. Camera captures are compressed on device before upload (target size is for P3 to set after device tests `[PROPOSED]`). |
| Small storage and slow download | Ship at most two font weights per script, subset to needed glyphs. Icons are vector. Target for first screen interactive on the reference device: under 3 seconds after launch `[PROPOSED]`. |
| Weak connection | Show cached content first with a small "Updated 10:42" label; refresh in the background. Resumable uploads for photos. Never lose typed input: drafts are saved locally on every blur. |
| No connection | A neutral offline bar (not red, not the Simulation banner). Create-link and money actions say "Needs internet" and offer to save as a draft or queue where allowed (see [user flows](05-user-flows.md), offline entry sync, and S-15). |
| Bright sunlight | Contrast of text is at least 7:1 for body text on the main surfaces `[PROPOSED]` (the palette achieves 12.8:1 or better for primary text). Large amounts use semibold weight. |
| One hand, standing | Primary actions sit in the lower third of the screen; the bottom tab bar and the "New link" action are within thumb reach. |
| Interruptions | A phone call or app switch never loses a half-filled form; the app resumes on the same step. |

---

## 4. Trust patterns

Trust is the product (brand principle 1). These patterns are reused wherever relevant.

| Pattern | Where | What it does |
|---|---|---|
| **Money line** | Order detail, wallet, receipt, buyer page | One sentence under the amount saying where the money is and who can move it. Seller: "Your money is safe until Claire confirms." Buyer: "Your payment is held by our partner bank until you confirm delivery." |
| **Partner named** | Buyer checkout, pay hand-off, receipts | Names the licensed partner that holds the money (name to be filled when the partner is chosen `[CONFIRM]`). In the sandbox it says "Simulated bank". |
| **Verified seller card** | Buyer link page | Seller first name and business name, verification level and completed order count (BR-REP-01), city and country. No raw ID data. |
| **Exact total** | Link page, checkout | The buyer sees the total they will pay (BR-ORD-10) before any personal data is requested and again on the hand-off. No extra fee is added at the end (BR-FEE-02). |
| **Reason shown** | Fees, scores, dispute decisions, limits | A "Why?" opens the formula in words, using the same rule ID wording as the catalog. |
| **Timers in dates** | Orders | Every deadline appears as a date and a remaining time ("Ship by 10 Dec, 3 days left"), derived from BR-ORD-03 and BR-ORD-04. |
| **Proof visible** | Shipping, delivery, disputes | Photos, tracking number and timestamps shown on the order, to both parties where relevant. |
| **No dark patterns** | Everywhere | No countdowns to pressure a buyer, no hidden opt-ins, no pre-ticked consent, a symmetrical "Decline" for every "Accept" (consent screens, cookie banners). |
| **Honest limits** | KYC, create link | When a limit blocks an action, the message says which limit, the current level and the way to raise it (BR-KYC-04). |
| **Audit visible to the user** | Consents, card, sessions | Users can see who they shared data with (BR-CON-02), where they are logged in, and card state changes. |
| **Simulation honesty** | All sandbox screens | A banner, plus a one-line explanation on first use of each money screen: "No real money moves in Simulation." (BR-DEM-01, BR-DEM-03). |

---

## 5. How money state is visualised

Money states are always shown with **colour, icon and words** (BR-UX-01 proposed below). The same four visual states are used in the seller app, the buyer page, receipts, notifications and the ops console.

| Money state | Colour role | Icon (concept) | English label | Meaning shown to the user |
|---|---|---|---|---|
| **Held** | Amber | Padlock | Held | The buyer has paid. The money is protected at the partner. It is not yet available. |
| **Released** | Green | Check in a circle | Released | The money has reached the seller's wallet. |
| **Refunded** | Neutral grey | Return arrow | Refunded | The money went back to the buyer (full or partial). |
| **Disputed** | Red | Flag | Problem reported | A dispute is open. Release is frozen (BR-DSP-01). |

Other order states are mapped onto these four plus neutral "no money yet" states. The mapping is the single reference for the status chip component.

| Order state | Money visual | Seller-facing label (English) | Sentence under the chip |
|---|---|---|---|
| `CREATED` | None (neutral, hourglass) | Waiting for payment | Share your link so Claire can pay. Expires on <date> (BR-ORD-01). |
| `AWAITING_PAYMENT` | None (neutral, hourglass) | Payment started | Claire is paying. If she does not finish, the link opens again (BR-ORD-02). |
| `PAID_HELD` | Held (amber) | Held: ship now | Money is safe. Ship by <date> (BR-ORD-03). |
| `SHIPPED` | Held (amber) | Held: on the way | Money is safe while the parcel travels. |
| `DELIVERED_PENDING` | Held (amber) | Held: waiting for Claire | Claire has until <date> to confirm or report a problem (BR-ORD-04). |
| `CONFIRMED` | Held (amber), "paying you soon" | Confirmed: payment on its way | Release is in progress; arrival time depends on the bank (BR-ORD-06 `[CONFIRM]`). |
| `RELEASED` | Released (green) | Released | The net amount is in your wallet. Fee shown (BR-FEE-01). |
| `DISPUTED` | Disputed (red) | Problem reported | Release is frozen. Reply within 72 hours (BR-DSP-02). |
| `REFUNDED` | Refunded (neutral) | Refunded | The full amount went back to the buyer. No fee charged (BR-FEE-06). |
| `PARTIALLY_REFUNDED` | Refunded (neutral) plus released share | Partly refunded | Shows both amounts: returned and released. |
| `EXPIRED` | None (neutral) | Link expired | Nobody paid in time. You can create a new link. |
| `CANCELLED` | None (neutral) | Cancelled | Money, if any, was returned to the buyer. |

```mermaid
flowchart LR
    A["Waiting for payment - neutral, hourglass"] --> B["Held - amber, padlock"]
    B --> C["Held: on the way - amber, truck"]
    C --> D["Held: waiting for buyer - amber, package"]
    D --> E["Released - green, check"]
    B --> F["Refunded - neutral, return arrow"]
    C --> F
    D --> F
    D --> G["Problem reported - red, flag"]
    G --> F
    G --> E
```

**Rules for showing money**

1. A held amount is never displayed in the same visual style as an available amount: it is in the held chip, never in the main balance figure (BR-WAL-02).
2. "Available" is the only number called "your balance" in the main wallet figure; held money is shown beneath as "Held for open orders".
3. Red is reserved for "Problem reported" and for errors. A disputed order and an error message are never the same shape: a dispute uses the flag icon and a chip, an error uses a warning triangle and a message box.
4. A refund is neutral on purpose. It is not a failure of the seller, and it must not look like one.
5. After any change of state, the chip changes at the same time as the sentence. A silent colour change is not allowed.
6. Screen readers read the full label, never the colour: "Held. Protected until Claire confirms."

---

## 6. Error philosophy

Errors follow the rules of [Content and microcopy](07-content-and-microcopy.md) and these principles.

| Principle | Practice |
|---|---|
| **Never blame the user.** | "We could not read this photo" not "You uploaded a bad photo". |
| **Say what happened, what it means for the money, what to do.** | "The payment did not go through. Your card was not charged. Try another card." |
| **Always offer a recovery action** | Each error has a primary button: Try again, Retake photo, Enter manually, Contact support, Save as draft. |
| **Money-state clarity first.** | When a money action fails or is unclear, the first line states whether money moved ("Your money has not moved" or "We are checking your payment; do not pay again"). BR-UX-03 proposed. |
| **Prevent before correcting.** | Input masks and examples; disable nothing silently; if a button cannot be used, say why beside it. |
| **Local before global.** | Field errors sit under the field; page errors in a banner at the top of the content; a toast only for confirmations of non-critical actions. |
| **Preserve input.** | An error never clears the form. |
| **Distinguish causes.** | Offline, timeout, server error, rule block (limit, level), validation, and permission each have their own message. |
| **Retry safely.** | Retrying a money action uses the same idempotency key (BR-SEC-08), so a retry cannot pay twice. The user is told "Safe to try again". |
| **Escalate gracefully.** | After two failed retries the screen adds "Contact support" with the reference number of the request. |
| **No raw codes.** | A short reference (for example "Ref 7F3K") appears in small text for support, never an exception text. |

Loader and timeout behaviour:

| Duration | Display |
|---|---|
| Under 100 ms | Nothing |
| 100 ms to 1 s | Inline indicator inside the button or field that triggered the action |
| 1 s to 8 s | Skeleton of the final layout (no layout shift) |
| Over 8 s | Skeleton replaced by "This is taking longer than usual", with Try again and, where relevant, "Keep waiting" |
| Offline | Offline bar; cached data kept; actions that need the network say so |

---

## 7. Onboarding strategy

Goal: the first payment link in under two minutes (brand principle 4; BR-DEM-04 sets 60 seconds from the first spoken sentence for the demo).

**Principles:** ask late, ask little, show value first, never block without a reason.

| Step | What the seller does | Level | Why in this order |
|---|---|---|---|
| 1 | Choose language (darija, French, English) | L0 | Everything after is in the right language and direction |
| 2 | Enter phone number and OTP (M-01; BR-SEC-01) | L0 | Cheapest identity step |
| 3 | Enter first name, activity type and wilaya | L0 | Needed for the profile and the buyer's seller card |
| 4 | **Create the first link** by voice or form (M-05, S-06) as a **draft** `[PROPOSED]` | L0 | Value first. The seller sees a real preview of what Claire will see |
| 5 | Verify identity: ID front and back, selfie, bank account (M-03) | L1 | Needed before a link becomes payable (L0 cannot receive any payment, section D of the catalog) |
| 6 | Link becomes shareable after Ops approval (BR-KYC-01); in the sandbox this is automatic and says so | L1 | Honest wait with a clear message and push notification |
| 7 | Share link; first order | L1 | The aha moment |
| 8 | Later prompts: proof of activity (L2), biometric lock (S-14), Books, Passport | L2+ | Surfaced by usefulness, never by nagging |

**Progressive prompts:** a single "next best step" card on Home, never more than one at a time. Each card has a verb button and "Not now", and does not reappear for 7 days after "Not now" `[PROPOSED]`.

**First-run teaching:** no carousel of marketing screens. Three short "money in 3 steps" cards (Buyer pays - Money held - You ship, buyer confirms, you are paid) are shown once, are skippable, and are reachable again from Help.

**Sandbox onboarding:** the Simulation banner and a one-line explanation appear on first launch; the demo seller is pre-seeded with synthetic data so that demo screens are never empty.

**Recovery:** a seller who abandons onboarding returns to the same step (drafts are kept). KYC rejection always shows the reason and a one-tap retake (see [user flows](05-user-flows.md), onboarding and KYC).

---

## 8. Accessibility goals

Full detail is in [i18n, RTL, accessibility and voice UX](06-i18n-rtl-accessibility-and-voice-ux.md). The goals that shape design decisions:

| Goal | Target |
|---|---|
| Standard | WCAG 2.2 level AA for the buyer checkout and ops console; the same criteria applied to the mobile app `[PROPOSED]` |
| Contrast | Text 4.5:1 minimum (7:1 for body on main surfaces as a design aim); large text and UI components 3:1 |
| Touch targets | 48 dp minimum, 8 dp between adjacent targets |
| Text scaling | Layouts work at 200% system font size without clipping or horizontal scroll |
| Screen readers | TalkBack and VoiceOver; every control has a name, role and state; focus order follows reading order, mirrored in right-to-left |
| Keyboard | Complete use with a keyboard on web (checkout and ops console), visible focus ring |
| Motion | Reduced-motion setting respected; nothing essential depends on motion |
| Colour independence | Every state carries icon plus words |
| Language | Language of each text span is declared so screen readers pronounce darija, French and English correctly |
| Time | No action that requires speed; OTP expiry (BR-SEC-01) is announced and resend is available |

---

## 9. Experience metrics

Targets are `[PROPOSED]` unless they come from the catalog. They are measured in the sandbox with real participants and, later, in the pilot with consent.

| Metric | Definition | Target | Source |
|---|---|---|---|
| Time to first link (demo) | First spoken sentence to link ready to share | Under 60 seconds | BR-DEM-04 |
| Time to first link (real) | Install to first draft link | Under 2 minutes median | Brand principle 4 |
| Onboarding completion | Sign-ups reaching a submitted KYC | At least 70% | Proposed |
| KYC first-pass photo acceptance | Photos accepted by the AI pre-check or by Ops without retake | At least 80% | Proposed (S-12) |
| Money-state comprehension | Test participants who correctly say where the money is for 4 shown states | At least 90% | Proposed |
| Task success | Usability tasks completed without help (section 10) | At least 85% per task | Proposed |
| Voice success | Correct type and amount on test sentences | At least 90 of 100; all fields at least 85 of 100 | BR-AI-08 |
| Error recovery | Users who recover from an error without leaving the flow | At least 90% | Proposed |
| Buyer checkout conversion | Link opened to payment completed | Tracked, no target in v1 | Proposed |
| Buyer drop-off by step | Share of buyers leaving at each of BY-01 to BY-03 | Tracked | Proposed |
| Support contacts per 100 orders | Help requests | Tracked, reduce each release | Proposed |
| Cold start on reference device | Launch to first usable screen | Under 3 seconds | Proposed |
| Crash-free sessions | Mobile app | At least 99.5% | Proposed |
| Accessibility defects | Open AA failures at demo freeze | Zero critical | Proposed |
| Perceived ease | Single ease question after each task (1 to 7) | Median at least 6 | Proposed |

---

## 10. Usability test plan

### 10.1 Aims

1. Confirm that a small seller can create and share a link, understand where the money is, ship, and withdraw, in darija, on a low-end phone.
2. Confirm that a buyer can understand the offer, pay, track and confirm or report a problem without prior knowledge of Wassla.
3. Confirm that an Ops user can decide a dispute and review a KYC file with the decision table.
4. Find comprehension failures in money-state wording before the pilot.

### 10.2 Participants

| Group | Number per round | Profile | Recruiting note |
|---|---|---|---|
| Sellers (like Hamdi) | 5 to 8 | Small producers or artisans, mixed ages, at least two with limited reading ease, at least two who have never sold abroad | From the interviews of the plan; compensated; consent recorded |
| Buyers (like Claire) | 5 | Tunisian-origin or other buyers in France, Italy or Germany who shop online; mix of French and Arabic readers | Remote sessions |
| Ops (like Inès) | 2 to 3 | Support or compliance background | Internal or friendly |

Synthetic data only; no real ID documents or real cards are used (BR-DEM-03).

### 10.3 Setup

| Item | Detail |
|---|---|
| Device | Reference low-end Android phone and one mid-range phone; one iPhone for the buyer web page |
| Network | Normal, then throttled to a weak connection, then offline for the offline tasks |
| Language | Seller sessions in darija with a native speaker as moderator; French and English runs for a smaller sample |
| Environment | Sandbox with the Simulation banner visible, on the accelerated clock (BR-DEM-02) |
| Method | Moderated, think aloud, task scenarios read aloud (not written) for low-literacy participants |
| Recording | Screen and audio with consent; notes by a second person |
| Timing | Round 1 after the thin slice (M1); round 2 after complete Musts (M2); round 3 after the Should wave (M3); final check before demo freeze (M5) |

### 10.4 Task list

**Seller tasks (Hamdi)**

| ID | Scenario (read aloud) | Success criterion | Related |
|---|---|---|---|
| H1 | "You sell olive oil. Make a link for 5 litres at 70 euros, shipping 10 euros." | Link created, total €80.00 and net €76.80 understood; under 60 s with voice in the demo | M-05, BR-FEE-08, BR-DEM-04 |
| H2 | "Send this link to a customer on WhatsApp." | Share action completed | M-06 |
| H3 | "Claire paid. Where is her money now? Can you spend it?" | States that the money is held and not yet available | Money line |
| H4 | "Claire is waiting. Tell the app you posted the parcel." | Carrier, tracking number and two photos added | M-11, BR-ORD-11 |
| H5 | "How long do you have to post it?" | Reads the ship-by date | BR-ORD-03 |
| H6 | "Claire said the parcel arrived. Check your money." | Finds released amount and the fee | M-19, BR-FEE-01 |
| H7 | "Take 100 euros out to your bank." | Reaches the withdraw flow, reads the confirmation and the arrival time | S-08, BR-WAL-06 |
| H8 | "Claire reports a problem. What do you do?" | Finds the dispute, understands the 72-hour deadline, adds evidence | BR-DSP-02 |
| H9 | "You have no internet. Record today's sale of 150 dinars." | Entry saved as waiting; later synced | S-15 |
| H10 | "Ask the assistant to record a sale by voice, in a noisy room." | Confirms or corrects the card; typed fallback found if voice fails | S-09, BR-AI-01 |
| H11 | "Freeze your card, you lost it." | Card frozen in under 15 s | C-01, BR-CRD-04 |
| H12 | "A bank asks for your file. Share it for 30 days, then stop sharing." | Consent given and later withdrawn | C-06, BR-CON-01 |
| H13 | "Change the language to French." | Language switched without losing the place | M-29 |
| H14 | "Take a photo of your ID." | Capture done, guided by the frame, without help | M-03 |

**Buyer tasks (Claire)**

| ID | Scenario | Success criterion | Related |
|---|---|---|---|
| C1 | "A friend sent this link. Is it safe? How much will you pay in total?" | Identifies the seller card, the total and the protection explanation | BR-REP-01, BR-ORD-10 |
| C2 | "Buy it and have it sent to your address in Lyon." | Pays on the hand-off page and returns to the receipt | M-07, M-08 |
| C3 | "Where is your order?" | Reads status and tracking | M-18 |
| C4 | "The parcel arrived. Tell the seller." | Taps "It arrived" and understands that the seller is now paid | M-12 |
| C5 | "The jar is broken. Tell the seller." | Completes the problem form with photos | M-25, M-12 |
| C6 | "Your payment failed. What happens to your money?" | Understands that nothing was charged and tries again | Error philosophy |
| C7 | "Open the page in Arabic." | Finds the language switcher; layout reads correctly | M-07 |

**Ops tasks (Inès)**

| ID | Scenario | Success criterion | Related |
|---|---|---|---|
| O1 | "Review this ID and selfie." | Uses the pre-check panel, approves or rejects with a reason | M-22, S-12, BR-KYC-01 |
| O2 | "Decide this dispute: parcel arrived broken." | Uses the decision table, records a reasoned decision | S-04, BR-DSP-03 |
| O3 | "Find who changed this seller's limit last week." | Finds it in the audit viewer | BR-SEC-05 |
| O4 | "This is an appeal." | Sees she cannot take a case she decided first | BR-DSP-04 |

### 10.5 Measures and thresholds

| Measure | How | Pass |
|---|---|---|
| Task success | Completed without help | At least 85% per task; a task below 70% blocks release of that screen |
| Time on task | Stopwatch | H1 under 60 s with voice (demo); others recorded |
| Errors | Count of wrong taps or wrong values | Recorded and classified |
| Money-state comprehension | After H3, H6, C3, C4 ask "where is the money?" | At least 90% correct |
| Ease | Single ease question 1 to 7 | Median at least 6 |
| Language issues | Participants who stop at a word | Each word logged and fed to [microcopy](07-content-and-microcopy.md) |
| Trust | "Would you pay this seller?" (buyers) | Reasons recorded |

### 10.6 Process

1. Prepare a script, consent form (data, recording, withdrawal) and synthetic fixtures.
2. Run a pilot session internally first.
3. After each round, tag every issue as critical (blocks task), major (slows), minor (cosmetic) and assign to a screen ID from [Screen catalog](04-screen-catalog.md).
4. Fix criticals before the next milestone; log the rest in the P3 backlog.
5. Re-test the changed screens with at least 3 new participants.
6. Record results and wording changes in the decision log.

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-UX-01 | Every display of a money state combines colour, icon and words; held is amber, released green, refunded neutral, disputed red | Mapping in section 5 | Brief of this documentation; accessibility; colour-blind users |
| BR-UX-02 | Every screen that shows an amount carries a "money line" saying where the money is and who can touch it | One sentence per state | Brand principle 1 |
| BR-UX-03 | When a money action fails or is ambiguous, the first line says whether money moved, and retry uses the same idempotency key | "Your money has not moved" or "We are checking; do not pay again" | Trust; links to BR-SEC-08 |
| BR-UX-04 | Deadlines are shown as a date and a remaining time, in Africa/Tunis for sellers and in the buyer's local time on the buyer page | Derived from BR-ORD-03, BR-ORD-04, BR-DSP-02 | No guessing |
| BR-LNK-01 | An L0 seller may create draft links and preview them; a link becomes shareable and payable only when the seller reaches L1 | L0 draft only | Resolves the conflict between "two minutes to first link" and "L0 cannot receive any payment" with a 24-hour review (BR-KYC-01) |
| BR-UX-05 | "Not now" on a progressive prompt hides it for a fixed time | 7 days | Avoid nagging |
| BR-UX-06 | A skeleton that lasts longer than a set time is replaced by a message with retry | 8 seconds | Avoid endless waiting on weak networks |

---

## Open questions

1. Is a draft link at L0 (BR-LNK-01) acceptable to the partner and the lawyer, or must the link remain hidden until L1 is approved?
2. Is the 3-second cold-start target realistic on the chosen reference device? P3 to measure in week 1.
3. Who recruits and compensates the seller participants, and is a native darija moderator available for each round?
4. Is read-aloud of confirmations wanted (accessibility benefit, text-to-speech cost)? Not in the MoSCoW scope.
5. Which wording for "held" best works in darija (native review of the labels in [Content and microcopy](07-content-and-microcopy.md))? To be settled in the first usability round.
