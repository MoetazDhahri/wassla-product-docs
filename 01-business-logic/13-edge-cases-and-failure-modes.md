# Edge Cases and Failure Modes

**Purpose:** list the cross-domain failures that the happy-path files do not cover, with how each is detected, what the system does automatically, what the user sees, how it recovers, and which rule or decision owns it.
**Owner:** P2 (Trust & Platform)
**Related:** [Rules catalog](./00-business-rules-catalog.md) · [Escrow and order lifecycle](./02-escrow-and-order-lifecycle.md) · [Fees, FX and limits](./03-fees-fx-and-limits.md) · [Wallet and ledger](./04-wallet-and-ledger-rules.md) · [Cards](./05-cards.md) · [Disputes, refunds and chargebacks](./06-disputes-refunds-and-chargebacks.md) · [KYC and risk](./07-kyc-risk-and-fraud.md) · [Books](./10-books-inventory-academy-growth.md) · [Notifications](./11-notifications-catalog.md) · [Payment link and checkout](./12-payment-link-and-checkout-rules.md) · [API and events](../02-architecture/05-api-and-events.md) · [Security and privacy](../02-architecture/08-security-and-privacy.md) · [Infrastructure and observability](../02-architecture/09-infrastructure-and-observability.md) · [Idempotency and outbox](../04-decisions/ADR-008-idempotency-and-outbox.md) · [Offline-first scope](../04-decisions/ADR-013-offline-first-scope.md)

---

> **Status:** behaviours marked `[v1]` follow an existing rule. Thresholds marked `[PROPOSED]` are starting values to tune. Where the partner's rule is unknown, the row says `[CONFIRM]` rather than inventing one.

## 1. Severity and response

| Severity | Definition | First response | Update cadence | Examples |
|---|---|---|---|---|
| **S1** | Money loss or duplication, data breach, full outage, release without proof | Immediate, all hands | Every 30 min | Ledger mismatch with real money, duplicate payout, card data leak |
| **S2** | A critical flow is broken for many users; money is safe but stuck | 1 hour | Every 2 hours | Checkout down, webhooks lost, release queue stuck |
| **S3** | A feature is degraded for some users; a workaround exists | Same day | Daily | AI down, notifications delayed, one carrier missing |
| **S4** | Cosmetic or single-user annoyance | Next working day | Weekly | Wrong icon, a single failed reminder |

Every S1 and S2 gets an incident owner, a timeline, and a postmortem within 5 working days. The Sandbox may use a lighter process, but the same failure catalogue applies.

## 2. Invariants that must survive every failure

| # | Invariant |
|---|---|
| I1 | Every ledger transaction balances to zero across its postings |
| I2 | `AVAILABLE` never goes negative; a hold is taken before a spend is approved |
| I3 | No release without buyer confirmation or a decision that names the rule and reason (`BR-ORD-08`) |
| I4 | One order event per state transition; events are immutable (`M-24`) |
| I5 | One idempotency key produces one effect, even under retry (`BR-SEC-08`) |
| I6 | Notifications are sent from the outbox after commit, never inside the money transaction |
| I7 | The partner's capture event, not a browser redirect, makes an order paid |
| I8 | A retry never creates a second fee, refund or payout |
| I9 | The seller's balance shown in the app is derived from postings, not from a cache |
| I10 | Every ops action on money or identity is audited |

If a failure would break an invariant, the system stops the affected action and raises an Ops case rather than guessing.

## 3. Partner and payment failures

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Partner timeout on capture | No response within the partner limit | Keep the attempt `PENDING`; do not create an order; reconciler polls | "We are checking your payment. Do not pay again." | Reconciler confirms or expires; Ops case if unresolved after 30 min | `BR-CHK-06`, `BR-ORD-02` |
| Capture succeeded but webhook lost | Reconciler finds a paid transaction with no order | Create the order from the reconciler, idempotently | Receipt email arrives late | Pull the missing item; audit the gap | `BR-WAL-10` |
| Duplicate webhook | Same partner event ID seen twice | Process once; return the same result | No duplicate message | Idempotency store | `BR-SEC-08` |
| Out-of-order webhooks | An earlier state arrives after a later one | Ignore the stale transition; keep the current state | Nothing contradictory | Event log keeps both with timestamps | `BR-ORD` state machine |
| Partner maintenance | Health check or error rate | Queue actions; show "Payments are temporarily unavailable. Nothing was charged." | Clear, no blame | Retry when healthy; Ops alert | `NT-A08` |
| Clearing above authorisation | Settled amount higher than held | Post up to available; shortfall becomes receivable; freeze card and withdrawals | Seller sees the shortfall in the wallet | Ops collects or offsets; card may be reissued | `BR-CRD-21` |
| Forced post with no authorisation | Clearing event with no matching auth | Post as above, flag the case | Same as above | Ops reviews with the partner | `BR-CRD-21` |
| Payout returned by bank | Partner returns a payout | Reverse the payout posting; keep the withdrawal failed; do not retry blindly | `NT-W05` with the reason and next step | Seller confirms RIB and retries | `BR-WAL` |
| Currency mismatch | Partner amount or currency differs from the order | Hold the posting; raise suspense; do not guess | Neutral "We are checking your payment." | Ops maps or refunds | `BR-LED` suspense |
| Partner statement late | Daily statement missing | Do not freeze automatically; flag and keep the last known state | Nothing unless a freeze is needed | Reconciler retries; Ops chases | `BR-WAL-10` |

## 4. Ledger and money failures

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Unbalanced posting attempt | Posting validation | Reject the whole transaction; nothing is written | Generic error, reference | Fix the posting rule; retry | I1 |
| Duplicate posting | Same idempotency key or reference | Return the first result | No visible change | Idempotency store | `BR-SEC-08` |
| Negative available balance | Invariant check before commit | Reject the spend; alert on-call | "Not enough balance" or the relevant decline | Fix the cause; no silent overdraft | I2 |
| Fee recomputed differently | Fee at capture vs release differs | Use the fee stored on the order; alert if the difference is real | Seller sees the stored fee | Ops corrects with an adjustment entry | `BR-FEE` |
| Refund paid twice | Same refund ID or partner reference | Second attempt refused; first stands | One refund message | Ops reverses the duplicate at the partner | `BR-RFN` |
| Conversion rounding drift | Sum of converted postings differs by 1 minor unit | Post the residual to the rounding account | No user-visible effect | Daily residual report | `BR-FX` |
| Suspense account not zero | Daily reconciliation | Freeze the affected currency for new risk; keep reads working | Wallet banner if the seller is affected | Ops resolves each item; no manual "plug" | `BR-LED-06` |
| Wallet frozen during payout | Freeze event vs payout in flight | Let the in-flight payout finish or be recalled per partner rule `[CONFIRM]` | `NT-W08` | Ops tracks the case; unfreeze after review | `BR-LED-09` |
| Chargeback receivable created | Chargeback lost | Debit receivable; if balance is short, record the debt and limit withdrawals | `NT-R06`, `NT-R07` | Seller tops up or Ops agrees a plan | `BR-CHB-03` |
| Rounding in TND | Millimes vs cents | Never convert by float; use integer minor units and the quoted rate | Rate and source shown | Re-quote if the quote expired | `BR-FX-04` |

## 5. Orders and timers

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Timer fires late | Periodic reconciler compares due timers | Run the transition with the current guard; do not blindly apply | Message may arrive late but consistent | Timer lag alert; rerun | `BR-ORD` timers |
| Clock jump in sandbox | Accelerated clock control | Timers run in order; no negative durations | Sandbox note | Reset clock and replay scenario | `BR-DEM-02` |
| Confirm and dispute race | Two requests at once | First valid transition wins; the other gets a conflict | One action succeeds, the other explains | Refresh to the current state | `BR-ORD-04` |
| Cancel and ship race | Buyer cancels while seller ships | State guard decides; if shipped first, cancel is refused | Clear reason | Dispute path if the parcel is unwanted | `BR-ORD-03` |
| Late capture after auto-cancel | Capture arrives after cancellation | Do not reopen silently; refund or hold for Ops | Neutral message and refund | Ops reconciles with the buyer | `BR-ORD-02` |
| Order stuck in `CONFIRMED` | Age over 15 min | Release retry; alert | "Your money is on the way" only if true | Ops runbook; post manually with audit | `NT-A02` |
| 45-day cap reached | Age over 45 days | Release per `BR-ORD-07` or escalate to manual review | Neutral explanation | Ops decides with the decision table | `BR-ORD-07` |
| No delivery signal at day 21 | Timer | Ask both parties; open manual review if still unresolved at day 26 | `NT-O18`/`NT-O19`, then `NT-O20`/`NT-O21` | Ops reviews tracking and messages | `BR-ORD-05` |
| Link expires with a pending payment | Expiry vs attempt state | Let the attempt finish or expire per partner; no new attempt | BY-08 or the existing attempt | Reconciler settles | `BR-ORD-01` |
| Stock oversell | Two payments on quantity 1 | First paid order wins; second refused or refunded | Out of stock | Refund the loser; seller adjusts stock | `BR-ORD-13` |

## 6. Link and checkout

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Link edited during payment | Version check | Refuse the edit or the stale payment | "The offer changed. Review the new total." | Restart the attempt | `BR-CHK-05` |
| Buyer refreshes after paying | Idempotency key | Return the same order | Receipt, not a second charge | Private link email | `BR-CHK-03` |
| Payment succeeds, page closed | Webhook/reconciler | Create the order; send email | Email receipt | Email link | `BR-CHK-06` |
| Email typo | Bounce after payment | Order exists; Ops can correct the delivery email with the buyer's proof | Seller still sees the order | Ops edits contact with audit | `BR-CHK-08` |
| Private link leaked | Access from an unusual context | Token still scoped to one order; no money action | Read-only order | Re-send a new token; old one can be revoked | `BR-CHK-08` |
| Buyer pays twice from two tabs | Duplicate attempt detection | One order; second refused or refunded | One receipt, one refund if charged | Partner duplicate rule `[CONFIRM]` | `BR-CHK-03` |
| Link disabled with open orders | Ops action | New payments blocked; open orders continue | Buyer can still track | Honour or refund per reason | `BR-CHK-11` |
| Checkout blocked for risk | Risk verdict | Neutral block; no reason leaked | `NT-D14` | Buyer contacts support | `BR-NTF-10` |

## 7. KYC, limits and risk

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| KYC provider down | Timeout or error | Queue the check; manual review path stays open | "We are checking your file" | Retry; Ops reviews | `BR-AI-12` |
| Duplicate identity | Same ID hash on two accounts | Block the second; open a risk case | Neutral review message | Ops investigates | `BR-KYC` |
| Reused selfie or document | Image hash match | Flag, do not auto-reject | Neutral | Ops review | `BR-KYC` |
| Level downgrade mid-order | KYC state change | Open orders continue; new links limited | Clear message | Re-verify | `BR-CRD-19` |
| 80% limit reached | CP-2/CP-8 | Allow; warn the seller | `NT-LM01` | Seller verifies or waits | `BR-LIM` |
| 100% limit reached | CP-2 | Block new checkout | Neutral buyer message; `NT-LM02` seller | Limit resets or level rises | `BR-LIM` |
| Review backlog over SLA | Queue age | Escalate reviewer → lead → Admin | Seller sees the delay in words | Staff the queue | `NT-A05` |
| Sanctions provider down | Timeout | Hold the case; do not auto-approve | "We are checking" | Ops manual screening | `[CONFIRM]` |

## 8. Wallet and cards

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Withdrawal to a closed RIB | Partner rejection | Reverse the payout; keep the money | `NT-W05` | Update RIB and retry | `BR-WAL` |
| RIB changed then challenged | OTP + step-up | Cool-down before the first payout to a new RIB `[CONFIRM]` | Explanation | Ops unlocks after review | `BR-SEC-11` |
| Reconciliation freeze during payout | Freeze flag | Stop new payouts; in-flight per partner | `NT-W08` | Ops resolves | `BR-LED-09` |
| Card authorisation timeout | Partner limit | Stand-in decline `[CONFIRM]` | "Payment refused for security" or neutral | Retry | `BR-CRD-15` |
| 3-D Secure push lost | No open within 3 min | Timeout counts as refusal; SMS fallback where enabled | Retry or use SMS | Seller approves on the next attempt | `BR-CRD-11` |
| Card spend above limit | Authorisation check | Decline `LIMIT_TRANSACTION` or `LIMIT_MONTH` | Specific decline message | Lower/raise limit | `BR-CRD-03` |
| Card expired | Partner event | Show the new details through the secure widget `[CONFIRM]` | New expiry | No user action if auto-renewed | `BR-CRD-05` |
| Card testing pattern | Several declines in 30 min | Block the card; alert | `NT-X01` neutral | Ops verifies identity | `BR-CRD-17` |
| Reveal OTP failed 3 times | Counter | Lock reveal for 1 hour | "Try again later" | Wait or support | `BR-CRD-20` |
| Card details in a log | Log scan or review | S1: purge, rotate, notify compliance | No user message until assessed | Incident response | `BR-CRD-05` |

## 9. Disputes, refunds and chargebacks

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Evidence upload fails | Storage error | Keep the local file; ask to retry | "Your photo is saved. Send again." | Retry upload | `BR-DSP` |
| Seller misses the 72-hour reply | Timer | Move to Ops review with the evidence available | Seller loses the chance to add evidence; told in words | Ops decides | `BR-DSP-02` |
| Decision after the 5-day target | Queue age | Escalate; do not auto-decide | Deadline shown in words | Staff the queue | `NT-A06` |
| Appeal by the same reviewer | Assignment check | Block; require a different reviewer | Internal only | Reassign | `BR-DSP-04` |
| Chargeback during a dispute | Partner event | Freeze release; open a chargeback case; link both | Neutral message | Ops coordinates | `BR-CHB` |
| Refund after release | Buyer asks late | Explain the card-bank route; open a case if fraud | Clear next step | Card scheme process | `BR-CHB` |
| Duplicate refund request | Same refund reference | Refuse second; first stands | One refund message | Ops reverses if truly duplicated | `BR-RFN` |
| Dispute decision conflicts with ledger | Posting validation | Block execution; alert | "We are checking" | Ops fixes the posting | I1 |

## 10. Chat

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Polling gap | Cursor behind | Fetch the missing range in order | Messages appear late, ordered | Cursor repair | `BR-CHT` |
| Duplicate message | Client message ID | Store once | One bubble | Idempotency | `BR-SEC-08` |
| Payment request outside the link | Keyword and context check | Flag the message; warn the buyer; offer the safe reply | Warning banner | Seller edits or sends a link | `BR-CHT` |
| Abuse report | Buyer or seller report | Hide the thread from the reporter; open an Ops case | Confirmation | Ops reviews; may restrict messaging | `BR-CHT` |
| Thread mismatch | Buyer token vs order | Deny access | "This conversation is not available" | Re-issue token | `BR-CHT` |
| Chat retention purge | Scheduled job | Delete or anonymise per policy | Notice before deletion | Export where available | `BR-CON` |
| AI helper down | Timeout | Draft button disabled with a reason | "You can write the reply yourself." | Manual reply | `BR-AI-12` |

## 11. Books, AI and offline

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Offline entry conflict | Two versions on sync | Keep both; show a conflict card | "Two versions. Which is right?" | Seller chooses; audit | ADR-013 |
| Duplicate offline sync | Client-generated ID | One entry | No duplicate | Idempotency | `BR-SEC-08` |
| Model down | Timeout or error | Manual path available | "The assistant is resting." | Retry later | `BR-AI-12` |
| Model returns a bad parse | Validation | Ask again; after two failures, manual form | Clarifying question | Manual | `BR-AI-01` |
| Prompt injection in a product name | Content check | Treat as data; log; continue | No visible effect | Security review if repeated | `BR-AI-15` |
| Stock goes negative | Movement validation | Block; ask for adjustment | "Check your stock" | Adjust with a reason | `BR-BKS-12` |
| Attachment malware | Scan | Quarantine; refuse the file | "This file cannot be used." | Upload a clean file | `BR-DOC` |
| Linked account sync duplicates | Provider transaction ID | Merge or ask | One row | Idempotency | `BR-LNK-05` |

## 12. Notifications

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Push token invalid | Provider response | Remove token; mark notifications off | Settings shows the state | Re-enable | `BR-NTF` |
| SMS undelivered | Provider receipt | Try the next channel if critical | Maybe only in-app | Ops checks the number | `BR-NTF-03` |
| WhatsApp template rejected | Provider error | Fall back to SMS or email | No broken message | Ops fixes the template | `BR-NTF-08` |
| Email bounce | Provider response | Mark the address; open an Ops task | Seller or buyer sees no email | Correct the address | `BR-NTF` |
| Duplicate send | Dedupe key | Suppress the second | One message | Audit | `BR-NTF-05` |
| Quiet hours conflict | Time check | Hold informational; critical bypasses | Delivered at 08:00 | None needed | `BR-NTF-04` |
| Wrong language | Locale field missing | Fall back to French, then English; never send an empty template | Readable message | Fix the locale | `BR-NTF-08` |

## 13. Security and privacy

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Device stolen | User reports or new-device alert | Revoke sessions; freeze sensitive actions | `NT-X03` | Re-verify identity | `BR-SEC` |
| Token theft | Anomaly or replay | Revoke the token family; step up | "Sign in again" | Re-authentication | `BR-SEC` |
| Webhook replay | Signature and timestamp | Reject; alert | No effect | Rotate the secret if needed | `BR-SEC` |
| Secret in the repo | Secret scan | Block the merge; rotate `[v1]` | Internal only | Rotate and audit | `BR-SEC` |
| Data export request | DSAR workflow | Assemble the user's data; exclude other people's data | Export link | Deliver within the legal period `[CONFIRM]` | `BR-CON` |
| Erasure vs ledger | Legal hold check | Keep the financial record; erase or anonymise the rest | Explanation | Document the lawful basis | `BR-CON` |
| Insider access to KYC | Audit review | Alert; restrict | No user message until assessed | Incident process | `BR-SEC` |
| Card data in a trace | Trace scan | S1 purge and rotate | No message until assessed | Incident process | `BR-CRD-05` |

## 14. Infrastructure and data

| Case | Detection | Automatic behaviour | User sees | Recovery | Rule |
|---|---|---|---|---|---|
| Database failover | Health check | Reconnect; in-flight transactions retry once | Brief "Try again" | Failover completes | `BR-INF` |
| Redis loss | Connection error | Rebuild queues from the outbox and the DB | Slight delay | Restore cache; no money loss | `BR-INF` |
| Object storage outage | Upload error | Keep files locally; queue uploads | "Saved, will upload" | Retry | ADR-013 |
| Region outage | Health checks | Serve read-only if possible; payment paused | Banner | DR plan, RTO 4 h | `BR-INF` |
| Backup restore needed | Incident | Restore to the last good point; replay the outbox | Downtime | Drill quarterly | `BR-INF` |
| Clock drift | NTP check | Correct; timers re-evaluated | No visible effect | Recompute due timers | `BR-INF` |
| Deploy regression | Error rate after deploy | Roll back to the previous image | Brief error | Postmortem | `BR-INF` |
| Sandbox reset mid-demo | Control action | Reset data and clock; audit | Demo restarts | Re-run the scenario | `BR-DEM` |

## 15. Demo-specific failures

| Case | Detection | Behaviour | Recovery |
|---|---|---|---|
| Accelerated clock does not fire a timer | Timer lag in sandbox | Use the control panel to advance again; the reconciler runs the guard | Reset and replay |
| Notification arrives after the slide moved on | Timing | Narrator ignores it; it stays in the notification centre | Continue; it is evidence, not a failure |
| QR does not scan | Camera | Use the short link typed on the buyer laptop | Pre-loaded buyer tab |
| Network drops | Health check | Switch to the backup video of the same build | Explain the fallback honestly |
| Partner sandbox down | Error rate | Play the recorded partner response? No: switch to the backup video and say so | Do not fake a live success |

The demo never pretends a simulated partner is a real bank. The simulation banner and the honest-claims checklist are part of the failure plan.

## 16. Degraded modes

| Dependency down | What still works | What stops | User message |
|---|---|---|---|
| Partner capture | Browsing, drafts, wallet reads, books reads | New payments, refunds | "Payments are temporarily unavailable. Nothing was charged." |
| AI model | Manual forms, all money actions | Assistant, voice parse, helper drafts | "The assistant is resting. You can still add entries in Books." |
| Push provider | In-app centre, email, SMS | Push | Nothing unless a deadline is near |
| Email provider | In-app for sellers | Buyer receipts | Ops retries; buyer support |
| Redis | DB reads, writes via fallback if built | Fast queues, some rate limits | Slight delay |
| Object storage | Text entries, orders | Photo uploads, evidence | "Saved, will upload when the connection returns." |
| Risk provider | Rules that do not need it | Some risk verdicts | Manual review queue |

## 17. Failure injection tests

| # | Test |
|---|---|
| 1 | Drop the partner webhook after capture; the reconciler creates exactly one order |
| 2 | Send the same webhook twice; one order, one receipt |
| 3 | Deliver a `shipped` event before `held`; the state machine refuses the stale move |
| 4 | Kill Redis during checkout; no duplicate order and no lost payment |
| 5 | Advance the clock past the ship deadline; auto-cancel and refund happen once |
| 6 | Make the AI time out; the manual path completes the same task |
| 7 | Fill the disk holding the outbox; when it recovers, messages are sent once |
| 8 | Restore a backup into a clean environment; reconciliation matches the source |
| 9 | Force a duplicate refund; only one leaves the ledger |
| 10 | Inject a prompt instruction in a product name; no tool call follows it |
| 11 | Replay a webhook outside the timestamp window; rejected |
| 12 | Disable push and email; critical in-app records still exist |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-EDG-01 | Every failure is classified S1–S4 with the response targets in section 1 | Table | Makes incident handling consistent |
| BR-EDG-02 | If an action would break a money invariant, stop and open an Ops case instead of guessing | Rule | Protects the ledger |
| BR-EDG-03 | A payment result is unknown until the partner capture event, never from the return URL | Rule | Prevents fake paid states |
| BR-EDG-04 | The reconciler is the recovery path for lost webhooks and stuck timers, and it is idempotent | Rule | Single recovery mechanism |
| BR-EDG-05 | Degraded modes in section 16 are tested before pilot | Rule | Predictable behaviour under failure |
| BR-EDG-06 | The demo never fakes a live partner success; it switches to a recorded backup and says so | Rule | Honest claims |

## Open questions

1. What is the partner's stand-in rule on an authorisation timeout: decline, or approve up to a floor `[CONFIRM]`?
2. How long does the partner keep a payment attempt open, and when is a late capture impossible rather than just unlikely?
3. Does the reconciler create orders from a statement, or only from a transaction API? This decides the recovery latency.
4. Who is on call during the pilot, and what is the escalation number for the partner?
5. Is a quarterly restore drill enough, or does the pilot need a monthly one?
6. What is the maximum acceptable downtime for checkout during launch: zero, or a published maintenance window?
7. Should the App show a global "degraded" banner when a non-critical dependency is down, or only when the user's current action is affected?
8. Do we keep an incident log in the Ops console, or only in the external status page and postmortems?
