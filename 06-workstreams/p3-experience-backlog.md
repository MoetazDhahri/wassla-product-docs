# P3 Experience: backlog

Purpose: the ordered, testable ticket list for the Experience workstream (design system, app shell, seller-app screens, buyer checkout, i18n and right-to-left, accessibility, simulation banner).

Owner: P3
Related: [Dependency map](00-dependency-map.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [P1 backlog](p1-money-backlog.md) · [P2 backlog](p2-trust-backlog.md) · [P4 backlog](p4-business-intelligence-backlog.md)

## How to read this backlog

- **Ticket fields:** ID, title, feature IDs, description, acceptance criteria, dependencies (ticket IDs), size, reviewer, documents to read.
- **Sizes (ticket level):** S ≈ 0.5 day, M ≈ 1 day, L ≈ 2.5 days of one person. A ticket larger than L must be split.
- **Reviewer:** the paired person. P3 and P4 review each other (UI and data or AI). For design system and accessibility tickets, P4 is the reviewer as the shared ownership table says.
- **Screens:** seller app screens are `SC-xx`, buyer checkout `BY-xx`, ops `OP-xx` (ops is built by P2). Screen IDs and layouts are in the screen catalog (`DS04`); this backlog refers to screens by name.
- **Doc codes** are defined in the [doc key](00-dependency-map.md#doc-key) of the dependency map.
- **Every UI ticket** includes, without repeating it: strings in ar-TN, fr and en, correct right-to-left layout, the simulation banner (`BR-DEM-01`), loading, empty and error states, and touch targets suitable for mid- and low-end Android phones.
- **Screens for P4 modules:** Assistant, Books, Inventory, Passport, Consent, Scores, Academy and Growth screens are built by P4. P3 provides the shell, navigation slot and components (P3-047).
- **Milestone windows** (assuming 20 working days): M0 days 1–2, M1 days 3–7, M2 days 8–12, M3 days 13–16, M4 days 17–18, M5 days 19–20.

## Feature coverage check

| Feature (UI = P3) | Tickets |
|---|---|
| M-01 | P3-008 |
| M-02 | P3-009 |
| M-03 | P3-021 |
| M-04 | P3-022 |
| M-05 | P3-010 |
| M-06 | P3-011 |
| M-07 | P3-007, P3-012, P3-030, P3-035 |
| M-08 | P3-013 |
| M-11 | P3-015 |
| M-12 | P3-016 |
| M-15 | P3-023 |
| M-16 | P3-024 |
| M-17 | P3-025 |
| M-18 | P3-014, P3-026 |
| M-19 | P3-017, P3-029 |
| M-20 | P3-018, P3-027 |
| M-25 | P3-028 |
| M-26 | P3-005, P3-019, P3-061 |
| M-29 | P3-001 to P3-004, P3-031, P3-047, P3-058 |
| M-30 (client use) | P3-006 |
| S-01 | P3-037 |
| S-04 | P3-042 |
| S-08 | P3-038 to P3-041, P3-045 |
| S-14 | P3-043 |
| S-15 | P3-044 |
| S-16 (seller message only; ops UI is P2) | P3-046 |
| C-01 | P3-050, P3-051 |
| C-02 | P3-052 |
| C-03 | P3-053 |
| C-04 | P3-054 |
| C-05 | P3-055 |
| C-13 | P3-056 |
| Cross-cutting | P3-020, P3-032 to P3-036, P3-048, P3-049, P3-057, P3-059 to P3-065 |

---

## M0 Foundations (days 1–2)

### P3-001 · Design tokens package
Features: M-29 · Size M · Reviewer P4 · Deps: P2-001 · Read: DS02, DS01, 00-product vision §10
Create `packages/design-tokens`: color, type scale, spacing, radius, elevation and motion values, with light theme first and the money-state colors (held amber, released olive, dispute red).
Acceptance criteria:
- Tokens are consumed by the app and the checkout page from one source.
- Each money state has a color and an icon token; color is never the only signal.
- Text and background pairs meet the contrast target in `DS06`.
- Changing a token updates both apps in one build.

### P3-002 · UI component library v0
Features: M-29 · Size M · Reviewer P4 · Deps: P3-001 · Read: DS02
Build the first components in `packages/ui`: button, text input, money text, status chip, card, list item, bottom sheet, banner, toast and empty state.
Acceptance criteria:
- Each component renders correctly in left-to-right and right-to-left.
- Money text formats minor units for the active language and never uses floating point arithmetic.
- Each component has a visual test and a usage example.
- Touch targets are at least 44 by 44 points.

### P3-003 · App shell with Expo Router and navigation
Features: M-29 · Size M · Reviewer P4 · Deps: P3-001, P2-001 · Read: DS03, AR03, ADR-002
Create `apps/mobile` with Expo Router, tab navigation, auth guard, theming, secure storage wrapper and an error boundary.
Acceptance criteria:
- The app starts on an Android mid-range emulator in under 4 seconds to the first screen.
- Unauthenticated users see only the login route.
- Navigation structure matches the information architecture document.
- A crash in one screen shows a recovery screen, not a blank page.

### P3-004 · i18n scaffold and right-to-left switching
Features: M-29 · Size M · Reviewer P4 · Deps: P3-003 · Read: DS06, ADR-014
Set up i18next with `ar-TN`, `fr` and `en`, runtime language change, and full right-to-left layout switching.
Acceptance criteria:
- Switching to Arabic mirrors layout, icons that imply direction, and text alignment without a restart where the platform allows it.
- A missing key fails a CI check, not a runtime blank.
- Dates, numbers and currency follow the active language rules (Latin digits decision recorded in `DS06`).
- All three language files exist from the first commit.

### P3-005 · Brand configuration and simulation banner component
Features: M-26, M-29 · Size S · Reviewer P4 · Deps: P3-002 · Read: DS02, ADR-001, ADR-020
Keep the product name, logo and colors in one brand configuration, and build the banner component that shows environment and clock mode.
Acceptance criteria:
- Renaming the product requires changing one file.
- The banner is visible, non-dismissible and readable in all three languages.
- It displays "Simulation" and, in accelerated mode, the simulated date and "1 minute = 1 day".
- The banner never overlaps content or the status bar.

### P3-006 · API client wiring with TanStack Query and the mock server
Features: M-30 · Size S · Reviewer P4 · Deps: P2-004, P3-003 · Read: AR03, AR05
Wire the generated client to TanStack Query in the app and checkout page, with a switch between the mock and the sandbox API.
Acceptance criteria:
- One environment variable switches mock and real API.
- Every request sends an idempotency key if state-changing, generated once per user action.
- Error codes from P1-035 map to message keys.
- Retries never repeat a state-changing request with a new key.

### P3-007 · Buyer checkout web scaffold with server rendering
Features: M-07 · Size M · Reviewer P4 · Deps: P3-002, P2-004 · Read: DS08, AR01, ADR-003
Create `apps/checkout-web` in Next.js with server-rendered pages so WhatsApp and social previews work, and mobile-first layout.
Acceptance criteria:
- A link URL returns server-rendered HTML with title, description and image for previews.
- The page needs no account and no install (`M-07`, `ADR-003`).
- The page works at 360 px width and above with no horizontal scroll.
- Language is chosen from the buyer's browser, with a visible switcher.

---

## M1 Thin slice (days 3–7)

### P3-008 · Sign-up and login screens
Features: M-01 · Size M · Reviewer P4 · Deps: P3-004, P3-006, P2-009 · Read: DS04, DS05, AR08
Build phone entry, OTP entry, resend with timer, and error states.
Acceptance criteria:
- Entering a valid phone number and code logs the user in in under 3 taps after the number.
- A wrong code, expired code and lockout each show a distinct, calm message (`BR-SEC-01`).
- The code field supports auto-fill from SMS on Android and iOS.
- The screen works in right-to-left with a left-to-right phone number input.

### P3-009 · Seller profile and settings
Features: M-02 · Size S · Reviewer P4 · Deps: P3-008, P2-012 · Read: DS04
Build profile view and edit, language choice, currency preference (EUR or TND), and sign-out.
Acceptance criteria:
- Language change applies immediately and is saved.
- Currency preference defaults to EUR and explains the exchange rate rule in one sentence (`BR-FX-02`).
- Name change after verification shows the re-verification notice.
- Sign-out clears secure storage.

### P3-010 · Create payment link screen
Features: M-05 · Size M · Reviewer P4 · Deps: P3-006, P4-007 · Read: DS05, BL12
Build the form for product, photo, price, shipping, countries (France, Italy, Germany), quantity and expiry, with a live summary of the buyer total, the fee and the net amount.
Acceptance criteria:
- The summary shows the €80 example as total €80.00, fee €3.20, net €76.80 for €70 plus €10 shipping (`BR-FEE-08`).
- Only France, Italy and Germany are selectable (`BR-ORD-12`).
- A total above the seller's per-order limit shows the limit message and cannot be submitted (`BR-KYC-04`).
- The form is usable with the keyboard open on a small screen and saves a draft if the app is closed.

### P3-011 · Link sharing: URL, QR code, WhatsApp button, rich preview
Features: M-06 · Size M · Reviewer P4 · Deps: P3-010 · Read: DS05, BL12, DS08
After creation, show the link, a QR code, a WhatsApp share button and copy, and make the link preview show the product and the guarantee.
Acceptance criteria:
- The WhatsApp button opens the share sheet with a message in the seller's language.
- The QR code scans to the same URL on two different phones.
- Pasting the link into a messaging app shows product, price and a trust line (server-rendered preview from P3-007).
- Sharing works from the order list as well as from the creation flow.

### P3-012 · Buyer checkout page
Features: M-07 · Size L · Reviewer P4 · Deps: P3-007, P1-010 · Read: DS08, BL12 (`BR-REP-01`)
Show the product, the exact total in EUR, seller verification level and completed orders, the delivery guarantee explained in plain words, a delivery address form, and the pay button.
Acceptance criteria:
- The total shown is the total charged; no fee line is shown to the buyer (`BR-FEE-02`).
- The page shows "Your money is held until you confirm delivery" in the buyer's language.
- Address and email are validated on blur; the pay button is always clickable and shows errors if invalid.
- An expired or used link shows a clear message and a way to contact the seller.

### P3-013 · Hosted card payment return states
Features: M-08 · Size M · Reviewer P4 · Deps: P3-012, P1-011 · Read: DS08, BL12 (`BR-SEC-02`)
Integrate the partner's hosted payment page redirect and build the success, failure, cancelled and 3-D Secure return pages.
Acceptance criteria:
- No card field exists on any Wassla page (`BR-SEC-02`).
- Success returns to a confirmation with the tracking link; failure offers a retry with the same order.
- Closing the payment page and returning does not create a second order.
- All four return states display the simulation banner.

### P3-014 · Order detail screen
Features: M-18, M-19 · Size M · Reviewer P4 · Deps: P3-006, P4-012, P1-012 · Read: DS04, BL02
Show one order with the money state in plain words, the timeline, the next action, the fee and net amount, and the buyer's shipping address.
Acceptance criteria:
- Each state shows a sentence such as "Your money is safe until Claire confirms" with the right icon and color.
- The timeline lists events in order with time in Africa/Tunis.
- The next action appears at the top: ship, wait, respond to dispute.
- The "released" view shows exactly €76.80 for the €80 example (AT4).

### P3-015 · Shipping entry screen
Features: M-11 · Size M · Reviewer P4 · Deps: P3-014, P4-009 · Read: DS05, BL12 (`BR-ORD-11`)
Capture carrier, tracking number, parcel photo and shipping receipt photo with the camera.
Acceptance criteria:
- The send button stays enabled; missing items show a clear list of what is missing (`BR-ORD-11`).
- Photos are compressed on the device and uploads resume after a network drop.
- After sending, the order moves to shipped and shows the buyer's confirmation window.
- The screen works on a low-end Android device with a 2 MB photo limit message if exceeded.

### P3-016 · Buyer tracking page and buyer actions
Features: M-12 · Size M · Reviewer P4 · Deps: P3-012, P1-015 · Read: DS08, BL02
Give the buyer a tracking page by secret link with the status, and the two buttons "It arrived" and "I have a problem".
Acceptance criteria:
- The page shows status and the date by which the buyer should confirm (5-day window, `BR-ORD-04`).
- "It arrived" asks for one confirmation tap and then shows that money is released to the seller.
- "I have a problem" opens the dispute reason screen (P3-028).
- Visiting the page without the token shows nothing about the order.

### P3-017 · Dashboard version 0
Features: M-19 · Size M · Reviewer P4 · Deps: P4-013, P3-006 · Read: DS04
Show money held, money released, money in transit and the count of orders per state.
Acceptance criteria:
- Figures come only from the dashboard read model; no number is calculated in the app.
- The amounts add up to the order list totals (AT12).
- Pull to refresh updates the figures.
- A seller with no orders sees an actionable empty state: "Create your first link".

### P3-018 · Push registration and in-app inbox
Features: M-20 · Size M · Reviewer P4 · Deps: P4-011 · Read: DS04, BL11, ADR-012
Register the device for push notifications and show an in-app list of notifications that deep-link to the order.
Acceptance criteria:
- The permission request appears at a meaningful moment with a one-line reason, not at first launch.
- A tap on a notification opens the right order screen.
- Notifications are shown in the user's language and stored in the inbox if push is off.
- The unread count is correct after reading on another device.

### P3-019 · Simulation banner on every surface
Features: M-26 · Size S · Reviewer P4 · Deps: P3-005, P1-019 · Read: DS02, ADR-020, BL00 §M
Show the banner on mobile, checkout page (including the hosted payment return), and verify the ops console includes it.
Acceptance criteria:
- A screenshot test for each screen type confirms the banner exists (AT29).
- The banner appears when the API flag says simulation and cannot be hidden by a setting.
- Share previews and generated PDFs carry a simulation mark.
- A new screen without the banner fails a lint or test check.

### P3-020 · Mobile end-to-end test for the thin slice
Features: cross-cutting (tests) · Size M · Reviewer P4 · Deps: P3-013, P3-015, P3-016 · Read: AR10, DM2
Automate the thin slice on the mobile app and checkout page: login, create link, pay, ship, confirm, see release.
Acceptance criteria:
- The test runs on an emulator in CI and on a real device on demand.
- It checks the seller's final figure of €76.80 on screen.
- It fails if the banner is missing.
- It runs on every pull request touching `apps/mobile` or `apps/checkout-web`.

---

## M2 Complete Musts (days 8–12)

### P3-021 · KYC flow screens
Features: M-03 · Size L · Reviewer P4 · Deps: P2-013, P2-014, P3-008 · Read: DS05, BL07
Guide the seller through levels: ID card capture, selfie, RIB entry, proof of activity, with status, rejection reasons and the next step.
Acceptance criteria:
- Document capture detects blur and glare and asks for a retake before upload.
- Each level shows what it unlocks (limits, wallet, card) in plain words.
- A rejection shows the reason and a retake button.
- The flow can be left and resumed without losing uploaded items.

### P3-022 · Limits display and blocked messages
Features: M-04 · Size S · Reviewer P4 · Deps: P2-022, P3-021 · Read: DS04, BL07 (`BR-KYC-04`)
Show the seller's per-order and monthly limits with remaining amount, and the clear message when a link or payment is blocked.
Acceptance criteria:
- Limits per level match section D of the catalog in display (AT13).
- The remaining monthly amount updates after each released or held order.
- A blocked link states why and how to raise the level.
- The buyer never sees seller limits.

### P3-023 · Currency choice and exchange rate before release
Features: M-15 · Size M · Reviewer P4 · Deps: P4-015, P1-016 · Read: DS05, BL03 (`BR-FX-02`, `BR-FX-03`)
Let the seller choose EUR or TND and show the rate, the converted amount and the fee before the release happens.
Acceptance criteria:
- The seller sees fee, net and rate before the buyer confirms.
- The planning rate is labelled as an estimate until the release-day rate applies (`BR-FX-06`).
- Choosing TND shows the TND amount in millimes rounded for display only.
- A changed choice applies to future releases, not past ones.

### P3-024 · Payout screens
Features: M-16 · Size M · Reviewer P4 · Deps: P1-028, P3-023 · Read: DS05, BL04
Show payout request, status through pending out, and failure, using the seller's verified RIB.
Acceptance criteria:
- A payout attempt on held money shows the standard message from P1-029 (AT3).
- A RIB not in the seller's name shows the verification step.
- The screen shows the amount, expected arrival and status.
- A failed payout shows the reason and "try again".

### P3-025 · Refund screens
Features: M-17 · Size M · Reviewer P4 · Deps: P1-026, P1-027 · Read: DS05, BL06
Show the refund result to the seller and to the buyer, full and partial, with amounts.
Acceptance criteria:
- A full refund shows the original total and "No fee was charged" (`BR-FEE-06`).
- A partial refund shows refunded amount, released amount, fee on the released amount and net.
- The buyer sees when the money returns to the card.
- Amounts match the ledger exactly (AT12).

### P3-026 · Transaction history and receipts
Features: M-18 · Size M · Reviewer P4 · Deps: P4-012, P4-019 · Read: DS04, BL12
Show the list with filters, search, and a receipt view for each order.
Acceptance criteria:
- Filtering by state and by date range returns the right orders.
- The receipt shows items, total, fee, net, order number and dates.
- The list is usable offline in read-only mode with the last loaded data (AT26 for reading).
- A seller with 500 orders scrolls smoothly on a low-end phone.

### P3-027 · Notification preferences
Features: M-20 · Size S · Reviewer P4 · Deps: P4-017, P2-012 · Read: DS04, BL11
Let the user choose channels per kind of message, with security messages always on.
Acceptance criteria:
- Push, SMS, WhatsApp and email can each be switched where allowed.
- Security and money-movement messages cannot be switched off.
- The language of messages follows the profile language.
- Changes are saved and applied on the next message.

### P3-028 · Minimal dispute screens
Features: M-25 · Size M · Reviewer P4 · Deps: P2-023 · Read: DS05, BL06 (`BR-DSP-01`)
Build the buyer's reason selection and message, and the seller's view showing a frozen order.
Acceptance criteria:
- The buyer picks one reason from the decision table list and can add text.
- The seller sees that release is frozen and when to respond.
- The order screen on both sides shows the disputed state in plain words.
- Opening a dispute twice shows the existing one.

### P3-029 · Dashboard version 1
Features: M-19 · Size M · Reviewer P4 · Deps: P3-017, P4-013 · Read: DS04
Complete the dashboard with order lists by state, time filters and quick actions.
Acceptance criteria:
- Each tile opens the filtered list that sums to the tile figure.
- Shipping-due orders are highlighted with the number of days left (`BR-ORD-03`).
- The figures are identical to the history totals for the same filter.
- First paint on a mid-range device takes under 2 seconds with cached data.

### P3-030 · Checkout in three languages with error states
Features: M-07 · Size M · Reviewer P4 · Deps: P3-012, P3-004 · Read: DS08, DS07
Finish buyer checkout: Arabic, French and English strings, all error and expired states, address validation by country.
Acceptance criteria:
- The page is correct in right-to-left Arabic at 360 px.
- Address formats for France, Italy and Germany validate and show examples.
- A network failure keeps the typed data and offers retry.
- Every message is from the content catalog (`DS07`).

### P3-031 · Loading, empty and error states
Features: M-29 · Size M · Reviewer P4 · Deps: P3-014 · Read: DS01, DS02
Add skeletons, empty states and recoverable error states to every Must screen.
Acceptance criteria:
- No spinner is shown for loads under 1 second; skeletons for longer.
- Each error has a recovery action.
- Empty states offer one next action.
- No screen shows raw error codes.

### P3-032 · Translations for the Must screens
Features: cross-cutting (translations) · Size M · Reviewer P4 · Deps: P3-004, P1-035 · Read: DS06, DS07
Complete ar-TN, fr and en for every Must screen and every error key from P1, P2 and P4.
Acceptance criteria:
- No key is missing in any language (CI check).
- The darija text is reviewed by a native speaker `[CONFIRM]`.
- Money-state words are consistent across screens and the checkout page.
- The refusal message for held funds is identical wherever it appears (AT3).

### P3-033 · Right-to-left review pass
Features: cross-cutting · Size S · Reviewer P4 · Deps: P3-032 · Read: DS06
Walk every Must screen in Arabic and fix mirroring, truncation, number direction and icons.
Acceptance criteria:
- A checklist per screen is completed (AT28).
- No text is clipped at 200% font scale.
- Mixed text such as a phone number or an order ID stays readable.
- Screenshots in Arabic are stored for comparison.

### P3-034 · Accessibility pass version 1
Features: cross-cutting (accessibility) · Size M · Reviewer P4 · Deps: P3-031 · Read: DS06
Check contrast, touch targets, screen-reader labels, focus order and motion on the Must screens.
Acceptance criteria:
- Every interactive element has an accessible name in each language.
- A screen reader can complete login, link creation and order confirmation.
- Contrast and target sizes meet the targets in `DS06` (AT30).
- Findings are fixed or logged with an owner.

### P3-035 · Checkout web end-to-end tests
Features: M-07 (tests) · Size M · Reviewer P4 · Deps: P3-030 · Read: AR10
Automate the buyer journey on the web page in three languages and two screen widths.
Acceptance criteria:
- Payment success, failure, cancel and expired link are covered.
- The test checks the total shown equals the total charged.
- It runs in CI on every pull request touching `apps/checkout-web`.
- The preview metadata is asserted.

### P3-036 · Low-end Android performance baseline
Features: cross-cutting · Size S · Reviewer P4 · Deps: P3-029 · Read: AR03
Measure start time, list scroll and memory on a low-end device and record the baseline.
Acceptance criteria:
- A baseline table exists for start time, dashboard load and list scroll frames.
- Any screen worse than the target is logged with a fix.
- The test device model is documented.
- The baseline is repeated before M5.

---

## M3 Should wave (days 13–16)

### P3-037 · PDF invoice and receipt screens
Features: S-01 · Size M · Reviewer P4 · Deps: P4-027 · Read: DS05, BL10
Generate, preview and share the PDF invoice or receipt that contains the payment link.
Acceptance criteria:
- The PDF opens in the system viewer and can be shared by WhatsApp and email.
- The document includes the link and a simulation mark in sandbox.
- Arabic and French documents render correctly, including right-to-left.
- The totals equal the order totals to the cent.

### P3-038 · Wallet screens
Features: S-08 · Size L · Reviewer P4 · Deps: P1-038, P1-045 · Read: DS04, BL04
Show the wallet with EUR and TND sub-balances (held, available, pending out), history and statements.
Acceptance criteria:
- The three sub-balances appear with plain-word labels and the amounts sum correctly (AT12).
- Each history line links to its order.
- A tooltip explains who holds the money (`BR-WAL-01`).
- The screen works in read-only offline mode with a "last updated" time.

### P3-039 · Withdrawal flow
Features: S-08 · Size M · Reviewer P4 · Deps: P3-038, P1-039, P2-043 · Read: DS05, BL04 (`BR-WAL-06`)
Build amount entry, minimum validation, OTP step-up, confirmation and status.
Acceptance criteria:
- An amount below €5 (or 15 TND) shows the minimum message before the request (AT14).
- A withdrawal needs OTP and a clear confirmation screen showing the RIB tail and the amount.
- Attempting to withdraw held money shows the standard message (AT3).
- Double tapping the button sends one request (AT24).

### P3-040 · Top-up screen
Features: S-08 · Size S · Reviewer P4 · Deps: P3-038, P1-040 · Read: DS05, BL04 (`BR-WAL-07`)
Show the bank-transfer instructions for top-up and its status.
Acceptance criteria:
- A user below L2 sees what is needed to enable top-up.
- The transfer reference is copyable.
- The screen states that the transfer must come from an account in the user's own name.
- No card top-up option is shown.

### P3-041 · Currency conversion screen with quote countdown
Features: S-08 · Size M · Reviewer P4 · Deps: P1-042 · Read: DS05, BL03 (`BR-WAL-08`, `BR-FX-04`)
Show the rate, fee, resulting amount and a 30-second countdown before the user confirms.
Acceptance criteria:
- At 0 seconds the quote is replaced by a refresh button, and confirming an old quote is not possible (AT16).
- Fee or spread appears before the confirm button.
- The conversion result matches the posting in the wallet history.
- The countdown is announced to screen readers without being noisy.

### P3-042 · Full dispute screens
Features: S-04 · Size L · Reviewer P4 · Deps: P2-035, P2-036, P2-037, P3-028 · Read: DS05, BL06
Build evidence upload for both sides, the seller response form, the dispute timeline, the decision view and the appeal.
Acceptance criteria:
- The seller sees a countdown for the 72-hour response (`BR-DSP-02`) (AT5).
- The decision screen shows the reason and the rule from the decision table.
- An appeal button is shown for 48 hours after the decision and then hidden (`BR-DSP-04`).
- All dispute texts are available in three languages.

### P3-043 · Biometric login and device binding screens
Features: S-14 · Size M · Reviewer P4 · Deps: P2-041 · Read: DS05, AR08
Offer biometric login after the first OTP login, and a device list with removal.
Acceptance criteria:
- The prompt is shown once and can be changed in settings.
- A failed biometric attempt falls back to OTP without data loss (AT27).
- The device list shows name, last use and a remove button.
- Biometrics unavailable on the device hides the option rather than failing.

### P3-044 · Offline queue indicators
Features: S-15 · Size M · Reviewer P4 · Deps: P4-045 · Read: DS04, ADR-013
Show pending and synced entries for Books and voice, the sync state and a failed-entry fix.
Acceptance criteria:
- An entry created offline shows "waiting to sync" and moves to "synced" without duplicates (AT26).
- The user can edit or delete an unsynced entry.
- The state is visible without opening a menu.
- Money-moving actions (payout, release) show "needs connection" instead of queueing.

### P3-045 · Auto-payout setting and balance cap messaging
Features: S-08 · Size S · Reviewer P4 · Deps: P1-043, P1-041 · Read: DS05, BL04 (`BR-WAL-05`, `BR-WAL-09`)
Show the auto-payout switch with threshold and the remaining room under the balance cap.
Acceptance criteria:
- The switch is off by default and needs OTP to turn on.
- The cap and remaining room for the user's level are shown (AT15).
- A message appears when a release is waiting because of the cap.
- The explanation fits on one screen without scrolling at normal font size.

### P3-046 · Chargeback seller messaging
Features: S-16 (seller side) · Size S · Reviewer P4 · Deps: P1-046, P1-047 · Read: BL06
Show the seller what a chargeback is, the amount, the receivable and that withdrawals are blocked until cleared.
Acceptance criteria:
- The message states what happened and what to do next in plain words.
- The blocked-withdrawal state is the same in wallet, withdraw and assistant (AT23).
- A link opens the order and its evidence.
- The wording is reviewed with P2 (ops).

### P3-047 · Navigation slots for the assistant, Books and Passport modules
Features: M-29 · Size S · Reviewer P4 · Deps: P3-003 · Read: DS03, AR03
Provide the navigation entries, route structure, theming and shared components that P4's modules plug into.
Acceptance criteria:
- A P4 module can be added by registering a route without editing the shell.
- Module screens use the same tokens, banner and language switching.
- Back navigation and deep links work from notifications.
- P4 confirms the slots work with the assistant and Books screens.

### P3-048 · Demo script version 1 and first rehearsal
Features: cross-cutting (demo) · Size M · Reviewer P4 · Deps: P3-038, P3-042, P4-032 · Read: DM1, DM2
Write the first run sheet from the current build and rehearse it with all four team members.
Acceptance criteria:
- The run sheet follows `DM1` and lists any step that cannot be done yet.
- The rehearsal is timed; steps over budget are marked.
- Problems found are logged as tickets for each owner.
- The next rehearsal date is set.

### P3-049 · Translations for the Should screens
Features: cross-cutting (translations) · Size M · Reviewer P4 · Deps: P3-032 · Read: DS06, DS07
Complete ar-TN, fr and en for wallet, disputes, biometric, offline and invoice screens, and coordinate with P4 for the assistant and Books strings.
Acceptance criteria:
- No missing key in any language.
- Native review of the darija text is done or flagged `[CONFIRM]`.
- Terms such as "available" and "held" match the glossary.
- P4's module strings follow the same glossary.

---

## M4 Could and hardening (days 17–18)

> Start Coulds only when no Must or Should is red in the demo run (`02-moscow-scope.md`, cut line).

### P3-050 · Card screens
Features: C-01 · Size L · Reviewer P4 · Deps: P1-050, P1-051, P1-054 · Read: DS05, BL05
Build card issue, the card view with details revealed through the partner's secure widget, freeze, limits and replace.
Acceptance criteria:
- Details show only after biometric check and OTP, for a short time, inside the partner's widget (`BR-CRD-05`) (AT17).
- Freeze and unfreeze take effect in one tap and show the state at once (AT18).
- The card screen is labelled "Simulated card" in sandbox.
- A user at L1 sees what is needed to unlock a card.

### P3-051 · Card spend notifications and declined states
Features: C-01 · Size S · Reviewer P4 · Deps: P1-053, P1-055 · Read: BL05, BL11
Show spend notifications, the in-app approval screen for online purchases and the reason for a decline.
Acceptance criteria:
- A decline due to balance, freeze, limit or category shows the correct reason (AT18).
- An online purchase approval shows merchant, amount and a timeout.
- The settled spend appears in history.
- Notifications use the preference settings.

### P3-052 · Business account roles screens
Features: C-02 · Size M · Reviewer P4 · Deps: P2-046 · Read: DS05, BL07
Build invite, role assignment and removal for staff users.
Acceptance criteria:
- Role descriptions are in plain words in three languages.
- A viewer sees no create, withdraw or card actions.
- Removing a user ends their sessions.
- Withdrawals still show the owner's step-up.

### P3-053 · Exports and monthly statements screens
Features: C-03 · Size S · Reviewer P4 · Deps: P4-059 · Read: DS05
Let the seller choose a month, preview and share the statement.
Acceptance criteria:
- A statement for a month matches the wallet history totals (AT12).
- Export formats are those offered by the backend.
- The simulation mark appears on exports.
- Sharing uses the system share sheet.

### P3-054 · QR point-of-sale screen
Features: C-04 · Size M · Reviewer P4 · Deps: P1-056 · Read: DS05
Show the amount entry, a QR code and the payment result for an in-person sale.
Acceptance criteria:
- The QR code is readable at arm's length on a mid-range screen.
- The result screen confirms the amount that arrived in the wallet.
- Limits and caps are shown when they block a sale.
- The screen can be cut without affecting other features.

### P3-055 · In-app help and ticketing screens
Features: C-05 · Size S · Reviewer P4 · Deps: P2-047 · Read: DS05
Add a help entry with a short form that attaches the current screen or order.
Acceptance criteria:
- A request can be sent in under 4 taps from any order screen.
- The user sees replies in the app.
- The form warns not to type passwords, OTPs or card numbers.
- Tickets are visible only to the user.

### P3-056 · Wallet-pay tokenization screens
Features: C-13 · Size M · Reviewer P4 · Deps: P1-057 · Read: DS05, BL05
Build "add to phone wallet" and token removal screens.
Acceptance criteria:
- Adding needs biometric check and OTP.
- The result shows clear success or a failure reason.
- Removal is available from the card screen.
- Hidden if the platform or sandbox does not support it.

### P3-057 · Accessibility pass version 2
Features: cross-cutting (accessibility) · Size M · Reviewer P4 · Deps: P3-034 · Read: DS06
Repeat the pass on all screens including Should and Could, add font scaling and a full screen-reader walk-through of the demo path.
Acceptance criteria:
- A screen reader user can complete AT2, AT4 and the dispute branch without sight.
- All text scales to 200% without loss of function.
- Findings are fixed or accepted with a documented reason.
- Results are summarized in the accessibility checks of `02-acceptance-tests.md` (AT30).

### P3-058 · Motion and polish for state changes
Features: M-29 · Size M · Reviewer P4 · Deps: P3-031 · Read: DS01, DS02
Add quiet motion that shows state changes (held to released), respecting reduced-motion settings.
Acceptance criteria:
- Motion is used only to explain a change, never decoration.
- Reduced-motion users get no movement but still see the change.
- No animation drops frames on the reference low-end device.
- Motion tokens come from the design tokens package.

### P3-059 · Over-the-air updates, bundle size and performance
Features: cross-cutting · Size S · Reviewer P4 · Deps: P3-036 · Read: AR03
Configure over-the-air updates and reduce bundle size and start time.
Acceptance criteria:
- An update can be pushed to the sandbox build without a store release.
- Updates are signed and can be rolled back.
- Start time stays within the baseline of P3-036.
- Update is disabled during the demo freeze.

---

## M5 Demo freeze (days 19–20)

### P3-060 · Demo device setup on a real phone
Features: cross-cutting (demo) · Size M · Reviewer P4 · Deps: P3-048 · Read: DM1
Prepare two real phones (seller and buyer roles), accounts, language settings, notification settings and charging, with the demo seed loaded.
Acceptance criteria:
- Each phone runs the frozen build and shows the simulation banner on first screen.
- Notifications arrive within 5 seconds in the demo network setup.
- The screen recorder and do-not-disturb settings are configured.
- A backup phone is set up identically.

### P3-061 · Banner and state coverage audit
Features: M-26 · Size S · Reviewer P4 · Deps: P3-019 · Read: DM2 (AT29)
Walk every screen of every app and verify that the banner appears and that every order state has been seen at least once.
Acceptance criteria:
- A table lists every screen with the banner confirmed.
- A table lists every order state with the screenshot of where it appears.
- Missing items become fixes the same day.
- The audit is repeated after the freeze.

### P3-062 · Rehearsals and demo script version 2
Features: cross-cutting (demo) · Size M · Reviewer P4 · Deps: P3-048 · Read: DM1, DM2
Run timed rehearsals, finalize the run sheet and the Q&A preparation, and practise the failure playbook.
Acceptance criteria:
- Three timed rehearsals finish within 3 minutes.
- Roles of the four members are fixed and rehearsed.
- The failure playbook is rehearsed once, including switching to the recorded video.
- The final run sheet is printed and saved on two devices.

### P3-063 · Right-to-left and translation freeze
Features: cross-cutting · Size S · Reviewer P4 · Deps: P3-049 · Read: DS06
Final check of all languages and freeze of strings.
Acceptance criteria:
- No missing keys and no untranslated strings in the demo path.
- A last Arabic walk-through finds no mirroring defects.
- String changes after the freeze need agreement of the team.
- Text in screenshots and the video matches the build.

### P3-064 · Installable build distribution
Features: cross-cutting · Size S · Reviewer P4 · Deps: P3-059 · Read: AR03, DM1
Make the frozen build installable on the demo phones and on judges' devices if asked, without store review.
Acceptance criteria:
- An installable file or test link works on Android and on iOS.
- Instructions are one page.
- The build points to the sandbox only.
- A QR code for install is on the backup slide.

### P3-065 · Documentation upkeep for design
Features: cross-cutting (docs) · Size S · Reviewer P4 · Deps: P3-062 · Read: DS01 to DS08
Update the design documents to match what was built and record proposed catalog additions.
Acceptance criteria:
- The screen catalog matches the shipped screens and IDs.
- Content and microcopy files contain the final text.
- Deviations from the catalog are listed as proposed additions.
- Open questions are answered or carried forward.

---

## Effort summary per milestone

Ticket size values: S 0.5, M 1, L 2.5 person-days. Capacity is the milestone window in days, for one person, under the 20-day assumption.

| Milestone | Tickets | S / M / L | Planned person-days | Window (days) | Gap |
|---|---|---|---|---|---|
| M0 Foundations | 7 | 2 / 5 / 0 | 6.0 | 2 | +4.0 |
| M1 Thin slice | 13 | 2 / 10 / 1 | 13.5 | 5 | +8.5 |
| M2 Complete Musts | 16 | 4 / 11 / 1 | 15.5 | 5 | +10.5 |
| M3 Should wave | 13 | 4 / 7 / 2 | 14.0 | 4 | +10.0 |
| M4 Could and hardening | 10 | 4 / 5 / 1 | 9.5 | 2 | +7.5 |
| M5 Demo freeze | 6 | 4 / 2 / 0 | 4.0 | 2 | +2.0 |
| **Total** | **65** | | **62.5** | **20** | **+42.5** |

Reading the table:
- Must tickets (M0 to M2) total 35.0 person-days against about 30 in the load table of `03-team-and-work-split.md` and a 12-day window.
- P3 has the most screens in the product. The mock server (P2-004) makes it possible to build every M1 and M2 ticket before the real backend exists.
- If time is short, build in this order: M1 tickets, then P3-021 to P3-024, P3-028 and P3-029 (the minimal Musts), then wallet (P3-038, P3-039), then disputes (P3-042). The Could tickets (P3-050 to P3-056) go first.
- Accessibility and right-to-left passes (P3-033, P3-034, P3-057, P3-063) are not optional: they are part of the Definition of Done and of AT28 and AT30.

## Open questions

1. **Digits in Arabic screens:** Latin or Arabic-Indic digits for amounts in `ar-TN`? Proposed: Latin digits for money and Arabic script for text, decided in `DS06`. Needs a user decision.
2. **Darija review:** who is the native reviewer and when? Translation freeze (P3-063) depends on it `[CONFIRM]`.
3. **Install path for judges:** can judges install a sandbox build, or is the demo only on team phones?
4. **Buyer languages:** the checkout detects the browser language. Is French the default for buyers when the browser language is unsupported?
5. **Calendar:** the P3 load (about 56 person-days) does not fit 20 working days. Which cut line applies if the date cannot move?
6. **Notification permission timing:** is a first-order prompt acceptable, or must the permission be asked at sign-up for the demo to show push?
