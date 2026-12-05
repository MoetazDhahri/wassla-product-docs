# KYC, Risk and Fraud

Purpose: define how sellers are verified (documents, review flow, level upgrades), how the risk rules engine decides allow, review or block at each money checkpoint, the fraud scenarios it must stop, and the compliance questions still open.

Owner: P2 (Trust)
Features: M-03, M-04, S-03 (risk rules engine), S-12 (AI KYC pre-check, advisory)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Cards](./05-cards.md) · [Disputes](./06-disputes-refunds-and-chargebacks.md) · [AI agents](./09-ai-agents-behavior.md) · [Link and checkout](./12-payment-link-and-checkout-rules.md) · [Edge cases](./13-edge-cases-and-failure-modes.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

> All thresholds in this file are `[PROPOSED]` starting values to be tuned on pilot data. Everything about laws, sanctions and reporting duties is `[CONFIRM]` with a lawyer and the partner bank. Nothing here is legal advice.

## 1. KYC levels and documents (`M-03`, `M-04`)

Limits per level are in the catalog (section D) and enforced as described in [03](./03-fees-fx-and-limits.md).

| Level | What the seller provides | Who verifies | Result |
|---|---|---|---|
| L0 | Phone number and OTP (`M-01`, `BR-SEC-01`) | Automatic | Account exists. Cannot receive any payment. |
| L1 | National ID card, front and back; a selfie with a liveness check; bank account (RIB) document in the seller's own name (`BR-KYC-02`) | Automatic checks, then Ops within 24 hours (`BR-KYC-01`) | Can create links and receive within L1 limits |
| L2 | L1, plus proof of activity, plus 3 released orders with no dispute | Automatic for the order count; Ops sees the proof of activity (`BR-KYC-03`) | L2 limits, wallet top-up, virtual card |
| L3 | L2, plus a registered company or tax ID | Ops, document check | L3 limits |

| Document | Accepted forms | Notes |
|---|---|---|
| ID | National ID card. A passport as an alternative `[CONFIRM]` (`BR-KYC-05`). | Both sides of the card; all four corners visible; not expired |
| Selfie | A live capture in the app (no gallery upload), with a liveness prompt | A provider performs the face match against the ID photo `[CONFIRM]` provider |
| RIB | Bank statement header, RIB slip or bank letter showing the holder's name and the RIB | The name must match the verified person (`BR-KYC-02`) |
| Proof of activity | Any one of: a public page showing the products with the seller's name or photos; dated photos of the workshop and products; a supplier invoice or purchase receipt; a market or craft registration; records of earlier sales | Ops decides whether it is credible. It is not a legal document. |
| Company or tax ID (L3) | Registry extract or tax identification document `[CONFIRM]` | Name and activity must be coherent with the seller |

Handling of documents: private storage with signed links that expire in 10 minutes (`BR-SEC-04`); field-level encryption for the ID number and RIB (`BR-SEC-03`); only KYC reviewers see them; every view is in the audit log (`BR-SEC-05`); retention period `[CONFIRM]` (`BR-SEC-10`).

## 2. KYC review flow

| Status | Meaning | Timer | Next |
|---|---|---|---|
| `NOT_STARTED` | No submission | | `SUBMITTED` |
| `SUBMITTED` | Complete package received | Clock starts: 24 hours (`BR-KYC-01`) | `AUTO_CHECKS` |
| `AUTO_CHECKS` | Automatic validation runs | Under 2 minutes | `IN_REVIEW`, or back to the seller with a fix request |
| `IN_REVIEW` | Ops reviews (AI pre-check attached if enabled) | Warning to the Ops lead at 18 hours; breach at 24 hours (`BR-KYC-09`) | `APPROVED`, `REJECTED` or `MORE_INFO` |
| `MORE_INFO` | One specific item requested | Seller answers; clock restarts on resubmission | `SUBMITTED` |
| `APPROVED` | The level is granted | | Level up, NT-K02 |
| `REJECTED` | Not verified, with a reason code | | NT-K03; seller may resubmit |

### 2.1 Automatic checks

| # | Check | Pass condition | If it fails |
|---|---|---|---|
| 1 | Image quality | Readable, not blurred, no glare, all corners visible | Immediate fix request with a tip, no Ops time spent |
| 2 | Document type | Recognized as an accepted form | Fix request |
| 3 | Expiry | ID valid for at least 30 days | Fix request (reason R02) |
| 4 | Age | 18 or older | Rejection R08 |
| 5 | Duplicate | ID number and RIB not linked to another account (rule RK-01) | Ops review, rejection R09 |
| 6 | Name consistency | ID name and RIB holder name match (`BR-KYC-07`) | See 2.2 |
| 7 | Face match and liveness | Score at or above 0.75 `[PROPOSED]` (rule RK-02) | Ops review |
| 8 | Image reuse | The same image hash was never used on another account (rule RK-03) | Ops review |
| 9 | Sanctions and PEP screening | No match `[CONFIRM]` (rule RK-31) | Compliance review; neutral message |

### 2.2 Name matching (`BR-KYC-07`)

1. Normalize both names: lower case, remove accents and punctuation, transliterate Arabic to Latin, ignore word order and ignore particles such as "ben", "bent", "el", "ep".
2. Compute a similarity from 0 to 1.
3. At or above 0.90: matches. From 0.75 to below 0.90: Ops sees both names and decides. Below 0.75: rejection R04 with a message that asks for a document in the seller's own name.
4. A human always makes the final decision when the result is not a clear match.

### 2.3 Reviewer decisions and rejection reasons

| Code | Reason | Message to the seller (tone: helps, never blames) | Resubmit? |
|---|---|---|---|
| R01 | Image unreadable | "We could not read your document. Retake the photo in good light." | Yes |
| R02 | ID expired or expiring | "Your ID is expired. Add a valid one." | Yes |
| R03 | Selfie does not match | "We could not match your selfie. Try again facing the light." | Yes, limited to 3 tries |
| R04 | RIB name differs | "The bank account must be in your own name. Add a document in your name." | Yes |
| R05 | Document type not accepted | "This document type is not accepted. See the list." | Yes |
| R06 | Incomplete | "A page is missing: <which>." | Yes |
| R07 | Suspected tampering | "We could not verify your documents." (neutral; no detail) | By contacting support |
| R08 | Under age | "You must be 18 or older to sell." | No |
| R09 | Account already exists | "We found an existing account. Contact support." | By contacting support |
| R10 | Compliance check `[CONFIRM]` | "We could not complete verification." (neutral) | By contacting support |

### 2.4 Resubmission and expiry

| Rule | Value |
|---|---|
| Submissions per day | 3 (`BR-KYC-06`) |
| Total failed packages before a manual hold by Ops | 6 (`BR-KYC-06`) |
| ID expiry reminder | 30 days before (NT-K04) |
| After the ID expires | New links stop (F-6). Open orders complete. Withdrawals continue for a 30-day grace period, then stop until a valid ID is added (`BR-KYC-08`). |

### 2.5 Level changes

| Change | How |
|---|---|
| L0 to L1 | Ops approval after the package passes |
| L1 to L2 | Automatic when 3 orders are released with no dispute **and** Ops has seen the proof of activity (`BR-KYC-03`). The system sends the proof of activity to the Ops queue when the second order is released, so the review is done by the third. |
| L2 to L3 | Ops approval with company or tax documents |
| Downgrade | By Ops for a risk or compliance reason, with a written reason. Open orders keep the limits in force when their checkout started (CP-9 in [03](./03-fees-fx-and-limits.md)). The card is blocked below L2 (`BR-CRD-19`). |
| Limits display | The seller screen shows the current level, what the next level unlocks and what is missing |

## 3. Risk rules engine (`S-03`)

### 3.1 How it works

1. The engine runs at fixed checkpoints: KYC submission, link creation, checkout start, shipping entry, release, withdrawal, RIB change, top-up, card authorization, login on a new device. P2 provides `assessRisk`.
2. Each rule that triggers returns one action: **allow** (with a note or counter), **review**, or **block**, plus a reason code.
3. The verdict is the strongest action among triggered rules: block over review over allow. If three or more different review rules trigger, the case gets high priority (`BR-RSK-02`).
4. Block-capable rules run synchronously and answer in under 300 milliseconds `[PROPOSED]`. Review rules open a case in the Ops console.
5. The verdict, the triggered rule IDs and the inputs summary are stored with the order or request and are audited (`BR-SEC-05`). Logs contain no personal data (`BR-SEC-06`).
6. Rules are configured by Admin with change control: a written reason, two approvers, and an audit record (`BR-RSK-06`).

### 3.2 What each verdict does at each checkpoint

| Checkpoint | Allow | Review | Block |
|---|---|---|---|
| KYC submission | Continue | Case opened; the seller waits within the 24-hour SLA | Rejection with a neutral message |
| Link creation | Link active | Link inactive until cleared; seller sees "under review" | Link not created |
| Checkout start | Payment proceeds | Payment proceeds, order gets `risk_hold` = `review_before_ship`; the seller cannot ship until cleared | Checkout refused with a neutral message to the buyer |
| Shipping entry | `SHIPPED` | Order gets a hold; Ops checks the proof | Entry refused with a message |
| Release (auto-confirm) | T-19 | T-20: hold `review_before_release` | Not used. A release is never blocked by a block verdict; the order goes to review. |
| Withdrawal | Normal | Withdrawal held `UNDER_REVIEW` (posting P-06a stays, then P-06b or P-06c) | Refused with a neutral message |
| Card authorization | Approve | Decline for now (RISK_DECLINE) | Decline and block card |
| Top-up | Credit | Credit to suspense until reviewed | Suspense and return |

### 3.3 Rules

Action meaning: **A** = allow with note, **R** = review, **B** = block. Every threshold is `[PROPOSED]`.

| ID | Checkpoint | Signal | Threshold `[PROPOSED]` | Action |
|---|---|---|---|---|
| RK-01 | KYC | ID number or RIB already linked to another account | Any match | B |
| RK-02 | KYC | Face match score low | Below 0.75 | R |
| RK-03 | KYC | Document image already used on another account | Any hit | R |
| RK-04 | Login and KYC | Same device linked to several seller accounts | 3 or more accounts | R |
| RK-05 | KYC | IP country outside Tunisia at submission | Any, with a new device | R |
| RK-06 | RIB change | RIB changed | Any change | R (and 24-hour withdrawal hold, `BR-LED-08`) |
| RK-07 | RIB change | RIB change together with a phone or device change | Within 24 hours | B for withdrawals until an identity check (F-7) |
| RK-08 | Link creation | Prohibited-goods words in title, description or image text (`BR-GDS-02`) | Clear match: B. Fuzzy match: R | B or R |
| RK-09 | Link creation | Unit price much higher than the seller's average order value | More than 3 times, with at least 5 released orders | R |
| RK-10 | Link creation | New seller creating many links | More than 10 links in 1 hour, within 7 days of L1 | R |
| RK-11 | Link creation | Link priced near the per-order limit by a seller with no released order | 90% of the limit or more | R |
| RK-12 | Release | Delivery declared by the seller without carrier proof on a large order (`BR-ORD-17`) | Total above €100 | R (hold before release) |
| RK-13 | Shipping entry | The same parcel or receipt photo used on another order | 2 or more orders | R |
| RK-14 | Shipping entry | Tracking number used on another order | 2 or more orders | B |
| RK-15 | Shipping | Carrier does not recognize the tracking number | 48 hours after shipping | R |
| RK-16 | Checkout | Buyer matches the seller (email, device hash or card fingerprint) | Any match | B |
| RK-17 | Checkout | Failed payment attempts from one card fingerprint or email | More than 3 in 15 minutes | B for 1 hour |
| RK-18 | Checkout | One card fingerprint buying from many sellers | More than 3 sellers in 24 hours | R |
| RK-19 | Checkout | Destination country outside France, Italy, Germany (`BR-ORD-12`) | Any | B |
| RK-20 | Checkout | Billing country differs from shipping country on a large order | Total above €200 | R |
| RK-21 | Checkout | Disposable email domain | Domain on the list | R |
| RK-22 | Checkout | Buyer on the block list (`BR-DSP-06`) | Any match | B |
| RK-23 | Checkout | Card fingerprint with a previous lost chargeback | Any | B |
| RK-24 | Checkout | Same buyer email seen from two countries | Within 1 hour | R |
| RK-25 | Checkout | Several orders near the per-order limit at one seller (structuring) | 3 or more orders at 90% of the limit or more within 24 hours | R |
| RK-26 | Checkout | Monthly volume against the limit (`BR-KYC-04`) | 80%: A with NT-LM01. 100%: B | A or B |
| RK-27 | Withdrawal | New seller withdraws almost everything right after a release | More than 90% of `AVAILABLE` within 1 hour, seller under 30 days old | R |
| RK-28 | Card | Burst of approved authorizations | More than 5 in 10 minutes | R (decline new) |
| RK-29 | Card | Card testing or repeated failed 3-D Secure | 3 declines in 10 minutes, or 3 failed challenges in 30 minutes (`BR-CRD-17`) | B (block the card) |
| RK-30 | Top-up | Source account name differs from the verified name (`BR-WAL-07`) | Any mismatch | B (suspense) |
| RK-31 | Any money out | Sanctions or PEP screening match `[CONFIRM]` | Any match | B (compliance review) |
| RK-32 | Login | New device followed by a withdrawal or RIB change | Within 1 hour | R |
| RK-33 | Seller | Dispute rate (`BR-DSP-05`) | Above 10% with more than 10 orders | R |
| RK-34 | Seller | Lost disputes (`BR-DSP-05`) | 3 or more | R |

## 4. Fraud scenarios

### 4.1 Seller side

| # | Scenario | How it works | Signals | Rules | Controls | Outcome |
|---|---|---|---|---|---|---|
| SF-1 | Take the money and never ship | Seller collects payments and does nothing | No shipping entry by day 5 | Timers | Funds are held; buyer cancel from day 5; auto-cancel at day 10 (`BR-ORD-03`) | Buyer refunded in full; seller reputation falls |
| SF-2 | Ship an empty box or junk with real tracking | Parcel is real but worthless | Buyer dispute; photos | RK-13, RK-14 | Dispute decision D-4 (`BR-DSP-03`) | Full refund; lost dispute |
| SF-3 | Fake tracking or reused proof | Photos and numbers copied | Reused hash; unknown tracking | RK-13, RK-14, RK-15 | Block or hold before ship, Ops check | Order held; seller reviewed |
| SF-4 | Fake delivery declaration | Seller declares delivery to trigger release | Declared without carrier proof, large order | RK-12 | Review before release; buyer notified (`BR-ORD-09`) | Ops check; buyer can dispute within 5 days |
| SF-5 | Stolen identity at KYC | Documents of another person | Face mismatch, reused image, duplicates | RK-01 to RK-03 | Ops review, liveness | Rejected |
| SF-6 | Cash-out with stolen cards through colluding buyers | Fake orders paid with stolen cards, then withdraw before the chargeback | Same card to many sellers, new seller withdraws fast, buyer matches seller | RK-16, RK-18, RK-27 | Funds stay held until delivery confirmation; long chargeback window handled by receivable and F-2 | Order held; seller offboarded |
| SF-7 | Account takeover | A thief changes the RIB and withdraws | New device, RIB change, then withdrawal | RK-06, RK-07, RK-32 | 24-hour RIB cool-down, step-up OTP | Withdrawal held |
| SF-8 | Prohibited goods under a harmless title | Alcohol or medicines listed as something else | Keywords, photos, buyer reports | RK-08 | Review; link takedown (see [12](./12-payment-link-and-checkout-rules.md)) | Link removed; seller reviewed |
| SF-9 | Splitting orders to avoid limits | Several orders just under the limit | Many orders at 90% or more | RK-25 | Review | Case opened |
| SF-10 | Impersonating a known brand or person | A link that copies another seller's name or photos | Image hash match, report | RK-03 style image match, reports | Display name must equal the verified name; takedown | Link removed |

### 4.2 Buyer side

| # | Scenario | How it works | Signals | Rules | Controls | Outcome |
|---|---|---|---|---|---|---|
| BF-1 | False "did not arrive" | Parcel delivered; buyer claims not | Carrier shows delivered | Dispute D-2 | Strike counted (`BR-DSP-06`) | Seller paid; strike |
| BF-2 | False "not as described" or "empty box" | Item received; buyer claims fault | Seller's pre-shipping photos; repeat claimant | D-6, RK-22 | Evidence rules ([06](./06-disputes-refunds-and-chargebacks.md)) | Seller paid or partial |
| BF-3 | Stolen card purchase | A thief pays with a stolen card; the real holder reports | Many attempts, disposable email, country mismatch | RK-17, RK-20, RK-21, RK-24 | Partner card checks and 3-D Secure; review on risky orders | Chargeback handled (`S-16`) |
| BF-4 | Friendly chargeback | Buyer confirms receipt then asks the bank to reverse | Prior confirmation log | RK-23 for repeat | Evidence pack with the confirmation log (`BR-CHB-01`) | Likely won; card blocked if lost |
| BF-5 | Card testing at checkout | Many small attempts to find valid cards | Many failures from one source | RK-17 | Rate limits, bot protection ([12](./12-payment-link-and-checkout-rules.md)) | Blocked 1 hour |
| BF-6 | Fake payment page | The buyer is lured to a copy of the checkout | Reports | n/a (prevention) | Fixed checkout domain; the card is entered only on the partner's page (`BR-SEC-02`) | Domain takedown |
| BF-7 | "Pay me outside the app" | The seller asks the buyer to bypass escrow | Messages, reports | Terms | Buyer warning on the page; terms forbid it | Seller reviewed |

## 5. Velocity checks

| Counter | Window | Limit `[PROPOSED]` | Action |
|---|---|---|---|
| OTP requests per phone | 1 hour | 5 (`BR-SEC-11`; completes the "rate limit per hour" in `BR-SEC-01`) | Temporary lock, message with the retry time |
| OTP requests per phone | 24 hours | 20 | Lock 24 hours |
| OTP attempts per code | One code | 5 (`BR-SEC-01`) | Code invalid |
| KYC submissions | 24 hours | 3 | Wait message |
| Links created per seller | 1 hour | 10 for sellers under 7 days at L1; 60 otherwise | Review (RK-10) or rate limit |
| Checkout starts per IP | 10 minutes | 20 | Bot challenge, then block 1 hour |
| Payment attempts per card fingerprint or email | 15 minutes | 3 failures | Block 1 hour (RK-17) |
| Disputes opened per buyer email | 30 days | 3 | Review of the buyer |
| Withdrawal requests per seller | 24 hours | 5 | Review |
| Card authorizations per card | 10 minutes | 5 approved | Review (RK-28) |
| RIB changes per seller | 30 days | 2 | Review |

## 6. Risk cases and Ops actions

| Item | Rule |
|---|---|
| Case fields | Type, trigger rules, order or seller, priority, owner, status, notes, decision, audit trail |
| Priority | High: total at or above €300, any release hold, any withdrawal hold, three or more review rules, or a chargeback. Normal: all others. |
| Targets | High: 4 working hours. Normal: 1 working day (`BR-RSK-03`). |
| Ops actions | Clear · Keep the hold and request information from the seller · Lower limits · Pause new links · Suspend the seller · Offboard (close after balances are settled) · Escalate to compliance |
| Seller message | Neutral and short: "We are checking your account. This usually takes less than a day." (NT-X01). It does not name the rule. |
| Hold lifted | NT-X04 |
| False positives | Each cleared case records "false positive" with a reason. A monthly review lists, per rule, the number of triggers, the share cleared, and the time to clear; rules with a clear rate above 90% are retuned. |
| Fairness | Rules never use gender, age, region or religion as a signal (`BR-SCR-07` principle) |
| Audit | Every case view and action is logged (`BR-SEC-05`) |

## 7. AML and sanctions placeholders `[CONFIRM]`

None of these is decided. Each needs an answer from a lawyer and the partner bank before real money moves.

| Topic | Question to answer |
|---|---|
| Sanctions and PEP screening | Which lists, which provider, at which checkpoints, and who handles hits |
| Customer risk rating | Is a formal rating per seller required, and how often must KYC be refreshed |
| Transaction monitoring | Which obligations apply to Wassla and which stay with the partner; are the rules in section 3.3 enough |
| Suspicious activity reporting | Who must report, to which authority, within which time, and what Ops must do and avoid saying to the user |
| Record keeping | How long identity documents, order evidence and logs are kept |
| Source of funds | When extra proof is needed for large amounts |
| Cross-border data | How EU buyer data and Tunisian seller data may be stored and shared (`BR-SEC-10`) |
| Role of the compliance officer | Whether a named officer is required and whether the partner provides one |

## 8. Acceptance checks

| # | Check |
|---|---|
| 1 | A complete L1 package reaches `IN_REVIEW` in under 2 minutes; Ops receives an alert at 18 hours |
| 2 | An RIB name that differs from the ID name cannot reach `APPROVED` |
| 3 | The third released order with no dispute and seen proof of activity upgrades a seller to L2 automatically |
| 4 | Each rule RK-01 to RK-34 has a test that triggers it and checks the action |
| 5 | A review verdict at checkout stops the seller from shipping until cleared |
| 6 | A block verdict never blocks an automatic release; it routes to review |
| 7 | The seller message never names the triggered rule |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-KYC-05 | A passport is accepted as an alternative to the national ID card | `[CONFIRM]` | Covers sellers without a valid card |
| BR-KYC-06 | KYC submissions are limited per day and in total | 3 per day; 6 failed packages before a manual hold | Prevents document probing |
| BR-KYC-07 | Name matching: at or above 0.90 matches, 0.75 to 0.90 goes to a human, below 0.75 is rejected | Thresholds | Makes `BR-KYC-02` testable |
| BR-KYC-08 | ID expiry: reminder 30 days before; new links stop at expiry; withdrawals continue for 30 more days | 30 days | Defines expiry handling |
| BR-KYC-09 | KYC review warning to the Ops lead at 18 hours, breach at 24 hours | 18 hours | Makes `BR-KYC-01` operational |
| BR-RSK-01 | Adopt the risk rules RK-01 to RK-34 of this file, with their thresholds, as the v1 rule set | 34 rules | Catalog has no risk section |
| BR-RSK-02 | The verdict is the strongest triggered action; three or more review rules make the case high priority | Rule | Predictable behavior |
| BR-RSK-03 | Risk case targets | High 4 working hours; normal 1 working day | Operational target |
| BR-RSK-04 | A block verdict never blocks an automatic release; the order goes to review | Rule | Protects `BR-ORD-08` symmetry and the seller's money |
| BR-RSK-05 | Messages to users never name the rule that triggered | Rule | Prevents probing |
| BR-RSK-06 | Rule changes need a written reason, two approvers and an audit record | 2 approvers | Control |
| BR-SEC-11 | OTP requests per phone | 5 per hour; 20 per 24 hours | `BR-SEC-01` mentions a limit but gives no value |

## Open questions

1. **Selfie and face-match provider.** Which provider, and is a liveness check required by the partner `[CONFIRM]`?
2. **Passport as ID.** Should it be accepted in v1?
3. **Structure of proof of activity.** Is the list in section 1 enough for Ops to decide consistently, or does Ops need a scoring sheet?
4. **Threshold tuning.** Which pilot volume is needed before thresholds can be trusted (for example how many orders per rule)?
5. **IP country rule (RK-05).** Many Tunisians live abroad; does this rule cause too many false positives for sellers who travel?
6. **Buyer-side data.** Which buyer signals (device hash, card fingerprint, IP) are lawful to store and for how long `[CONFIRM]`?
7. **All items in section 7.**
