# Cards (Wassla Card, virtual)

Purpose: define the lifecycle, eligibility, limits, authorization flow, in-app 3-D Secure, freeze and loss handling, ledger and bookkeeping effects, failure cases and the demo simulation of the virtual debit card.

Owner: P1 (Money)
Features: C-01 (card), C-13 (tokenization, out of scope here), S-08 (wallet it spends from), S-02 (bookkeeping entry)
Related: [Rules catalog](./00-business-rules-catalog.md) · [Glossary](./01-domain-glossary.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Books](./10-books-inventory-academy-growth.md) · [Notifications](./11-notifications-catalog.md) · [MoSCoW](../00-product/02-moscow-scope.md)

---

> **Status:** the whole card section of the catalog (`BR-CRD-01` to `BR-CRD-10`) is `[PROPOSED]` and partly `[CONFIRM]`. A card is a Could feature (`C-01`). Build it only after every Should is stable (cut line). The legal structure for issuing under the brand must be confirmed with the partner and a lawyer before any real user sees a card.

## 1. What the card is

| Property | Rule |
|---|---|
| Type | Virtual debit card issued by the partner under the Wassla brand (`BR-CRD-01`). No physical card. |
| Funding | Spends only from the owner's `AVAILABLE` balance (`BR-CRD-02`). No credit, no overdraft, no top-up from a bank card. |
| Quantity | One active card per currency per user (EUR and TND, so at most two) (`BR-CRD-01`) |
| Card data | Number, expiry and security code are held and shown by the partner. Wassla servers never see or store them (`BR-CRD-05`, non-negotiable 6). |
| Fees | Foreign-currency spend fee and rate set by the partner (`BR-CRD-10` `[CONFIRM]`). No Wassla issuance fee in v1 `[PROPOSED]`. |
| Wallet-pay tokenization | Apple Pay and Google Pay are `C-13`, out of scope here |

## 2. Eligibility

| # | Condition | Check | If not met |
|---|---|---|---|
| 1 | KYC level L2 or higher (`BR-CRD-01`) | KYC service | "Verify to level 2 to get a card" with a link |
| 2 | The wallet exists and the device is bound and biometric login is on (`S-14`) | Device service | Ask the seller to enable them |
| 3 | No active freeze F-2, F-3, F-4 or F-7 ([04](./04-wallet-and-ledger-rules.md)) | Ledger and risk | "Card is unavailable while your account is under review" |
| 4 | No existing active card in that currency | Card service | Offer to manage the existing card |
| 5 | Risk verdict at issuance is not block ([07](./07-kyc-risk-and-fraud.md)) | Risk engine | Same neutral message |
| 6 | Seller accepted the card terms and the card disclosure (version stored) | Consent record | Show terms |

## 3. Lifecycle

| State | Meaning | Entered when | Allowed actions | Ledger effect |
|---|---|---|---|---|
| `ELIGIBLE` | Derived from section 2, not stored | All checks pass | Request card | None |
| `REQUESTED` | Issuance asked from the partner | Seller confirms (biometric and OTP) | Wait | None |
| `ACTIVE` | The card can be used | Partner confirms issuance | Spend, freeze, change limits, reveal details, terminate | Authorizations and settlements |
| `FROZEN` | The user paused the card (`BR-CRD-04`) | User taps Freeze | Unfreeze, terminate. All authorizations are declined. | None |
| `BLOCKED` | Ops, risk or an account freeze stopped it | Freeze F-1 to F-4 or F-7, KYC below L2, card testing detected | Nothing for the user until lifted | None |
| `TERMINATED` | Final. Includes a card replaced after loss. | User or Ops terminates; replacement; account closure | None. Pending authorizations may still settle. | Pending holds settle or expire |

```mermaid
stateDiagram-v2
    [*] --> REQUESTED : seller requests card
    REQUESTED --> ACTIVE : partner confirms issuance
    REQUESTED --> TERMINATED : partner rejects
    ACTIVE --> FROZEN : user freezes
    FROZEN --> ACTIVE : user unfreezes
    ACTIVE --> BLOCKED : risk or account freeze
    FROZEN --> BLOCKED : risk or account freeze
    BLOCKED --> ACTIVE : freeze lifted
    ACTIVE --> TERMINATED : user or Ops terminates
    FROZEN --> TERMINATED : user or Ops terminates
    BLOCKED --> TERMINATED : Ops terminates
    TERMINATED --> [*]
```

All state changes are instant in the app (`BR-CRD-04`) and are confirmed by the partner. If the partner is unreachable the app shows "Freezing…" and treats the card as frozen on Wassla's side (every authorization request is declined) until the partner confirms.

## 4. Limits

| Limit | L2 | L3 | Source |
|---|---|---|---|
| Per transaction | €300 | €1,000 | `BR-CRD-03` |
| Per month | €1,000 | €5,000 | `BR-CRD-03` |
| User-chosen lower limits | Any value at or below the level limit, down to €10 per transaction `[PROPOSED]` | Same | `BR-CRD-03` |

Rules:
1. Raising a user-chosen limit back up to the level limit is instant, with biometric confirmation.
2. Limits are in EUR. For a TND card the amount is converted at the partner's rate before comparison (`BR-LIM-06`).
3. The monthly counter is the calendar month in Africa/Tunis. It adds settled spend and pending authorizations. Merchant refunds do not reduce it (`BR-CRD-13`).
4. A downgrade below L2 puts the card in `BLOCKED` until L2 is restored.

## 5. Authorization flow (online purchase)

1. The cardholder pays at a merchant. The card network sends an authorization request to the partner (issuer).
2. The partner calls Wassla for a decision, with the card ID, merchant, merchant category group, amount, currency and a unique authorization ID. The decision must return within the partner's time limit `[CONFIRM]` (assumed 2 seconds). If Wassla does not answer, the partner's stand-in rule applies (assumed decline `[CONFIRM]`).
3. Wassla runs the checks in this order and stops at the first failure.

| Order | Check | Decline code | User message (en) |
|---|---|---|---|
| 1 | Idempotency: the authorization ID was already decided | Return the first decision | n/a |
| 2 | Card is `ACTIVE` | CARD_NOT_ACTIVE | "Your card is frozen or unavailable" |
| 3 | No ledger freeze F-1, F-2 for the currency | ACCOUNT_RESTRICTED | "Spending is paused for now" |
| 4 | Merchant category is not blocked (`BR-CRD-07`) | MERCHANT_BLOCKED | "This type of merchant is not allowed" |
| 5 | Within per-transaction limit | LIMIT_TRANSACTION | "Above your per-payment limit" |
| 6 | Within monthly limit | LIMIT_MONTH | "You reached your monthly card limit" |
| 7 | `AVAILABLE` covers the amount in the card currency (`BR-CRD-02`) | INSUFFICIENT_FUNDS | "Not enough balance" |
| 8 | Card-spend velocity and risk rules ([07](./07-kyc-risk-and-fraud.md), RK-28) | RISK_DECLINE | "Payment refused for security" |

4. If all checks pass and the payment is online, Wassla asks for in-app 3-D Secure (section 6). If the payment does not require it, go to step 5.
5. Approve. Post P-10a (hold on `AVAILABLE`) and answer the partner with the approval. Store the authorization with status `APPROVED`.
6. Notify the user (NT-C03 is sent at settlement; a declined payment sends NT-C04 with the user message).
7. At settlement (usually 1 to 3 days later `[CONFIRM]`) the partner sends a clearing event. Post P-10b. Emit `card.spend.settled`.
8. If no settlement comes before the authorization expires (period set by the partner `[CONFIRM]`), post P-10c.

## 6. In-app 3-D Secure (`BR-CRD-06`)

| Step | Behavior |
|---|---|
| 1 | The partner or Wassla requests a challenge. Wassla sends a push (NT-C02) with merchant name, amount and currency. |
| 2 | The seller opens the notification. The app shows the same details and two buttons: "Approve" and "Refuse". |
| 3 | Approving needs biometric confirmation (or the device PIN if biometrics fail). |
| 4 | The decision is returned to the partner. |
| 5 | Timeout: 3 minutes (`BR-CRD-11`). No answer counts as refusal (3DS_TIMEOUT). |
| 6 | If push cannot be delivered, the challenge falls back to an SMS code (never typed into chat or the assistant, `BR-AI-02`) `[PROPOSED]`. |
| 7 | Three refused or timed-out challenges within 30 minutes for the same card freezes it (`BLOCKED`) and notifies the owner (rule RK-29 in [07](./07-kyc-risk-and-fraud.md)). |

An agent can never approve a 3-D Secure challenge (`BR-AI-03`).

## 7. Revealing card details (`BR-CRD-05`)

1. The seller taps "Show card details".
2. Biometric check, then an OTP (`BR-SEC-01`).
3. The app opens the partner's secure widget. The number, expiry and security code are shown inside it for 60 seconds (`BR-CRD-12`), then hidden.
4. Copying the security code is disabled. Screen capture is blocked where the operating system allows.
5. The reveal is logged (who, when, device) without the data.
6. Three failed OTP attempts lock the reveal for 1 hour.
7. Wassla servers, logs, analytics and the AI agents never receive the details.

## 8. Freeze, loss, termination

| Action | Who | Steps | Effect | Notification |
|---|---|---|---|---|
| Freeze | Owner | One tap, biometric | `FROZEN`; every authorization declined; pending authorizations may still settle | NT-C05 |
| Unfreeze | Owner | One tap, biometric | `ACTIVE` | NT-C05 |
| Lost or stolen (`BR-CRD-09`) | Owner | 1. Tap "Lost or stolen": freeze at once. 2. Tap "Replace": biometric and OTP. 3. Old card is `TERMINATED`; a new virtual card is issued at once with the same limits. | New card number; old pending authorizations still settle if legitimate | NT-C06 |
| Terminate | Owner | Confirm on screen with OTP | `TERMINATED`; limits no longer count | NT-C05 |
| Block | Ops or risk | Console action with reason | `BLOCKED` | NT-X01 (neutral wording) |
| Account closure | Owner | After zero balances | Card `TERMINATED` | NT-C05 |

Unauthorized transactions on a lost card are handled under the partner's card-scheme rules `[CONFIRM]`. The owner reports them through help (`C-05`) and Ops opens a case with the partner.

## 9. From card spend to ledger to bookkeeping

| Step | System | Result |
|---|---|---|
| 1 | Authorization approved | P-10a: money moves from `AVAILABLE` to `CARD HOLD` |
| 2 | Settlement received | P-10b: `CARD HOLD` is cleared and cash leaves the client account. If the settled amount is lower, the difference returns to `AVAILABLE`. |
| 3 | Event `card.spend.settled` is published (outbox) | Contains card ID, merchant, category group, amount, currency, settlement date |
| 4 | Books module consumes the event | Creates an expense entry automatically (`BR-CRD-08`) with evidence grade 3, source "card", merchant as counterparty |
| 5 | Category | Mapped from the merchant category group using the table in [10](./10-books-inventory-academy-growth.md). If unmapped: "Other expense". The seller can change the category from the fixed list only (`BR-AI-06`). |
| 6 | EUR card | The entry stores EUR and the TND equivalent at the partner rate of the settlement date |
| 7 | Merchant refund | P-10d, and a reversing bookkeeping entry linked to the original |
| 8 | Declined or expired authorization | No bookkeeping entry |

## 10. Failure cases

| Case | Behavior | Rules |
|---|---|---|
| Wassla decision service unavailable | Partner stand-in rule applies (assumed decline). Alert on-call. | `BR-AI-12` does not apply; card is not AI |
| Duplicate authorization request | Same decision returned; one hold only | `BR-SEC-08` |
| Clearing amount above authorization (tips, fuel) | Post the settled amount if `AVAILABLE` covers the difference. If not, take what is available, record the shortfall as a receivable (LA-121), freeze the card and withdrawals (F-2) | `BR-WAL-04`, `BR-CRD-21` |
| Clearing without any authorization (forced post) | Same as above | `BR-CRD-21` |
| Settlement for a terminated card | Post it normally | Section 8 |
| Partner webhook lost | Reconciler pulls the card transaction list and posts the missing items | `BR-WAL-10` |
| Daily reconciliation mismatch | Freeze F-1: all card authorizations declined for that currency | `BR-LED-06` |
| Balance sufficient at authorization, withdrawn before settlement | Impossible: the hold already removed the amount from `AVAILABLE` | `BR-CRD-02` |
| User lowers the limit below pending authorizations | Pending ones stay; new ones are declined | `BR-CRD-03` |
| KYC downgraded to L1 | Card becomes `BLOCKED`, balance stays | `BR-CRD-01` |
| Card expires | Partner renews or reissues `[CONFIRM]`; the app shows the new details through the secure widget | |
| Merchant in a blocked category | Decline MERCHANT_BLOCKED | `BR-CRD-07` |
| Foreign currency purchase | Partner converts and charges its fee; the ledger posts the amount in the card currency | `BR-CRD-10` |
| 3-D Secure not answered | Decline after 3 minutes | `BR-CRD-11` |
| Device lost | Owner freezes from the web or by calling Ops; device binding is revoked | `S-14` |

## 11. How it is simulated in the demo

Everything below is labelled "Simulation" on screen (`M-26`, `BR-DEM-01`, `BR-DEM-03`).

| Part | Demo behavior |
|---|---|
| Issuance | The sandbox partner "issues" a card in a few seconds. |
| Card details | The secure widget stub shows a clearly fake number and security code on a card image marked "SIMULATION". The number is not a real card number and cannot be used anywhere. |
| Merchant simulator | A demo console (in the Ops console or a demo page) lists fake merchants: a hosting service (allowed), a stationery shop (allowed), a fake casino (blocked category), and a high-value electronics shop (over limit). The operator picks a merchant and an amount and presses "Pay". |
| Authorization | The sandbox sends the authorization request to the real decision code, so every decline code can be demonstrated. |
| 3-D Secure | The real push and approval screen appears on the phone. |
| Settlement | The sandbox settles after one accelerated day (one minute) or when the operator jumps the clock (`BR-DEM-02`). |
| Refund and expiry | The operator can trigger a merchant refund and an authorization expiry. |
| Lost card | The replace flow works end to end and issues a second fake card. |
| Bookkeeping | After settlement an expense entry with grade 3 appears in Wassla Books, which can be shown next to the ledger lines. |
| Data | Synthetic users and merchants only. |

## 12. Acceptance checks

| # | Check |
|---|---|
| 1 | An L1 seller cannot request a card; an L2 seller can, with biometric and OTP |
| 2 | A €20 purchase makes a hold, then a settlement; `AVAILABLE` ends €20 lower; one grade-3 expense entry exists |
| 3 | A €350 purchase by an L2 seller is declined with LIMIT_TRANSACTION |
| 4 | A frozen card declines every authorization; unfreezing restores it |
| 5 | Replacing a card terminates the old and issues the new at once |
| 6 | Card details are never present in logs, database or API traces |
| 7 | A reconciliation mismatch declines new authorizations |
| 8 | Declined authorization produces NT-C04 and no ledger posting |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-CRD-11 | In-app 3-D Secure challenge times out and counts as refusal | 3 minutes | Standard short challenge window; testable |
| BR-CRD-12 | Card details stay visible in the partner widget | 60 seconds | Limits exposure (`BR-CRD-05`) |
| BR-CRD-13 | The monthly card counter adds settled spend and pending authorizations; merchant refunds do not reduce it | Rule | Conservative and simple |
| BR-CRD-14 | Card issuance requires a bound device with biometrics on, accepted card terms and no active freeze | Rule | Strengthens `BR-CRD-01` |
| BR-CRD-15 | Authorization decision answered within the partner's time limit (assumed 2 seconds) | 2 seconds | `[CONFIRM]` with the partner |
| BR-CRD-16 | User-chosen limits may go down to €10 per transaction | €10 | Gives control without allowing zero |
| BR-CRD-17 | Three refused or timed-out 3-D Secure challenges in 30 minutes block the card | 3 in 30 minutes | Card-testing and takeover defence |
| BR-CRD-18 | Merchant category groups map to bookkeeping categories as in file 10 | Table | `BR-CRD-08` needs a category |
| BR-CRD-19 | A downgrade below L2 blocks the card | Rule | Follows `BR-CRD-01` |
| BR-CRD-20 | Card reveal is locked for 1 hour after 3 failed OTP attempts | 3 attempts, 1 hour | Complements `BR-SEC-01` |
| BR-CRD-21 | A clearing above the authorization is posted up to the available balance; any shortfall becomes a receivable and freezes card and withdrawals | Rule | Keeps `BR-WAL-04` true |

## Open questions

1. **Authorization model.** Does the partner call Wassla for each authorization in real time (assumed), or does the partner decide by itself using a pre-funded balance? The second changes the ledger flow and the freeze behavior.
2. **Clearing and refund timing** and the authorization expiry period are set by the partner `[CONFIRM]`.
3. **Issuance and monthly card fees.** Are any charged to the user? If yes, add the posting P-10e and a fee rule.
4. **Foreign-currency spend.** How are partner spread and fees shown to the user (`BR-CRD-10`)?
5. **Unauthorized use liability.** Who bears fraudulent card spend, under which scheme rules `[CONFIRM]`?
6. **Card testing and age.** Is a minimum age check beyond KYC needed `[CONFIRM]`?
7. **Should a TND card exist at all** in the pilot, or only EUR, to reduce FX scope?
