# Demo Script (3 minutes)

Purpose: the minute-by-minute run sheet for the live demo with Hamdi and Claire, including what is real and what is simulated, the accelerated clock, the dispute branch, the wallet withdrawal, the simulated card, a darija voice moment, a pre-flight checklist, a failure playbook with a recorded-video fallback, team roles and a Q&A preparation table.

Owner: P3 (script) with P1 (demo data and sandbox controls)
Related: [Acceptance tests](02-acceptance-tests.md) · [Pitch outline](03-pitch-outline.md) · [Vision and brand](../00-product/01-vision-and-brand.md) · [Rules catalog](../01-business-logic/00-business-rules-catalog.md) · [Dependency map](../06-workstreams/00-dependency-map.md) · [User flows](../03-design/05-user-flows.md) · [Content and microcopy](../03-design/07-content-and-microcopy.md) · [Risk register](../05-risk-compliance/02-risk-register.md)

## 1. Story, personas and set-up

**Story:** Hamdi, an olive-oil producer in Kef, sells 5 liters of oil for €80 (€70 oil plus €10 shipping) to Claire in Lyon. Claire does not know Hamdi, so Wassla holds her money until she confirms delivery. This is the story from the vision file.

| Item | Setting |
|---|---|
| Seller phone (Hamdi) | Real Android mid-range phone, language `ar-TN`, account at L2, seeded wallet and card, simulation banner visible |
| Buyer phone (Claire) | Second real phone with a browser set to French; opens the checkout page by scanning the QR code. No app, no account. |
| Ops laptop (Inès) | Ops console, logged in, in French, banner visible |
| Control laptop | Sandbox control panel (advance clock, force partner outcome, reset), audit log, reconciliation view. Not shown to the audience. |
| Environment | `sandbox`, clock in accelerated mode (`BR-DEM-02`: 1 minute equals 1 day), synthetic data only (`BR-DEM-03`) |
| Money in the demo | Order €80.00: fee €3.20 (4%, `BR-FEE-01`), seller receives €76.80 (`BR-FEE-08`) |
| Staged data | Order B (paid and shipped; delivery is signalled shortly before the demo so it auto-releases live), order C (not shipped, for the 10-day refund explanation), order D (dispute "did not arrive" with seller reply and AI recommendation). Prepared by P1-060 and P2-053. |

Rule for the whole demo: no number is typed by hand. Every amount, date and name comes from the seed or from the live flow.

## 2. Run sheet, minute by minute

Total 180 seconds. "Operator" is the person touching the device. "Proves" names the rule or acceptance test the audience is shown.

### Minute 1 (0:00 to 1:00): problem, voice link, Claire pays

| Time | Segment | Screen | Operator | Real or simulated | Proves |
|---|---|---|---|---|---|
| 0:00–0:12 | Hook: Hamdi and Claire; the sale that dies without trust | Seller phone home screen with the Simulation banner | Narrator talks; P4 holds the phone | Real app, synthetic account | Product principles 1 and 7 |
| 0:12–0:40 | **Darija voice moment**: Hamdi speaks; assistant drafts the link; confirmation sheet; Confirm; link and QR shown | Assistant screen, confirmation sheet, link sharing screen | P4 (seller phone) | Speech-to-text, parsing, assistant and link creation are real and run on the sandbox. Nothing else is simulated here. | AT1, AT7, AT20, `BR-DEM-04` |
| 0:40–1:00 | Claire scans the QR, sees the page in French, pays €80 on the partner's hosted page, sees "money protected until you confirm" | Buyer checkout page, hosted payment page (sandbox), confirmation | P2 (buyer phone) | Checkout page, order state and ledger posting are real. The card network and bank are simulated (sandbox test card). | AT2, `BR-FEE-02`, `BR-SEC-02` |

### Minute 2 (1:00 to 2:00): held, refused, shipped, confirmed, released, accelerated clock

| Time | Segment | Screen | Operator | Real or simulated | Proves |
|---|---|---|---|---|---|
| 1:00–1:12 | Seller sees "held" in plain words; tries to withdraw the money; refused with the standard message | Order detail, withdraw attempt | P4 | Real rules; sandbox bank | AT3, `BR-ORD-08` |
| 1:12–1:27 | Hamdi ships: carrier, tracking number, parcel photo and receipt photo from the gallery | Shipping entry screen | P4 | Photos are pre-selected from the gallery; carrier tracking is a sandbox carrier | `BR-ORD-11`, AT2 |
| 1:27–1:42 | Claire taps "It arrived"; seller phone shows released: €76.80 and fee €3.20 | Buyer tracking page, seller order detail | P2 then P4 | Real state machine and ledger; the release instruction to the bank is simulated | AT4, AT12, `BR-ORD-04`, `BR-ORD-08` |
| 1:42–2:00 | **Accelerated clock**: banner shows "1 minute = 1 day"; staged order B passes its 5-day window and releases by itself; staged order C is explained as the 10-day automatic refund | Banner, order B timeline, order C timeline | P1 watches the clock; P4 shows order B | Timers are real; the clock is accelerated | AT6, `BR-ORD-03`, `BR-ORD-04`, `BR-DEM-02` |

### Minute 3 (2:00 to 3:00): wallet withdrawal, simulated card, dispute branch, honest close

| Time | Segment | Screen | Operator | Real or simulated | Proves |
|---|---|---|---|---|---|
| 2:00–2:22 | **Wallet withdrawal**: balances (held, available, pending out); withdraw €50 to Hamdi's own verified RIB with OTP and biometric; status "pending out" | Wallet, withdraw flow | P4 | Wallet ledger and OTP step-up are real; the bank transfer is simulated and no money moves | AT14, AT27, `BR-WAL-06`, `BR-WAL-02` |
| 2:22–2:34 | **Card (simulated)**: card screen labelled "Simulated card"; a €12 spend is triggered; it appears in Books as an expense at grade 3 | Card screen, Books list | P1 triggers the spend from the control panel; P4 shows the phone | Card issuing and spend are simulated by the sandbox partner. Books entry and grade are real. | AT19, `BR-CRD-08` |
| 2:34–2:52 | **Dispute branch**: Ops opens staged order D ("did not arrive"); AI recommendation shown as a recommendation; decision table; Inès decides a full refund; Claire refunded | Ops console: dispute queue, case, decision | P2 (ops laptop) | Dispute workflow, decision table and refund are real; the AI summary is real but only recommends | AT5, AT22, `BR-DSP-01` to `BR-DSP-04`, `BR-AI-04` |
| 2:52–3:00 | Honest close: what is simulated, what the ask is | Banner and closing slide | Narrator | | `BR-DEM-03` |

If asked in Q&A, the dispute branch can be shown in full (section 5).

## 3. Narration script

Short lines, spoken by the narrator. Replace nothing with improvised numbers.

| Time | Words |
|---|---|
| 0:00 | "Hamdi makes olive oil in Kef. Claire in Lyon wants five liters. She does not know him, he does not know her. Today, that sale dies. Wassla keeps the sale alive." |
| 0:12 | "Hamdi does not type. He speaks in darija." |
| 0:40 | "Claire opens the link. No app, no account. She pays eighty euros. Her money is protected, and Hamdi can see it is held." |
| 1:00 | "Hamdi cannot take it yet. The same message appears on every screen." |
| 1:27 | "Claire confirms. Hamdi receives seventy-six euros eighty. The fee is three euros twenty, shown before and after." |
| 1:42 | "In the sandbox one minute equals one day. This order has just reached day five without a reply: it releases by itself. If Hamdi never ships, Claire is refunded automatically after ten days." |
| 2:00 | "The money lands in Hamdi's wallet. He withdraws fifty euros to his own bank account." |
| 2:22 | "A virtual card, simulated here, spends from the same balance and writes the expense in his books." |
| 2:34 | "If Claire says it never arrived, release is frozen. The seller has 72 hours, Ops decides, and an AI summary helps but never decides." |
| 2:52 | "Everything you saw runs on a sandbox bank. No real money moved. We are looking for a partner bank, ten producers and a fintech lawyer." |

**Darija voice moment (Hamdi speaks, 0:12):**

| Item | Text |
|---|---|
| Sentence in darija `[CONFIRM]` native review | اعملّي رابط لخمسة لتر زيت زيتون، سبعين يورو، وعشرة يورو للشحن |
| Gloss (English) | "Make me a link for five liters of olive oil, seventy euros, and ten euros for shipping." |
| Gloss (French) | « Fais-moi un lien pour cinq litres d'huile d'olive, soixante-dix euros, et dix euros de livraison. » |
| Expected parse | Intent: create link. Product: olive oil, 5 liters. Price: €70.00. Shipping: €10.00. Total: €80.00. |
| Confirmation sheet shows | Product, price, shipping, total €80.00, fee €3.20, net €76.80, countries France, Italy, Germany |
| Fallback | Typed version of the same sentence; then the recorded audio; then a pre-created draft |

## 4. The accelerated clock in the demo

| Rule | Real duration | On the demo clock (1 minute = 1 day) | Shown live? |
|---|---|---|---|
| Link expiry (`BR-ORD-01`) | 7 days | 7 minutes | No |
| Confirmation window, then automatic release (`BR-ORD-04`) | 5 days | 5 minutes | Yes: order B is signalled as delivered 5 minutes before its release |
| Buyer may cancel after no shipping (`BR-ORD-03`) | 5 days | 5 minutes | Explained |
| Automatic refund after no shipping (`BR-ORD-03`) | 10 days | 10 minutes | Explained on order C |
| Maximum hold cap (`BR-ORD-07`) | 45 days | 45 minutes | No (told in Q&A) |
| Seller response to a dispute (`BR-DSP-02`) | 72 hours | 3 minutes | Explained |
| Appeal window (`BR-DSP-04`) | 48 hours | 2 minutes | Explained |

How it is used: a 5-day window needs 5 real minutes, longer than the whole demo. Order B is therefore signalled as delivered about 3 minutes 10 seconds before the demo starts, so that its window ends at about 1:50 into the run sheet. P1 times this against the narrator's start signal; if the start slips, P1 adjusts with the sandbox clock panel. If the timer does not fire on time, P1 advances the clock by the missing days. That control is documented as a proposed catalog addition (see Open questions).

## 5. Dispute branch, extended version (about 60 seconds, on request)

| Step | Who | Screen | What happens | Rule |
|---|---|---|---|---|
| 1 | P2 as Claire | Buyer tracking page | Taps "I have a problem", picks "Did not arrive" | `BR-DSP-01`, AT5 |
| 2 | P4 | Seller phone | Order shows "Disputed"; release is frozen; seller sees 72 hours to respond | `BR-DSP-02` |
| 3 | P4 | Seller phone | Hamdi adds a tracking screenshot as evidence | AT5 |
| 4 | P2 as Inès | Ops console | Case shows timeline, both sides' evidence, the default outcome from the decision table and the AI recommendation labelled as AI-generated | `BR-DSP-03`, `BR-AI-04` |
| 5 | P2 as Inès | Ops console | Decision with reason code: full refund | decision table |
| 6 | P2 | Buyer tracking page | Claire sees the refund; no fee charged | `BR-FEE-06` |
| 7 | Narrator | | One appeal per side within 48 hours, by a different reviewer | `BR-DSP-04`, AT22 |

## 6. Roles of the four team members

| Member | Role | Device | Responsibilities | Backup for |
|---|---|---|---|---|
| P3 | Narrator and timekeeper | Run sheet, closing slide | Speaks, keeps the 180 seconds, calls cuts and the switch to video | P4 on the seller phone |
| P4 | Hamdi (seller phone) | Seller phone | Voice moment, order detail, shipping, wallet, Books | P3 on the seller phone |
| P2 | Claire and Inès | Buyer phone, ops laptop | Checkout and payment, "It arrived", dispute decision | P1 on the ops laptop |
| P1 | Control and safety | Control laptop | Reset and staging, clock control, card spend trigger, reconciliation watch, starts the video fallback | P2 on the buyer phone |

## 7. Pre-flight checklist

| When | Check | Owner |
|---|---|---|
| T minus 60 min | Frozen build installed on both phones and the backup phone; banner visible on first screen | P3 |
| T minus 60 min | Sandbox healthy; reconciliation green; last deploy older than the freeze | P1 |
| T minus 45 min | Demo seed reset (P1-060); Hamdi at L2 with seeded wallet and card; Claire's test card ready | P1 |
| T minus 45 min | Ops demo login works; seeded dispute D visible | P2 |
| T minus 30 min | Network: venue Wi-Fi and phone hotspot both tested; phones set to auto-switch off | P3 |
| T minus 30 min | Microphone test with the demo sentence in venue noise; typed fallback tested | P4 |
| T minus 20 min | Push notification test on both phones; do-not-disturb on except Wassla; brightness and screen timeout set | P3 |
| T minus 15 min | QR scan test from the buyer phone; hosted payment page loads | P2 |
| T minus 10 min | Backup video playable offline on two devices | P3 |
| T minus 7 min | Stage order C (paid, unshipped) and dispute order D; verify clock mode and simulated date in the banner | P1 |
| T minus 3 min 10 s | Signal delivery on order B (paid and shipped earlier), so its 5-day window ends about 1:50 into the run sheet | P1 |
| T minus 5 min | Screen mirroring or camera framing; run sheet printed; roles confirmed | all |
| T minus 2 min | One last glance: banner on every device; reconciliation still green | P1 |

## 8. Failure playbook

Decision rule: if a step is stuck for more than 15 seconds with no recovery action available, the narrator calls the fallback and, if needed, starts the recorded video. The video is the same 3 minutes, recorded on the frozen build (P1-064, P3-062).

| Failure | How it is noticed | Immediate action | Owner | Fallback | What the narrator says |
|---|---|---|---|---|---|
| Speech recognition fails or is noisy | Transcript wrong or empty after 5 seconds | Type the same sentence | P4 | Play the recorded audio; then open the pre-created draft | "Voice is one input; typing always works." |
| Language model unavailable | Assistant shows the unavailable banner | Use the manual link form (`BR-AI-12`) | P4 | Pre-created draft link | "The app keeps working without the AI, by design." |
| Phone loses network | Spinner, offline banner | Switch to hotspot | P3 | Backup phone with the same state | "Let me switch networks." |
| Partner sandbox down | Payment page or API errors | Show a seeded paid order in `PAID_HELD` | P1 | Recorded video from the payment segment | "The sandbox bank is not answering; here is the same step recorded this morning." |
| Push notification late | Nothing after 5 seconds | Open the in-app inbox | P4 | Continue; the state is already visible | None needed |
| QR scan fails | Buyer phone does not open the page | Open the link from the share sheet | P2 | Type the short link | "Or send it on WhatsApp, as sellers do." |
| Hosted payment page slow | Over 10 seconds | Wait once; reload | P2 | Show staged order already paid | "While this loads, here is an order already paid." |
| Order B does not auto-release | Not released by 1:55 | Advance the clock from the control panel | P1 | Show order B's timeline in the final state | "The clock is accelerated, so we can show day five now." |
| Reconciliation alert freezes withdrawals | Withdraw is refused with the freeze message | P1 clears the planted mismatch from the ops panel | P1 | Skip withdrawal and show the wallet history; use the video | "This is the safety control: a mismatch freezes withdrawals." |
| Ops console not loading | Blank page | Reload once | P2 | Screenshots of the case; the video clip | "Here is the same screen from the rehearsal." |
| Over time | Narrator's timer at 1:42 or later | Drop the card segment first, then shrink the dispute branch to one sentence | P3 | Never drop voice, payment, release or wallet | None |
| Total failure of devices | Several failures at once | Start the recorded video | P3 | Printed screenshots | "Here is the full recording of the same flow." |

## 9. Q&A preparation

Answers are honest and short. Numbers repeat the catalog or are marked as plan assumptions.

| Likely question | Honest answer |
|---|---|
| Is any real money moving? | No. Everything runs on a sandbox bank with synthetic data, and the banner says so on every screen (`BR-DEM-01`, `BR-DEM-03`). |
| Who holds the money in real life? | A licensed partner bank holds it in segregated accounts. Wassla is not a bank. We have no signed partner yet; that is part of the ask. `[CONFIRM]` |
| Is the wallet a deposit-taking product? | The wallet is a ledger view of funds the partner holds for the seller (`BR-WAL-01`). Whether this structure is allowed is a question for a lawyer and the partner; we will not offer it to real users before they confirm. `[CONFIRM]` |
| Is the card real? | It is simulated in the demo. In production it would be a virtual card issued by the partner under our brand, debit only, from the available balance, for sellers at L2 or higher (`BR-CRD-01`, `BR-CRD-02`). It needs the partner's agreement. `[CONFIRM]` |
| What stops the AI from moving money? | The assistant has no tool that releases, refunds or withdraws (`BR-AI-03`). Anything that creates or changes data is confirmed by the user on a screen. It never asks for a password, OTP or card number, and deletes them if typed (`BR-AI-02`). Outside text is treated as data (`BR-AI-05`). |
| How accurate is the voice recognition? | Our target is at least 90 out of 100 correct on type and amount (`BR-AI-08`). The measured result is [X] on the test set; the demo uses a rehearsed sentence and typing always works. |
| Do you have a licence? | No. We rely on a licensed partner. Which licences are needed for each feature is an open legal question (see the regulatory checklist). `[CONFIRM]` |
| Who are the competitors? | Payment gateways, local wallets, money-transfer services and bookkeeping tools each cover a part. Our research found none combining money held until delivery with seller tools in darija; this is a research finding we will re-check in interviews, not a proven fact. |
| What is the business model? | Four percent paid by the seller at release, minimum €1.00 (`BR-FEE-01`, `BR-FEE-03`). The rate must exceed partner and processor costs; we will revisit it with the partner's price (`BR-FEE-05`). The plan assumes break-even at about 8 to 16 million TND of yearly volume. |
| What if the buyer lies? | A dispute freezes release, and Ops decides using delivery evidence. A buyer with 3 "not received" claims contradicted by evidence is blocked (`BR-DSP-06`). |
| What if the seller never ships? | The buyer can cancel after 5 days and the order is refunded automatically after 10 days (`BR-ORD-03`). |
| What about chargebacks? | The seller bears them under the terms, and we provide the buyer's confirmation log as evidence (`BR-CHB-01`, `[CONFIRM]`). A chargeback larger than the balance creates a receivable (`BR-CHB-03`). |
| Why escrow and not another way to pay? | Our hypothesis is that buyers abroad will pay a stranger only if the money is protected. We have not validated it yet; the 15 buyer interviews of the validation plan test it (see the roadmap). |
| How do you prevent fraud and money laundering? | KYC levels with small starting limits (€300 per order and €1,000 per month at L1), a rules engine, Ops review, and an audit log. Final controls depend on the partner and the law. `[CONFIRM]` |
| What about privacy? | Minimum data, explicit OTP consent for any sharing, 30 days, withdrawable, never sold (`BR-CON-01`, `BR-CON-02`). Data location and declarations are confirmed with a lawyer (`BR-SEC-10`). |
| Is the Passport a credit score? | No. It is a record of real activity, and the scores say "Readiness indicator, not a financing decision" (`BR-PAS-02`, `BR-SCR-06`). |
| Why will sellers use this? | They are paid for sure and they get tools in darija. This is a hypothesis we test in 20 producer interviews and a 10-producer pilot (see the roadmap). |

## Open questions

1. **Clock advance control:** the demo needs a way to advance the accelerated clock if a timer lags. Propose adding a sandbox-only rule to the catalog: "operators may advance the sandbox clock; every use is audited". The coordinator decides.
2. **Working days on the accelerated clock:** how many simulated days is "5 working days" for `BR-DSP-03` in the demo? Proposed: no weekend skipping.
3. **Format:** is the demo a separate 3-minute slot or part of the 3-minute pitch? This script is written as a stand-alone 3-minute demo; the pitch outline uses a short excerpt.
4. **Darija sentence:** the voice sentence and the narration lines need native-speaker review before the demo `[CONFIRM]`.
5. **Real notifications:** may real SMS and WhatsApp messages be sent to team phones during the demo, or only push and email? Needs a decision on cost and provider terms.
6. **Judges installing the app:** is the app shown only on team phones, or can judges try it?
