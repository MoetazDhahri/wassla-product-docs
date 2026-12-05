# Design System

**Purpose:** the tokens (colour, type, space, shape, elevation, icons, motion) and the component catalogue used by the seller app, the buyer checkout and the ops console.
**Owner:** P3 (Experience)
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Navigation](03-information-architecture-and-navigation.md) · [Screen catalog](04-screen-catalog.md) · [i18n, RTL, accessibility and voice](06-i18n-rtl-accessibility-and-voice-ux.md) · [Content and microcopy](07-content-and-microcopy.md) · [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md) · [Vision and brand](../00-product/01-vision-and-brand.md)

All values are `[PROPOSED]` starting points for the first build (M-29). They live in `packages/design-tokens` and are consumed by `packages/ui` (mobile) and by the web apps. Components never use raw values; they use the token names below. Token names are semantic (what it is for), never literal (what colour it is).

---

## 1. Foundations

| Topic | Decision |
|---|---|
| Rhythm | 4 dp base unit. Sizes, spacing and line heights are multiples of 4; blocks use multiples of 8. |
| Colour balance | 60% sand neutrals (canvas and surfaces), 30% ink (text, icons, borders, structure), 10% teal action. Status colours are semantic and used only on status elements; they are outside the 10%. |
| Depth | Borders first. Shadow only for floating layers (sheet, menu, toast). |
| Direction | Layout tokens use start and end, never left and right. |
| Themes | Light only in v1 (section 8). |
| Platforms | React Native (seller app) and web (checkout, ops console) share the same token values. |

---

## 2. Colour

### 2.1 Palette

| Token (palette) | Hex | Used for |
|---|---|---|
| sand-0 | `#FFFFFF` | Input fill, card on canvas where lift is needed |
| sand-50 | `#FBF8F2` | **Canvas** (about 60% of any screen) |
| sand-100 | `#F4EEE3` | Secondary surface (cards, sections) |
| sand-200 | `#E8DFCF` | Sunken areas, skeleton, gauge track |
| sand-300 | `#D6CBB6` | Subtle dividers and card borders |
| sand-500 | `#7C7466` | Strong border (inputs and controls) |
| ink-900 | `#1B2A2F` | Primary text, icons |
| ink-600 | `#4A5A61` | Secondary text |
| ink-500 | `#5F6E74` | Muted text and metadata |
| teal-700 | `#0B5563` | **Primary action**, links, active tab |
| teal-800 | `#08424D` | Pressed primary |
| teal-50 | `#E3F1F3` | Selected row, info background |
| amber-bg / fg / line | `#FFF0CC` / `#6B4200` / `#B07800` | Held |
| green-bg / fg / line | `#E3F3E5` / `#1B5E2B` / `#3F8A46` | Released, success |
| neutral-bg / fg / line | `#E9E9E4` / `#3A4850` / `#5F6E74` | Refunded and other neutral states |
| red-bg / fg / line | `#FCE4E1` / `#8A1C1C` / `#B3261E` | Disputed, errors |
| red-600 | `#9F1F18` | Danger button fill |
| violet-700 | `#4A2C7A` | **Simulation banner only** (reserved; used for nothing else) |

### 2.2 Semantic roles and contrast (WCAG 2.2 AA)

Ratios were computed with the WCAG relative-luminance formula. Required: 4.5:1 for text under 18 sp regular or 14 sp bold, 3:1 for large text and for UI component boundaries and icons.

| Role token | Foreground | Background | Ratio | Requirement | Result |
|---|---|---|---|---|---|
| text-primary | ink-900 | sand-50 | 13.96:1 | 4.5 | Pass |
| text-primary on surface | ink-900 | sand-100 | 12.82:1 | 4.5 | Pass |
| text-primary on sunken | ink-900 | sand-200 | 11.20:1 | 4.5 | Pass |
| text-secondary | ink-600 | sand-50 | 6.77:1 | 4.5 | Pass |
| text-secondary on surface | ink-600 | sand-100 | 6.21:1 | 4.5 | Pass |
| text-muted | ink-500 | sand-50 | 4.99:1 | 4.5 | Pass |
| text-muted on surface | ink-500 | sand-100 | 4.58:1 | 4.5 | Pass (minimum) |
| placeholder (format hints) | `#6A6A62` | sand-0 | 5.45:1 | 4.5 | Pass |
| action-primary label | sand-0 | teal-700 | 8.42:1 | 4.5 | Pass |
| action-primary pressed label | sand-0 | teal-800 | 11.07:1 | 4.5 | Pass |
| link and secondary-button label | teal-700 | sand-50 | 7.94:1 | 4.5 | Pass |
| selected / info text | teal-700 | teal-50 | 7.28:1 | 4.5 | Pass |
| border-control (input boundary) | sand-500 | sand-0 | 4.62:1 | 3.0 | Pass |
| border-control on canvas | sand-500 | sand-50 | 4.36:1 | 3.0 | Pass |
| border-subtle (dividers only) | sand-300 | sand-50 | 1.51:1 | not required (decorative, never the only boundary of a control) | Allowed |
| focus-ring | ink-900 | sand-50 | 13.96:1 | 3.0 | Pass |
| held text | amber-fg | amber-bg | 7.73:1 | 4.5 | Pass |
| held line (chip border) | amber-line | sand-50 | 3.58:1 | 3.0 | Pass |
| released text | green-fg | green-bg | 6.79:1 | 4.5 | Pass |
| released line | green-line | sand-50 | 4.01:1 | 3.0 | Pass |
| refunded text | neutral-fg | neutral-bg | 7.76:1 | 4.5 | Pass |
| refunded line | neutral-line | sand-50 | 4.99:1 | 3.0 | Pass |
| disputed and error text | red-fg | red-bg | 7.65:1 | 4.5 | Pass |
| error text on canvas | `#B3261E` | sand-50 | 6.17:1 | 4.5 | Pass |
| error text on white | `#B3261E` | sand-0 | 6.54:1 | 4.5 | Pass |
| disputed line | red-line | sand-50 | 6.17:1 | 3.0 | Pass |
| danger button label | sand-0 | red-600 | 7.83:1 | 4.5 | Pass |
| simulation banner text | sand-0 | violet-700 | 10.87:1 | 4.5 | Pass |
| toast text | sand-0 | ink-900 | 14.80:1 | 4.5 | Pass |
| disabled text | `#8B8B84` | `#E8E6E0` | 2.75:1 | exempt (disabled), but a reason is always written beside the control | Documented exception |

**Rules**

1. Status icons use the status foreground colour (not the line colour), so icon and text share one contrast pair.
2. A status is never expressed by colour alone (BR-UX-01): the chip contains icon and words.
3. Red is reserved for "Problem reported" (dispute) and for errors. Violet is reserved for the Simulation banner. Amber is reserved for held. No decorative use of any of them.
4. Teal-700 is the only action colour. A screen has one primary (filled teal) button.
5. Colour-blind check: held amber versus released green are distinguished by the padlock versus check icons and their labels; the palette is also checked in grayscale and with deuteranopia and protanopia simulation at design review.
6. Re-run the contrast table whenever a hex value changes; the table is the test fixture for the design-token package.

### 2.3 60/30/10 allocation

| Share | What | Tokens |
|---|---|---|
| 60% | Canvas and large surfaces | sand-50, sand-100, sand-0 |
| 30% | Text, icons, borders, tab bar and app bar structure | ink-900, ink-600, sand-300, sand-500 |
| 10% | Primary actions, links, active states | teal-700, teal-800, teal-50 |
| Outside the ratio | Meaning: money states, errors, simulation | amber, green, neutral, red, violet |

### 2.4 Other colour tokens

| Token | Value | Note |
|---|---|---|
| overlay-scrim | ink-900 at 40% | Behind sheets and dialogs |
| skeleton | sand-200 on sand-50 | Pulse only if motion is allowed |
| selection-bg | teal-50 | Selected list row, with a visible check as well |

---

## 3. Typography

### 3.1 Font recommendations

| Script | Recommended | Fallback | Why |
|---|---|---|---|
| Arabic (darija, right-to-left) | **IBM Plex Sans Arabic** | Noto Sans Arabic, then the system Arabic font | Clear UI forms, good numerals, designed to pair with the Latin face; Noto covers the long tail of devices |
| Latin (French, English, digits) | **IBM Plex Sans** | Roboto (Android system), SF (iOS) | Same family proportions as the Arabic face; tabular figures available for amounts |
| Ops console tables | Same families | | One system |

Notes:

1. Ship two weights per script only: Regular (400) and SemiBold (600). Subset to needed glyphs to protect low-end storage and download size.
2. Licences of both families must be verified before bundling `[CONFIRM]`; both are expected to be open-licence (SIL Open Font License).
3. Digits are Western 0-9 in every language (see [i18n](06-i18n-rtl-accessibility-and-voice-ux.md)); amounts use tabular figures so columns align.
4. Fonts are tested on three real low-end Android devices for glyph shaping (joined letters, vowel marks) and clipping before M2 `[PROPOSED]`.

### 3.2 Type scale

Sizes in sp (scale with the user's font setting), line heights in dp. Arabic text uses the "Arabic line height" because Arabic glyphs have taller ascenders and need air; sizes are the same across languages.

| Style token | Size | Latin line height | Arabic line height | Weight | Use |
|---|---|---|---|---|---|
| money-display | 32 | 40 | 44 | 600, tabular | Balance, order total on detail |
| title-l | 24 | 32 | 36 | 600 | Screen title with emphasis |
| title | 20 | 28 | 32 | 600 | App bar title, sheet title |
| heading | 18 | 24 | 28 | 600 | Section heading |
| body-l | 18 | 28 | 32 | 400 | Money line, key sentences |
| body | 16 | 24 | 28 | 400 | Default text, inputs |
| label | 14 | 20 | 24 | 600 | Labels, chips, buttons, tab labels |
| caption | 12 | 16 | 20 | 400 | Timestamps and secondary metadata only; never for instructions, errors or amounts |

**Rules**

1. Minimum body text is 16 sp in the mobile app; 14 sp is the minimum for labels and for ops tables.
2. Maximum line length 60 characters on web; paragraphs are short.
3. No all-caps and no italic for Arabic; no letter-spacing on Arabic.
4. Do not mix more than three styles on one card.
5. Layouts are checked at 100%, 150% and 200% font scale (see accessibility).

---

## 4. Space, size, shape, elevation

### 4.1 Spacing scale

| Token | dp | Typical use |
|---|---|---|
| space-1 | 4 | Icon to label gap, tight inline |
| space-2 | 8 | Gap between related controls; minimum gap between touch targets |
| space-3 | 12 | Inside chips, compact lists |
| space-4 | 16 | Screen margin, card padding, default gap |
| space-5 | 24 | Section gap |
| space-6 | 32 | Large section gap |
| space-7 | 40 | Hero spacing |
| space-8 | 48 | Minimum target height |
| space-9 | 64 | Bottom padding above the tab bar for primary action |

### 4.2 Sizes

| Token | Value | Note |
|---|---|---|
| target-min | 48 × 48 dp | Every tappable element; the visible shape may be smaller if the hit area is 48 |
| button-height | 48 (default), 56 (primary on forms) | |
| input-height | 56 | One line |
| list-row-min | 56 | Two lines: 72 |
| tab-bar-height | 64 | Plus system inset |
| app-bar-height | 56 | |
| icon-size | 24 (default), 20 (inline), 32 (feature), 48 (empty state) | |
| screen-width-min | 360 dp / 360 px | Smaller widths scroll vertically only; no horizontal scroll at 360 |
| content-max-width | 480 dp on phones and tablets; 960 on web two-column | |

### 4.3 Radii

| Token | dp | Use |
|---|---|---|
| radius-sm | 4 | Small tags, focus ring offset |
| radius-md | 8 | Buttons, inputs |
| radius-lg | 12 | Cards, banners |
| radius-xl | 16 | Top corners of sheets |
| radius-full | 9999 | Chips, avatars, voice button |

### 4.4 Elevation

| Level | Treatment | Used by |
|---|---|---|
| e0 | Flat, border-subtle 1 dp | Cards, list rows, banners |
| e1 | Border-control 1 dp (or 2 dp for focus) | Inputs, selected cards |
| e2 | Border plus soft shadow: offset 4 dp down, blur 16 dp, ink-900 at 12% | Bottom sheet, menu, toast only |
| scrim | overlay-scrim | Behind modal layers |

No shadow is used on cards or buttons. Android elevation is not used for cards (cost on low-end GPUs).

### 4.5 Layout grid

| Context | Columns | Margin | Gutter |
|---|---|---|---|
| Phone 360 to 599 | 4 | 16 | 16 |
| Large phone and tablet 600 to 959 | 8 | 24 | 16 |
| Web checkout 768 and up | 12, content 960 max | 24 | 24 |
| Ops console 1024 and up | 12 | 24 | 24 |

---

## 5. Iconography

| Topic | Decision |
|---|---|
| Style | One outline set, 24 dp grid, 2 dp stroke, rounded caps, no fills except status checks. One open-licence family chosen in week 1 (for example Lucide or Material Symbols; licence to verify `[CONFIRM]`). Icons are vector components in `packages/ui`; only used icons are bundled. |
| Colour | Icons take the text colour of their context or the status foreground. |
| Labels | An icon that carries meaning has a visible label. Icon-only controls have an accessible name and a tooltip on web (and a long-press label on mobile). |
| Mirroring | Directional icons (back, next, send, list indent, progress) mirror in right-to-left. Icons that do not mirror: padlock, check, clock, camera, microphone, phone, play, media controls, currency symbols, logos, QR codes, graphs with time on the horizontal axis, and any icon showing a real-world object. See [i18n](06-i18n-rtl-accessibility-and-voice-ux.md). |

**Status icon set**

| Concept | Icon | Used by |
|---|---|---|
| Held | Padlock | Held chip |
| Released | Check in circle | Released chip |
| Refunded | Return arrow (curved, counter-clockwise) | Refunded chip |
| Problem reported | Flag | Disputed chip |
| Error | Triangle with exclamation | Error messages (never the flag) |
| Waiting for payment | Hourglass | Created, awaiting payment |
| Shipped | Truck | Shipped |
| Delivered, waiting for buyer | Package with check | Delivered pending |
| Expired | Calendar with cross | Expired |
| Cancelled | Circle with cross | Cancelled |
| Offline | Cloud with slash | Offline bar, waiting-to-send chip |
| Simulation | Flask | Simulation banner |
| Voice | Microphone | Voice button |
| Document | Page with corner | KYC and evidence |

---

## 6. Motion

Motion shows a state change or a spatial relationship. It is never decoration (brand: quiet and meaningful).

| Token | Value | Use |
|---|---|---|
| duration-instant | 0 ms | Reduced-motion value for everything |
| duration-fast | 100 ms | Chip colour change, press feedback, error appear |
| duration-base | 200 ms | Sheet and dialog enter, toast enter, screen transition |
| duration-slow | 300 ms | Largest allowed (sheet with long content) |
| easing-enter | Decelerate | Things arriving |
| easing-exit | Accelerate, 100 ms shorter than enter | Things leaving |
| easing-linear | Linear | Progress and skeleton only |
| Animatable properties | Opacity and transform only | Never width, height, margin, blur or shadow |

**Rules**

1. **Reduced motion:** when the system setting is on, durations become instant, slides become cross-fades of at most 100 ms, skeletons are static, the voice pulse becomes a static ring with the text "Listening", and nothing loops.
2. No animation conveys information that is not also in text or an icon.
3. No layout shift: animated elements reserve their space.
4. Loops are limited to the skeleton pulse (1.2 s) and the listening indicator, and stop after 30 seconds.
5. A held-to-released change plays one 200 ms cross-fade of the chip and nothing else (no confetti).

---

## 7. Component catalogue

Common rules for every component: minimum target 48 dp; accessible name, role and state; visible focus ring (2 dp ink-900 with 2 dp canvas gap) on web and with a keyboard; right-to-left by default with start/end layout; all text from translation keys (no concatenated sentences); reserved space for errors and counters (no layout shift); label text sentence case, verb-first for actions.

### 7.1 Actions and inputs

| Component | Variants | States | Rules |
|---|---|---|---|
| **Button** | Primary (filled teal), Secondary (teal outline), Tertiary (text), Danger (filled red-600), Icon button (square 48, tooltip) | Default, pressed (teal-800), focused, loading (inline indicator, label stays, width fixed), disabled (with reason beside it) | One primary per screen. Verb-first label ("Create link", "Add shipping details"); never "OK", "Submit", "Proceed". Primary sits in the lower third. Loading never changes button width. Danger button only inside a named confirmation. |
| **Text input** | Single line, multi-line, with leading icon, with helper | Empty, focused, filled, error, disabled, read-only | Always a visible label above the field. Placeholder is a format hint only. Validate on blur; error appears below the field in red with warning triangle and a recovery sentence; error clears the moment the value is valid. Error space is reserved. Keyboard type matches the field. |
| **Amount input** | EUR (2 decimals), TND (3 decimals), with live helper | As text input, plus over-limit (warning, not error, until blur) | Large type (money-display). Currency shown beside the field, fixed. Western digits always. Decimal separator follows the language (see i18n) but both comma and dot are accepted on input. Live helper shows the consequence: "You receive €76.80 after the 4% fee" (BR-FEE-01, BR-FEE-08). Shows the limit for the seller's level when near it (BR-KYC-04). No spinner buttons. Never stores floating-point values; the field returns whole minor units. |
| **Phone input** | Country prefix (+216 default) plus number | As text input | Prefix selector with accessible name; number field LTR even in right-to-left screens (see i18n); format hint shows a sample number. |
| **OTP input** | 6 cells (BR-SEC-01) | Empty, typing, error ("Code not accepted"), expired, locked | One logical field with six visible cells (screen readers read one field). Auto-advance, paste and SMS auto-fill. Cells are LTR in all languages. Shows the countdown to expiry (5 minutes) and a "Send a new code" link that appears when allowed. After the maximum attempts, explains the wait and offers support. Never blames ("Code not accepted. Check the digits or send a new code"). |
| **Select and picker** | Bottom sheet list, segmented control (2 to 3 options) | Closed, open, selected | Prefer segmented control for 2 to 3 choices (EUR/TND, carrier). Long lists open a searchable bottom sheet. Selected item has check and highlight. |
| **Switch, checkbox, radio** | Switch (immediate setting), checkbox (multi), radio (single) | Off, on, disabled, focused | Label beside the control and part of the hit area. Switch label states the result ("Withdraw automatically every day"). Consent checkboxes are never pre-ticked. |
| **Language switcher** | Compact (header, 3 chips: العربية, Français, English), full (settings list) | Default, selected | Each language is written in its own script. Changing language keeps the user on the same screen and draft. Direction flips with Arabic. Always reachable on first screens, buyer page header and settings. |
| **Search and filter chips** | Search field, filter chip row | Default, selected, count badge | Chips show a check when selected; horizontally scrollable with the row start aligned to the screen start. |

### 7.2 Money and status

| Component | Variants | States | Rules |
|---|---|---|---|
| **Money display** | Display (32), Row (16), Inline | Normal, hidden (masked), loading (skeleton of same size), negative never shown (no negative balances, BR-WAL-04) | Amount, currency, and optional secondary line. Western digits, fixed decimals per currency (2 for EUR, 3 for TND), tabular figures. Amount and currency form one unit that does not reorder in right-to-left. Large amounts get thin grouping. "Hide balance" mask shows "••••" with the currency, toggled by an eye control with an accessible name. A converted amount is labelled "about" and indicative until release (BR-FX-03). |
| **Status chip** | Held, Released, Refunded, Problem reported, Neutral (waiting, expired, cancelled); size M (24 high) and L (32 high) | Static; changes with a 100 ms cross-fade | Pill with icon, label and, in L size, one helper sentence below. Colours from section 2; mapping from order state in [Design principles](01-design-principles-and-ux.md) section 5. Never colour-only. Chip text is never truncated; it wraps. Accessible name is the full label plus the helper sentence. |
| **Balance card** | Wallet (Available plus Held plus Pending out), per currency, compact on Home | Loading (skeleton), loaded, hidden, stale (shows "Updated 10:42"), reconciliation freeze (info banner inside, BR-WAL-10) | Main figure is **Available** only (BR-WAL-02). Held and pending out are secondary rows with their chips. EUR and TND are shown as two sections or a segmented control, never summed. Actions: Withdraw (primary), Top up (secondary, shown if level allows, BR-WAL-07). Border, no shadow. |
| **Transaction row** | Order payment, release, refund, fee, withdrawal, top-up, card spend, conversion | Default, pending, failed, offline-waiting | Leading icon in a neutral circle, title, date, optional status chip, amount at the end. Direction conveyed by a sign and words ("In", "Out") as well as colour (never colour alone; received amounts are not green unless Released). Row opens the receipt. Minimum height 56 (72 with two lines). |
| **Order card** | Seller list card, Home preview card, buyer receipt card | Default, needs action (action line with verb), updated (dot plus text "Updated"), loading (skeleton), offline | Shows buyer first name, product, total, status chip and the money line, plus the next action as a button when the seller must act ("Add shipping details", with the deadline). Whole card is one 48 dp-plus target. Border e0, no shadow. |
| **Order timeline** | Seller timeline, buyer timeline, ops event log | Completed step, current step, upcoming step, problem step | Vertical list. Each step: icon, label, timestamp, optional proof (photo, tracking number). Upcoming steps show the deadline (BR-ORD-03, BR-ORD-04). Current step has a text "Now". Steps are in logical order; in right-to-left, the line and labels mirror. Reads as an ordered list for screen readers. Source of truth is the immutable order event log (M-24). |
| **Score gauge** | Half-ring gauge with number, Level label, "Partial" tag | Loaded, Not enough data (no ring; shows what is missing, BR-SCR-01), Partial (BR-SCR-03), Hidden | Always shows the number, the level word (Start, Improving, Strong, Excellent) and the fixed text "Readiness indicator, not a financing decision." (BR-SCR-06) for FRS. Ring colour is teal on sand-200 track (6.37:1); level is also written, not colour. "Not enough data" never shows 0. Tap opens the explanation and improvement plan (BR-SCR-05). No animation on first display beyond a 200 ms fade. |

### 7.3 Containers and feedback

| Component | Variants | States | Rules |
|---|---|---|---|
| **Banner** | Info (teal-50), Warning (amber), Error (red), Offline (neutral), **Simulation** (violet), Success (green) | Persistent or dismissible (not Simulation) | Icon, one sentence, optional action. Simulation banner: top of every sandbox screen, below the status bar, 32 dp high minimum, not dismissible, not covered by sheets (sheets start below it), text "Simulation" plus a short explanation (BR-DEM-01). Error banners carry recovery. Banners never shift content after first paint: space reserved or inserted above on load only. |
| **Bottom sheet** | Standard, full-height, picker | Opening, open, dragging, closing | Preferred container for choices and short forms (single-field edits happen inline or in a sheet). Has a visible close button (not drag only), a title, a primary action at the bottom. Focus trapped while open and restored on close. Starts below the Simulation banner. Back button closes it. |
| **Dialog (named destructive confirmation)** | Destructive, informational | Default | Only for destructive or irreversible actions. Names the object ("Cancel order #1042 for Claire?"), explains the consequence, offers a verb button ("Cancel order") and a safe button ("Keep order"). Initial focus on the safe button. |
| **Confirmation sheet** | Money action, AI draft, consent | Review, editing a field, processing, success, failed | The confirmation gate (BR-AI-03): shows every field that will be saved or sent, each editable, with amount and currency in money display; an explicit verb button; Cancel. For voice and assistant drafts shows "Heard" and the understood values; low-confidence fields are highlighted with a warning icon and text (BR-AI-01). OTP or biometric step is inside the sheet when a rule demands it. Never auto-confirms; never reachable only by chat. |
| **Toast** | Confirmation, undo | Enter, exit | 3 to 5 seconds, bottom above tab bar, announced by screen readers, never the only place for an error or for money information. One at a time. Can include one action ("Undo"). |
| **Empty state** | First use, filtered zero, offline, error | Static | One line of what it is, one line of what to do, one verb button; a single 48 dp line icon, no cartoon art. Example: "No orders yet. Share your link to get your first order." Button "Share a link". Filtered zero offers "Clear filters". |
| **Skeleton** | List row, card, detail, balance | Pulse (or static in reduced motion) | Same dimensions as the final content; replaced without shift. Shown only beyond 1 second; shorter loads use an inline indicator; beyond 8 seconds replaced by a message with retry. |
| **Progress and stepper** | Linear progress (determinate), stepper (KYC, onboarding) | Current, done, upcoming | Shows "Step 2 of 4" in words. Determinate bars for uploads with a percentage and a cancel; indeterminate only under 1 second. |
| **Link preview card** | Seller preview, buyer page header, share preview | Loading, ready, expired, unavailable | Product photo, name, price, shipping, total, seller trust line, expiry. The same card is used for the WhatsApp preview image and for the buyer page (M-06, M-07). Fixed aspect ratio for the image to avoid shift. |
| **Seller trust card** | Compact, full | Level shown, new seller | Name, business, verification level, completed orders (BR-REP-01), city. Plain wording, no scores. |
| **Deadline label** | Inline, in cards | Normal, due soon (amber text and icon plus words), overdue (red plus words) | Shows date and remaining time (BR-UX-04). Words always present ("2 days left"). |

### 7.4 Capture and voice

| Component | Variants | States | Rules |
|---|---|---|---|
| **Document-capture frame** | ID front, ID back, selfie, receipt, parcel photo, RIB paper | Guide, searching, ready (edges detected), captured (review), accepted, rejected with reason, permission denied, low light | Full-screen camera with a rectangular or oval guide, a text instruction at the top ("Place the front of your ID inside the frame") and a large 64 dp capture button. Live hints in words (too dark, too blurry, glare, move closer) with an icon. After capture, a review with "Use this photo" and "Retake photo". Permission denied shows how to enable and an alternative (upload from gallery). Photos compressed on device. Torch toggle. Manual capture always available (auto-capture is an enhancement). Accessible instructions are read aloud for screen readers. |
| **Photo evidence uploader** | Parcel photo, receipt photo, dispute evidence | Empty slot, uploading (progress), uploaded (thumbnail), failed (retry), offline (queued) | Fixed-size slots (no shift). Counts required items against BR-ORD-11 (carrier, tracking, parcel photo, receipt photo). Thumbnails open full image. Failed upload keeps the photo and offers "Try again". |
| **Voice button** | Hold-less tap-to-start; large (72 dp) on assistant and create-link, compact in toolbars | Idle, requesting permission, listening (level indicator and the words "Listening"), processing (inline indicator and "Understanding"), result, no-speech, too-noisy, permission denied, offline (typed fallback) | Tap to start, tap to stop, auto-stops after about 2 seconds of silence and after 30 seconds maximum `[PROPOSED]`. Always paired with a "Type instead" link. States use words and icon as well as the pulse. Reduced motion shows a static ring. Result always goes to a confirmation sheet; voice never saves directly (BR-AI-03). Accessible name "Speak". See [i18n and voice UX](06-i18n-rtl-accessibility-and-voice-ux.md). |
| **Chat bubble and assistant message** | User, assistant, system notice, draft card | Sending, sent, failed (retry), typing | Assistant messages have the label "Assistant" so that nobody mistakes it for a person. Draft cards embed the confirmation sheet summary. No agent message asks for a password, OTP or card number (BR-AI-02). |

### 7.5 Navigation and structure

| Component | Variants | States | Rules |
|---|---|---|---|
| **Bottom tab bar** | Up to 5 slots with a centre primary action "New link" | Default, selected (icon filled and label in teal), badge | Maximum five items; each has icon and label (never icon only). Badge shows a number or a dot with an accessible count. Hidden while a keyboard or capture is open. Detailed in [Navigation](03-information-architecture-and-navigation.md). |
| **App bar** | Top-level (title, notifications bell, avatar), detail (back, title, one action) | Default, scrolled (border appears, no shadow) | Back arrow mirrors in right-to-left. One overflow at most. Notification bell shows a count with accessible text. |
| **List row** | One line, two line, with chip, with switch | Default, pressed, selected, disabled | 56 or 72 high; chevron at the end (mirrors); whole row is the target. |
| **QR code card** | Link QR, Passport verification QR | Ready, expired | QR with a text link underneath and "Share" and "Save image" actions; high-contrast, never recoloured. |
| **Data table (web)** | Ops queues, audit log | Loading (skeleton rows), empty, error, sorted, selected | Sticky header; sortable columns announced; row actions via keyboard; density 40 dp rows min on desktop; status chip column uses the same chips. |
| **Filter and tabs (web)** | Tabs, saved views | Default, selected | Keyboard arrow navigation; count badges. |
| **Avatar and initials** | Seller, buyer, ops user | Photo, initials | Initials in a neutral circle; never a colour that implies state. |

---

## 8. Dark mode decision

| Question | Decision |
|---|---|
| Ship a dark theme in v1? | **No. Light only** `[PROPOSED]`. |
| Reasons | The primary users work in bright light on low-end phones where a light theme with high contrast reads best; the four money-state colour pairs and the Simulation violet need a second full contrast validation; dark mode doubles screenshot, test and translation-check effort for a four-person team; the brand is warm sand, not neutral grey. |
| What we do now | Tokens are semantic, so a dark theme is a token-set swap later. No component hard-codes a hex value. Images and the QR code are never inverted. |
| Follow system? | The app ignores the system dark setting and says so in Settings ("Wassla uses a light theme to stay readable outdoors"). Forced system dark inversion is disabled on Android where the platform supports it. |
| Revisit | After the pilot, if users ask, and as a Could item. Required before shipping: a validated dark palette with all rows of section 2.2 re-checked, and a dark simulation banner. |

---

## 9. Brand-asset guidance

| Asset | Guidance |
|---|---|
| **Logo** | Per [Vision and brand](../00-product/01-vision-and-brand.md) section 10: a mark of two ends joined by a link or a curve, built from the shapes of the Arabic word وصلة and the Latin "W". Must work in one colour. Final artwork is a deliverable of the designer; names below are placeholders. |
| **Lockups** | Arabic wordmark (وصلة) and Latin wordmark (Wassla) each with the mark. The interface shows the wordmark in the language of the UI: Arabic in `ar-TN`, Latin in French and English. The mark alone is used where space is below 96 dp wide. |
| **Clear space** | Free space on every side equal to the height of the mark's link element (one "unit"). No text, image or edge inside it. |
| **Minimum size** | Mark 24 dp; lockup 96 dp wide; below that use the mark only. Favicon is the mark at 32 px. |
| **Colour use** | Teal-700 on sand-50 (default), sand-50 on teal-700 (reversed), ink-900 or white on one-colour backgrounds (monochrome). Contrast against the background at least 3:1. Do not add outlines, shadows, gradients or violet, red, amber or green. |
| **Right-to-left** | The mark is a brand symbol and is not mirrored unless it is asymmetric by design and approved for mirroring; the designer decides once and documents it. Wordmarks are never mirrored; the Arabic version is drawn as Arabic. |
| **Android app icon** | Adaptive icon: 108 dp canvas with a solid teal-700 background layer and a sand-50 mark layer kept inside the 66 dp central safe zone; a one-colour monochrome layer for themed icons; no text, no shadows. Legacy square and round fallbacks generated from the same layers. |
| **iOS app icon** | 1024 px square, no transparency, no rounded corners applied (the system rounds), same teal and mark. |
| **Splash** | Sand-50 background and the mark centred; no animation beyond a 200 ms fade; switches to the first screen as soon as content is ready. A Simulation build shows the Simulation banner on the first screen, not on the splash. |
| **Store and sharing images** | The link preview image uses the link preview card layout, product photo first; the Wassla mark small, bottom-end corner. Real products only, no stock fintech illustrations (brand imagery rule). |
| **Environment marker** | Sandbox builds use a distinct app name suffix "Simulation" and a violet corner marker on the icon so a demo build is never mistaken for a production build (BR-DEM-01) `[PROPOSED]`. |
| **Trademark** | Final use awaits the trademark and native-spelling review `[CONFIRM]` (see brand). |

---

## 10. Governance

1. Tokens and components are changed only through pull requests reviewed by P3 and P4 (reviewer pair).
2. Every new component documents variants, states and rules in this file before it ships.
3. The contrast table in section 2.2 is mirrored by an automated check in `packages/design-tokens`.
4. A component is "done" when: all states exist, it passes keyboard and screen-reader checks, it renders correctly in `ar-TN` (right-to-left), `fr` and `en`, at 360 dp and at 200% text size, and respects reduced motion.
5. No one-off colours, sizes or shadows in screens.

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-UX-07 | Minimum touch target and gap | 48 dp target, 8 dp between targets | Accessibility; mid- and low-end users |
| BR-UX-08 | Text contrast in the product | 4.5:1 for text, 3:1 for large text and control boundaries | WCAG 2.2 AA |
| BR-UX-09 | Minimum text sizes | 16 sp body in the app; 14 sp labels; 12 sp captions never for instructions or amounts | Low literacy; sunlight reading |
| BR-UX-10 | The Simulation banner is not dismissible and is not covered by overlays | Always visible on sandbox screens | Strengthens BR-DEM-01 |
| BR-UX-11 | Light theme only in v1 | No dark theme | Section 8 |

---

## Open questions

1. Which icon family and which exact fonts are approved after the licence check? Decision needed in week 1.
2. Is a violet Simulation colour acceptable to the team, or does the brand prefer another reserved colour? It must differ from amber, green, red and teal.
3. Does the final logo mirror in right-to-left? The designer must decide once.
4. Are Plex Sans Arabic shapes judged readable by native Tunisian users in the first usability round? A fallback to Noto Sans Arabic is prepared.
5. Will the partner supply any brand requirement for the card's visual (colour, logo placement) that constrains the Card screen?
