# Internationalisation, Right-to-Left, Accessibility and Voice UX

**Purpose:** how Wassla works in darija, French and English, in both text directions, for people with different abilities, by voice, and on weak connections.
**Owner:** P3 (Experience)
**Related:** [Design principles and UX](01-design-principles-and-ux.md) · [Design system](02-design-system.md) · [Navigation](03-information-architecture-and-navigation.md) · [Screen catalog](04-screen-catalog.md) · [User flows](05-user-flows.md) · [Content and microcopy](07-content-and-microcopy.md) · [AI conversation style and voice persona](09-ai-conversation-style.md) · [Buyer checkout and ops console design](08-buyer-checkout-and-ops-console-design.md) · [Business rules catalog](../01-business-logic/00-business-rules-catalog.md) · [ADR-023](../04-decisions/ADR-023-voice-first-virtual-assistant-persona.md)

Tags: `[v1]`, `[CONFIRM]`, `[PROPOSED]`. Darija is a first-class language, not a translation of a French or English original (brand principle 3, `ADR-014`).

---

## 1. Language strategy

### 1.1 Languages

| Language | Locale | Script and direction | Role |
|---|---|---|---|
| Tunisian Arabic (darija) | `ar-TN` | Arabic script, right-to-left | Primary language of sellers; all three ship from day one |
| French | `fr` | Latin, left-to-right | Sellers with some French; many buyers in France; ops console |
| English | `en` | Latin, left-to-right | Buyers in Italy and Germany; international readers; documentation language |

The three languages are equal: every screen, notification, email, receipt and PDF is available in all three before release. A screen is not "done" until all three are reviewed (Definition of Done in the team file).

### 1.2 Choosing the language

| Surface | First choice | Fallback | Override |
|---|---|---|---|
| Seller app | Device language if it is Arabic, French or English | Darija | Language switcher in SC-01, SC-44 and the Home app bar chip; the choice persists in the account |
| Buyer checkout | Browser language order (Accept-Language), with the link's language preference as a tie-breaker | English | Switcher in the page header on every screen; the choice is remembered for the order and used in all emails |
| Notifications (push, SMS, WhatsApp, email) | The recipient's saved language | Darija for sellers, English for buyers | Follows the switcher |
| Ops console | The user's saved language | English | User menu |
| PDFs (receipts, invoices, Passport) | The language at the time of generation, with a choice before download | Same as app | Choice shown on the generate screen |

**Rules**

1. Language switching never loses the screen, the draft or the scroll position; the direction flips immediately.
2. The language switcher is always reachable within one tap on the first screens and on the buyer page.
3. The name of each language is written in its own script (العربية, Français, English), so a user who cannot read the current language can still find theirs.
4. Seller content (product name, description, policy) is shown as the seller wrote it, in the language they wrote it; a small label shows the language when it differs from the UI. Wassla does not machine-translate seller content in v1 `[PROPOSED]`.
5. Mixed content (a French product name inside an Arabic screen) is normal and must display correctly (section 3.3).

### 1.3 Translation practice

| Topic | Rule |
|---|---|
| Keys | Every user-visible string is a translation key; no string is built by joining fragments (word order differs by language). |
| Placeholders | Variables (names, amounts, dates) are inside the sentence template, not around it. |
| Plurals | Arabic has six plural categories (zero, one, two, few, many, other) while French and English have two or three; every counted string provides all forms its language needs. |
| Grammatical gender | Avoid sentences that depend on the user's gender; use neutral forms. Where Arabic requires a form, choose the masculine-neutral plural or restructure the sentence. |
| Length | Budget for French being up to about 30% longer than English and Arabic often shorter; layouts wrap instead of truncating, buttons grow in height, never shrink the font. |
| Review | Darija strings are written or reviewed by a native Tunisian speaker (all darija strings in this folder are marked `[CONFIRM]` until then). French and English are reviewed by a native speaker for tone. |
| Context | Each key has a note: where it appears, what the variables are, and the screen ID. |
| Source of truth | Strings live in the translation files of the app and checkout; microcopy decisions are recorded in [Content and microcopy](07-content-and-microcopy.md). |
| Pseudo-locale test | A test locale with long and right-to-left strings runs in CI screenshots to catch clipping and mirroring bugs. |

---

## 2. Right-to-left layout rules

The layout is designed right-to-left first and checked in left-to-right. Components use start and end, never left and right (see [Design system](02-design-system.md)).

### 2.1 What mirrors

| Element | Rule |
|---|---|
| Screen layout | Start edge on the right in Arabic: app bar title and back button, list leading icons, form labels, row chevrons |
| Tab bar | Slot order mirrors (Home at the start). The centre "New link" action stays in the middle (see [Navigation](03-information-architecture-and-navigation.md)) |
| Back, next and forward arrows, chevrons, "send", list indents | Mirror |
| Swipe gestures | Mirror (swipe toward the end dismisses or goes back) |
| Progress and steppers | Fill from the start edge; the first step is at the start |
| Sliders and gauges | The minimum is at the start edge; the score gauge fills from the start |
| Timelines | Vertical timelines mirror only their side (labels at the start); horizontal time axes in charts run in the reading direction, earliest at the start `[PROPOSED]`, checked in usability round 1 |
| Text alignment | Aligned to the start; never justified; never centre-aligned for paragraphs |
| Carousels and chip rows | Start at the start edge; scroll direction follows the language |
| Keyboard | The system keyboard layout is respected; inputs set the correct keyboard type |

### 2.2 What does not mirror

| Element | Why |
|---|---|
| Padlock, check, clock, camera, microphone, phone, flag, truck, package, calendar, document, QR code | Real-world objects or universal symbols |
| Play, pause and media controls | Convention follows the media, not the language |
| Currency symbols, logos, brand mark | Identity |
| Numbers, phone numbers, amounts, OTP cells, dates written in digits, URLs, email addresses, tracking numbers, RIB | Always read left-to-right (see 2.3) |
| Photos and the document-capture frame | The content is not directional |
| Graph shapes that encode a direction (a rising line) | Meaning is not language-dependent; only axis labels follow text direction |
| The swipe-to-confirm handle if ever used | Not used in v1; confirmation is by an explicit button |

### 2.3 Mixed-direction text

| Case | Rule |
|---|---|
| Numbers and amounts in Arabic text | Wrap each number-with-currency, phone number, date in digits, and code in a left-to-right isolate so surrounding punctuation does not reorder them; "80,00 €" stays "80,00 €" |
| Latin names and brand words inside Arabic | Isolated as left-to-right runs; punctuation that follows stays with the Arabic sentence |
| Arabic words inside French or English text | Isolated as right-to-left runs |
| Email, URL, tracking number, RIB, IDs | Fields are left-to-right and left-aligned to the start of the field in a right-to-left screen; the label stays at the start |
| Parentheses and quotation marks | Use the language's own marks; do not hard-code characters that flip incorrectly |
| Lists mixing languages | Each item takes the direction of its own first strong character |
| Text direction of user input | Auto-detect per field for free-text (product name, notes); fixed left-to-right for codes and numbers |
| Screen readers | Language of each text span is declared so darija, French and English are pronounced correctly |

**Review checklist for any new screen:** open it in all three languages; check mirroring, isolated numbers, truncation, icons and focus order; run at 200% text size.

---

## 3. Numerals, currency, dates and times

### 3.1 Numerals: decision

| Option | For | Against |
|---|---|---|
| **A. Western digits 0-9 in every language** | Everyday Tunisian practice for prices, bank documents and SMS codes `[CONFIRM]`; identical in all three languages so a seller can compare an Arabic screen with a French receipt; no conversion errors between app, SMS, bank statement and PDF; safest for money | A few Arabic-script readers prefer Eastern Arabic-Indic digits |
| B. Eastern Arabic-Indic digits in Arabic | Typographically "native" | Differs from banks and SMS; confusion risk (for example the digit for five and the digit for zero) when money is involved |
| C. User setting | Flexible | Doubles testing, risk of mismatched receipts and support confusion |

**Decision `[PROPOSED]`: Western digits 0-9 everywhere, for money, amounts, quantities, dates, phone numbers, OTP, order numbers and scores, in all three languages.** The numbering system is set explicitly in every locale configuration so that no device or platform default can switch to Eastern digits. Input accepts both digit sets and normalises to Western digits, including from voice and the system keyboard. Revisit only if usability testing shows a comprehension problem.

### 3.2 Currency

| Rule | Detail |
|---|---|
| Currencies | EUR (2 decimals, cents) and TND (3 decimals, millimes). Stored and transmitted as whole minor units (fixed technical choice); formatting only at display. |
| Always show the code or symbol | Never a bare number for money |
| Fixed decimals | EUR always 2, TND always 3, including ".00" and ".000" to avoid reading errors |
| No abbreviations | No "1k"; large numbers show all digits with grouping |
| Never sum currencies | EUR and TND are shown as separate figures |
| Converted amounts | Prefixed "about" until the final rate exists (BR-FX-03) |
| Sign | No negative balances exist (BR-WAL-04); outflows are shown with the word "Out" and a minus sign |
| Input | Accepts a comma or a dot as the decimal separator; displays the language's separator |

| Language | EUR | TND | Group separator |
|---|---|---|---|
| Darija (`ar-TN`) | 1 250,00 € | 1 250,000 د.ت | Thin space; decimal comma `[CONFIRM]` |
| French (`fr`) | 1 250,00 € | 1 250,000 DT | Narrow no-break space; decimal comma |
| English (`en`) | €1,250.00 | TND 1,250.000 | Comma; decimal point |

The amount and its currency are a single unit that does not reorder in right-to-left text. The symbol "DT" is the everyday Tunisian abbreviation; `[CONFIRM]` the preferred form per language with a native reviewer.

### 3.3 Dates and times

| Topic | Rule |
|---|---|
| Calendar | Gregorian in all languages |
| Time zone | Sellers: Africa/Tunis (catalog). Buyers: their own time zone, shown with its name on deadlines. Ops: Africa/Tunis with a toggle to UTC. Storage is UTC. |
| Clock | 24-hour "14:30" in all languages |
| Long date | French "12 décembre 2026"; English "12 Dec 2026"; darija "12 ديسمبر 2026" with the Tunisian Gregorian month names (جانفي، فيفري، مارس، أفريل، ماي، جوان، جويلية، أوت، سبتمبر، أكتوبر، نوفمبر، ديسمبر) `[CONFIRM]` |
| Numeric date | Day, month, year ("12/12/2026"); never month-first |
| Always the month name for deadlines | Avoids day/month confusion for people used to different orders |
| Relative time | "2 hours ago" for notifications and lists; a detail screen shows the absolute date and time as well |
| Deadlines | Date plus time left ("Ship by 10 Dec, 3 days left"), per BR-UX-04 proposed |
| Week | Books and score weeks use a fixed week start agreed with P4 (Monday proposed) `[CONFIRM]` so charts match BHS weekly income |
| Sandbox clock | When the accelerated clock is on (BR-DEM-02), time-based labels carry "Simulated time" so a 1-minute-equals-1-day jump is not mistaken for real time |

### 3.4 Other formats

| Item | Rule |
|---|---|
| Phone | International format with the country code, grouped, left-to-right: "+216 20 123 456" |
| Addresses | Seller: wilaya and city list. Buyer: country-specific order for France, Italy and Germany; postal code validation per country |
| Units | Product units (litre, kilo, piece) are translated; digits stay Western |
| Names | Shown as entered; no forced capitalisation; Latin and Arabic names both allowed |
| Percentages | Number then percent sign, for example "4%" (BR-FEE-01); in Arabic the sign sits after the number |
| Score numbers | Whole numbers 0 to 100 (BR-SCR-04) |

---

## 4. Accessibility

### 4.1 Standard and scope

Target: **WCAG 2.2 level AA** for the buyer checkout and the ops console, and the same criteria for the mobile app `[PROPOSED]`. Accessibility is part of the Definition of Done for every screen and component (see [Design system](02-design-system.md) governance).

### 4.2 Requirements

| Area | Requirement |
|---|---|
| Colour contrast | Text 4.5:1, large text and UI boundaries 3:1; the palette in the design system is checked in a table; see [Design system](02-design-system.md) section 2.2 |
| Colour independence | Every state uses icon plus words as well as colour (BR-UX-01) |
| Touch targets | 48 dp minimum with 8 dp spacing between targets (BR-UX-07 proposed) |
| Text scaling | Supports system font scaling up to 200% without loss of content or function; text wraps; amounts, status chips and button labels never truncate; the bottom tab bar switches to a taller layout rather than clipping |
| Reflow | Web pages reflow without horizontal scroll at 320 CSS px in practice and at the minimum design width of 360 px; zoom up to 400% is possible |
| Orientation | Portrait is primary; landscape is usable and not blocked |
| Screen readers | TalkBack on Android and VoiceOver on iOS; every control has a name, role and state; reading order equals visual order, mirrored in right-to-left; headings are marked |
| Language tagging | The language of every text span is declared |
| Status changes | A money-state change is announced ("Order 1042 is now Held. Protected until Claire confirms."); toasts and banners use polite live regions; errors use assertive announcements and move focus to the first error on submit |
| Amounts for speech | Amounts are announced as words: "eighty euros" and "seventy-six dinars eight hundred millimes", not digit by digit; the visual text stays numeric |
| OTP and codes | One logical field (not six unrelated cells); paste and auto-fill supported |
| Forms | Visible labels, instructions before the field, errors in text with an icon, associated with the field; autocomplete types set; no timing pressure (OTP expiry is announced and resend is available) |
| Images | Product photos have alt text from the product name; decorative images are hidden from readers; QR codes have a text link equivalent |
| Capture | Camera screens give spoken and written instructions; an alternative path (upload from gallery) exists; the capture button is large (64 dp) |
| Gestures | No function depends on a complex or path-based gesture; every swipe action has a button |
| Motion | Reduced-motion setting respected (see design system motion tokens); no flashing; nothing essential depends on motion |
| Audio and video | Academy lessons (C-09) provide captions and a transcript; no audio autoplay |
| Keyboard (web) | All functions usable with a keyboard; visible focus ring (2 dp); logical tab order; focus trapped in sheets and dialogs and returned on close; skip link to main content; shortcuts in the ops console are documented and can be turned off |
| Time limits | The 30-second FX quote (BR-FX-04) and OTP expiry give a visible timer in words and an easy re-quote or resend |
| Cognitive | One main task per screen; short sentences; consistent patterns; confirmation for destructive actions; no surprise changes of context |
| Biometrics | Always an alternative to biometrics (device PIN or OTP) |
| Haptics | Subtle haptics may confirm start and stop of voice; never the only feedback |

### 4.3 Testing plan

| Type | What | When |
|---|---|---|
| Automated | Contrast table in the token package; accessibility linting on web pages; screenshot tests in three languages and 200% text | Every pull request |
| Manual screen reader | TalkBack on a low-end Android phone, VoiceOver on iPhone; the main tasks H1 to H8 and C1 to C5 from [Design principles](01-design-principles-and-ux.md) | Each milestone (M1 to M5) |
| Keyboard | Checkout and ops console end to end without a mouse | Each milestone |
| Low vision | 200% text, high-contrast setting, bright-light check outdoors | Milestones M2 and M5 |
| Users | At least one participant using a screen reader and one with low vision in the usability rounds `[PROPOSED]` | Rounds 2 and 3 |

---

## 5. Voice UX

Voice is Should-level (S-06, S-09) but shapes the product for darija sellers. The acceptance target of 90 of 100 test sentences correct on type and amount and 85 of 100 on all fields is BR-AI-08.

### 5.1 Principles

1. **Voice proposes, the user confirms.** A spoken request never saves anything. The result goes to the confirmation sheet (SC-37, BR-AI-03).
2. **Typed fallback is always one tap away** and always works (`ADR-011`, BR-AI-12).
3. **The user sees what the system heard** in text, and can edit it.
4. **Say what is happening** with words, icon and motion, not motion alone.
5. **Speech language is independent of the UI language.** A seller using a French interface may still speak darija. The assistant understands Tunisian number words and Arabic-French mixing (BR-AI-07).
6. **Persona in voice.** The assistant is a voice-first virtual assistant: chill and lightly funny in safe moments, serious in money, security, disputes, KYC, errors and refusals; short turns, barge-in, and pauses after numbers and next steps (ADR-023).

### 5.2 The microphone button

| Property | Decision |
|---|---|
| Interaction | Tap to start, tap to stop (not press-and-hold: holding is hard on cracked or small screens and for users with limited dexterity) `[PROPOSED]` |
| Auto-stop | After about 2 seconds of silence, and after 30 seconds at most `[PROPOSED]` |
| Size and place | 72 dp on the assistant, voice capture and create-link screens; 48 dp compact in toolbars; lower third of the screen |
| Accessible name | "Speak" with state ("Listening") |
| Permission | A short explanation before the system prompt: "To understand you, Wassla needs the microphone. Audio is used only to fill your form." The audio retention statement is added when decided `[CONFIRM]` |
| Feedback | Optional light haptic at start and stop; no sound by default |

### 5.3 States

| State | What the user sees | What the user can do |
|---|---|---|
| Idle | Microphone with the hint "Tap and say what you want" and an example sentence | Tap to speak; "Type instead" |
| Permission needed | Short explanation and "Allow microphone" | Allow; "Type instead" |
| Permission denied | How to enable it in settings; typed form shown | Open settings; type |
| Listening | The words "Listening", level indicator, a stop button (static ring if reduced motion) | Tap to stop; "Cancel" |
| Processing | "Understanding", inline indicator; after 3 seconds "Still working"; after 8 seconds "This is taking longer. Type instead or keep waiting" | Cancel; type |
| Result | The "Heard" text and the understood fields on the confirmation sheet | Edit; confirm; "Speak again" |
| No speech heard | "We did not hear anything" with the tip "Move closer and speak after tapping" | Try again; type |
| Too noisy | "It is noisy here" with the tip "Move to a quieter place, or type" | Try again; type |
| Unclear | A single clear question with answer buttons (BR-AI-01) | Tap an answer; edit |
| Offline | "No internet. You can type, or record and we will understand it later" for Books entries; for links "Needs internet" | Record for later; type |
| Service unavailable | "Voice is not available now. Type instead" (BR-AI-12) | Type |

### 5.4 Confirm-before-save card (SC-37)

| Element | Rule |
|---|---|
| "Heard" | The transcript text, editable |
| Understood fields | Each field shown in the form's own component (amount input, date, category list); amounts and currency in money display |
| Digits check | Spoken number words appear as digits (for example "miya w khamsin" shown as 150) so the seller can check |
| Low confidence | The field has a warning icon and the words "Please check"; confidence under 0.80 or an amount above 1,000 TND leads to a question before the card (BR-AI-01) |
| Categories | From the fixed list only (BR-AI-06) |
| Action | A verb button naming the result ("Save sale"); "Cancel" |
| Never | No auto-save, no silent save after a timer, no confirmation by speaking "yes" alone |

### 5.5 Noisy environments

| Measure | Detail |
|---|---|
| Detect | The capture screen measures the level; if the speech is very low or the noise is high it shows the "too noisy" hint instead of a wrong result |
| Guide | Plain tips with an icon: closer to the phone, away from machines, wait for "Listening" |
| Show the transcript | Errors are visible and editable before anything is saved |
| Shorten | Prefer short sentences; the example text on screen is short |
| Alternative | Typed entry is always visible (workshop, market, road) |
| Headset | If a headset microphone is connected it is used without extra steps |

### 5.6 Example sentences for design and tests `[CONFIRM]` native review

| Intent | Example in darija (Arabic script) | Fields expected |
|---|---|---|
| Record a sale | سجّل بيعة بمية و خمسين دينار لعلي | Type sale, amount 150 TND, customer Ali |
| Create a link | اعمل رابط لزيت زيتون خمس لترات بسبعين أورو و التوصيل بعشرة | Product olive oil, quantity 5 litres, price 70 EUR, shipping 10 EUR |
| Record an expense | مصروف ألفين دينار على علب | Type expense, amount 2,000 TND, note boxes |
| Ask a status | شنوّة صار في طلبية كلير؟ | Intent: order status, buyer Claire |

These are examples for the design review and for the evaluation set owned by P4; they are not product copy.

### 5.7 Privacy and honesty

1. The microphone is active only after a tap; a visible indicator shows when it is on.
2. The screen states plainly what is done with the audio once the retention rule is decided `[CONFIRM]`.
3. The assistant never asks for a password, OTP or card number; if the user says one, it is removed and a warning is shown (BR-AI-02).
4. Voice is not the only way to do anything: every voice task has a typed route (accessibility and BR-AI-12).

---

## 6. Low-connectivity UX

Primary users are on weak or intermittent connections. The design assumes the network is slow, not absent.

| Topic | Design rule |
|---|---|
| Cache first | Lists and detail screens open from the cache instantly and refresh in the background; a label shows "Updated 10:42" when the data is older than a minute |
| Never fake money | Money states, balances and statuses are never optimistically changed before the server confirms; non-money actions (marking a notification read) may update at once |
| Skeletons | Per the loader rule: nothing under 100 ms, inline up to 1 s, skeleton after (see [Design principles](01-design-principles-and-ux.md) section 6); after 8 seconds a message with "Try again" |
| Retry | Automatic retry with increasing waits for reads; writes are retried only with the same idempotency key (BR-SEC-08) and the user is told it is safe |
| Uploads | Photos compressed on the device; resumable; progress in percent with "Cancel"; the form can continue while a photo uploads in the background |
| Small payloads | Lists are paged; thumbnails sized to display; the first screen needs only essential data |
| Slow-connection notice | After repeated slow responses a calm notice "Slow connection. We keep your work." appears once, not repeatedly |
| Offline | Neutral offline bar; queue rules in [User flows](05-user-flows.md) F13; actions needing the network are labelled "Needs internet" (not hidden) |
| Critical alerts | Money-state and deadline alerts go by push and also by SMS or WhatsApp where the notification catalogue says (M-20), because push needs data |
| Media | No autoplay video or audio; the Academy lessons show their size before download |
| PDFs | The Passport and receipts show the file size and open from the cache after the first download |
| Battery and data | A "Data saver" setting `[PROPOSED]` disables photo previews in lists and background refresh on mobile data |
| Buyer page | Server-rendered, the first screen under a small payload budget `[PROPOSED]`, no heavy scripts or fonts before the offer is visible; works on mid-range phones with mobile data |
| Time-outs | A request that exceeds its limit shows a recovery message; for a payment it shows the money-state-first message (BR-UX-03 proposed) |

---

## 7. Test matrix

| Dimension | Values |
|---|---|
| Languages | `ar-TN`, `fr`, `en` (with a long-string pseudo-locale) |
| Direction | Right-to-left and left-to-right |
| Text size | 100%, 150%, 200% |
| Devices | Low-end Android (360 dp, 2 GB), mid-range Android, one iPhone; desktop browsers for checkout and ops |
| Network | Normal, weak (about 400 kbit/s), offline |
| Assistive | TalkBack, VoiceOver, keyboard only, reduced motion on |
| Environment | Sandbox with the Simulation banner; accelerated clock on and off |

---

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-I18N-01 | All numbers in all languages use Western digits 0-9, and the numbering system is set explicitly | Western digits | Section 3.1 |
| BR-I18N-02 | Money display format: EUR 2 decimals, TND 3 decimals, always with code or symbol, never abbreviated, never summed across currencies | As the table in section 3.2 | Avoids reading errors |
| BR-I18N-03 | Language selection order: saved choice, then device or browser language, then fallback (darija for sellers, English for buyers) | As section 1.2 | Predictable language |
| BR-I18N-04 | Dates use the Gregorian calendar, day-month-year order, month name on deadlines, 24-hour clock | Section 3.3 | No day/month confusion |
| BR-A11Y-01 | Text scales to 200% without truncating amounts, status chips or button labels | 200% | Low vision, sunlight |
| BR-A11Y-02 | Every voice task has a typed route and every biometric step has a PIN or OTP alternative | Always | Accessibility and BR-AI-12 |
| BR-VOX-02 | Voice capture is tap-to-start and tap-to-stop with auto-stop on silence and a maximum length | About 2 seconds of silence; 30 seconds maximum | Limited dexterity, cracked screens |
| BR-VOX-03 | A voice result is never saved without the confirmation card | Always | Reinforces BR-AI-03 |
| BR-I18N-05 | Seller-written content is shown in its original language and not machine-translated in v1 | No translation | Avoids altering product claims |

---

## Open questions

1. Native review of Western digits for darija (and of the decimal comma and "د.ت" form): does the team agree with section 3?
2. Should Wassla offer machine translation of product names and descriptions for buyers (a trust and conversion benefit, but a risk of altering claims)?
3. Week start day for Books and BHS weekly income (Monday proposed); P4 must confirm so charts and scores match.
4. Audio retention for voice (BR: none yet) and whether the transcript may be kept `[CONFIRM]` with P4 and legal advice.
5. Is tap-to-start voice capture confirmed after usability round 1, or does the team prefer press-and-hold for speed?
6. Which accessibility conformance statement, if any, must be published for the buyer page (EU accessibility rules may apply) `[CONFIRM]`.
