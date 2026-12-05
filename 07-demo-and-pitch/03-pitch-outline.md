# Pitch Outline

**Purpose:** give a beat-by-beat outline of the pitch that matches the demo, separates what is built from what is simulated, keeps every claim defensible, and ends with a specific ask.
**Owner:** P3 (Experience)
**Related:** [Vision and brand](../00-product/01-vision-and-brand.md) · [MoSCoW scope](../00-product/02-moscow-scope.md) · [Team and work split](../00-product/03-team-and-work-split.md) · [Roadmap and phases](../00-product/04-roadmap-and-phases.md) · [Demo script](01-demo-script.md) · [Acceptance tests](02-acceptance-tests.md) · [Risk register](../05-risk-compliance/02-risk-register.md) · [Regulatory checklist](../05-risk-compliance/01-regulatory-and-legal-checklist.md) · [Simulation transparency](../04-decisions/ADR-020-simulation-transparency.md)

---

> **Status:** the outline is `[PROPOSED]`. Numbers that are not measured are labelled as hypotheses or omitted. The **honest-claims checklist** in section 4 is mandatory: acceptance test row 1 requires every cut feature to be listed as not built, and the pitch must name it.

## 1. Format and timing

| Format | Length | Use |
|---|---|---|
| Combined pitch and demo | 6 minutes | Default: 3 minutes of pitch, 3 minutes of demo |
| Pitch only | 3 minutes | When the demo runs separately |
| Demo only | 3 minutes | When the pitch runs separately |
| Q&A | 3 to 5 minutes | After either format |

Hard rules: the demo is live on a real phone; a backup video from the same build is ready; nobody reads a slide; the timer is visible to the speaker, not the audience.

## 2. Narrative arc

| Beat | Time | Message | Proof |
|---|---|---|---|
| 1. Hook | 0:00–0:25 | Hamdi has buyers in Lyon, but getting paid across the border is slow, expensive and built on trust | One sentence and one photo, not a market lecture |
| 2. Problem | 0:25–0:55 | Three failures: no simple way to get paid, no protection for the buyer, no record the seller can use | The three failures map to the three product surfaces |
| 3. Why now | 0:55–1:15 | Mobile payments, cheap translation and AI voice make a Darija-first product possible for the first time | One or two verifiable shifts, no hype |
| 4. Solution | 1:15–1:55 | A payment link, money held by a partner bank, release after delivery, a wallet, books and a Passport | The demo is the proof |
| 5. Demo | 1:55–4:55 | Hamdi creates a link, Claire pays, the money is held, the parcel arrives, Hamdi is paid | Live, with the simulation banner visible |
| 6. Wedge and model | 4:55–5:20 | Start with food and crafts producers selling to France; 4% per order, seller pays | Unit economics with a worked example |
| 7. Evidence | 5:20–5:40 | What we validated, what we have not; the pilot plan | Interviews and pilot design, no fake traction |
| 8. Ask | 5:40–6:00 | Partner bank, 10 pilot producers, legal support, and the next milestone | A specific ask with a named owner |

## 3. Slide list

| # | Slide | One message | Visual | Source |
|---|---|---|---|---|
| 1 | Title | Wassla: get paid from abroad, without losing trust | Product name, one-line promise, team names | Vision |
| 2 | Hamdi | A real seller, a real buyer, a real gap | Photo and a two-line story | Demo script |
| 3 | The gap | Payment, protection and records are three separate problems | Three icons, one line each | Problem section |
| 4 | Why now | The tools finally exist to serve a Darija-first seller | Three shifts, dated | Research |
| 5 | The product | Link, escrow, wallet, books, Passport | One clean product diagram | System overview |
| 6 | The flow | Pay, hold, ship, confirm, release | Five-step strip | Escrow file |
| 7 | Demo cue | Watch one order end to end | Screenshot of the link and the buyer page | Demo script |
| 8 | Business model | 4% of the order, paid by the seller; €1 minimum | €80 example: €3.20 fee, €76.80 net | Fees file |
| 9 | Who first | Food and crafts producers selling to France | Map or segment card | Roadmap |
| 10 | Evidence | What we validated and what is next | Interview counts and pilot plan | Validation section |
| 11 | Competition | Existing rails are not built for this seller and this trust gap | Two-by-two or category table | Competition section |
| 12 | Ask | Partner, pilot cohort, legal review, next milestone | Four concrete asks | Ask section |
| 13 | Close | The money arrives when the parcel does | The promise, no new claim | Vision |

Thirteen slides is the maximum. Any slide that does not carry one of these messages is cut.

## 4. Honest-claims checklist (mandatory)

Every capability named on stage is typed in this table before the pitch. The table is updated after every scope cut. If a claim is not in the table, it is not said.

| Claim | Type | Evidence / limit | Owner |
|---|---|---|---|
| Seller creates a payment link and shares it | Built | Demo, SC-11/SC-12 | P3 |
| Buyer pays by card without an account | Built in sandbox | Partner sandbox, simulated bank | P1 |
| Money is held and released after delivery confirmation | Built in sandbox | Ledger and state machine; no real funds | P1 |
| Wallet shows available and held balances | Built in sandbox | Demo | P1 |
| Books records a released order and a card spend | Built in sandbox | Demo | P4 |
| Assistant creates a link and records a sale by voice or text | Built in sandbox | Demo; Darija strings pending review | P4 |
| Shipping proof with two photos | Built | Demo | P2 |
| A minimal dispute goes to an Ops decision | Built in sandbox | Demo; decision table | P2 |
| Ops console with queues, audit and simulation controls | Built for demo | Not a production back office | P2 |
| Virtual card | Not built / simulated | Could feature; fake number in the sandbox | P1 |
| Passport PDF | Preview or built | Depends on the final cut; say which | P4 |
| Scores | Not built or preview | Could feature | P4 |
| Real bank integration | Simulated | Partner sandbox only | P1 |
| Real money movement | Not built | No production; simulation only | P1 |
| Regulatory approval | Not obtained | Checklist open | P2 |
| WhatsApp and SMS delivery | Partly built or simulated | Provider approval pending | P4 |
| AI dispute decision | Not built | AI recommends only; Ops decides | P2 |
| Marketplace discovery | Not built | Links and chat only | P3 |
| Insurance or chargeback guarantee | Not offered | Do not claim | P2 |

Rules:

1. "Simulated" is said out loud during the demo, not only shown in the banner.
2. A "preview" is called a preview; it is never shown as a working flow.
3. A feature that was cut is named as not built, even if a slide was designed for it.
4. The table is reviewed by the whole team before the pitch and after every scope change.
5. Acceptance test row 1 depends on this table being complete.

## 5. Claims we may and may not make

| May say | May not say |
|---|---|
| "Money is held by our partner bank and released after delivery confirmation" (sandbox: "simulated partner") | "Your money is guaranteed", "insured", "risk-free" |
| "We are building with a partner bank" | "We are a bank", "we are licensed", "we are regulated" |
| "4% per order, minimum €1, paid by the seller" | "Free", "no fees", "cheapest" |
| "The AI recommends; a human decides" | "The AI decides disputes", "fully automated trust" |
| "Books helps you keep records" | "We replace your accountant", "tax compliant" |
| "This is a demo on synthetic data" | "We are live", "we have customers" (unless true and counted) |
| "We validated with X interviews" (only if X is real and dated) | An invented number, a projected number presented as a result |
| "Readiness indicator, not a financing decision" | "We unlock loans", "we guarantee financing" |

## 6. Numbers to quote, with sources

| Number | Value | Source | How to say it |
|---|---|---|---|
| Platform fee | 4% of the order total, minimum €1.00, seller pays | `BR-FEE-01`…`BR-FEE-04` | "Four percent, one euro minimum, paid by the seller" |
| Worked example | €80 order → €3.20 fee → €76.80 net | Fee file | Say the three numbers, not a percentage alone |
| Link expiry | 7 days default | `BR-ORD-01` | "A link lives a week by default" |
| Shipping deadline | 5 days to ship, 10 to auto-cancel | `BR-ORD-03` | "The seller has five days to ship" |
| Confirmation window | 5 days | `BR-ORD-04` | "The buyer has five days to confirm or report a problem" |
| Dispute decision target | 5 working days | `BR-DSP-03` | "A human decides within five working days" |
| Max hold | 45 days | `BR-ORD-07` | "Money is never held longer than 45 days" |
| Buyer countries | France, Italy, Germany | `BR-ORD-12` | "Three countries at launch" |
| Validation | 20 producer interviews, 15 buyer interviews, 10-producer pilot | Roadmap | Only if the interviews actually happened |

Do not quote a total addressable market, a growth rate or a revenue projection without a cited source and a stated method. If the number is a hypothesis, say "we estimate" and give the assumption.

## 7. Market and wedge

The pitch does not need a giant market number; it needs a credible first wedge.

1. **Who first:** Tunisian food and crafts producers who already sell to France, Italy or Germany through social media and informal transfers.
2. **Why them:** they have demand, they lack a trusted payment rail and a record, and they are reachable through producer networks.
3. **How we reach them:** producer cooperatives, sector associations, WhatsApp groups, and the first 10 pilot producers.
4. **How we expand:** freelancers and services, then family remittances, then more countries, in that order (roadmap).
5. **What we do not claim:** a marketplace, a bank, a lender, or a replacement for accounting.

If a market size is shown, label it: "estimate, method in the appendix", with the sources and the assumptions. A judge can ask; the speaker must be able to answer.

## 8. Business model

| Stream | v1 | Later `[PROPOSED]` |
|---|---|---|
| Platform fee | 4% per order, minimum €1.00, seller pays | Same, reviewed against partner cost |
| FX spread | Partner sets it; Wassla may share `[CONFIRM]` | Disclosed separately |
| Books Plus | Not in v1 | Subscription for higher limits and reports |
| Cards | Not in v1 | Partner fee share `[CONFIRM]` |
| Passport | Free for the seller | Partner-paid verification `[CONFIRM]` |

The unit economics slide shows the €80 example and the partner cost per order. If the cost is unknown, say "we are measuring it in the pilot"; do not present a margin as fact.

## 9. Competition

| Alternative | What it does well | Why it is not enough for Hamdi |
|---|---|---|
| Bank transfer | Familiar, trusted | Slow, expensive, no delivery protection, no record |
| Informal transfer | Fast, social | No protection, no receipt, no bookkeeping |
| Global payment links | Easy to create | Not built for Tunisian sellers, no escrow, no Darija, no local payout |
| Marketplaces | Demand and trust | High fees, loss of the seller's brand and customer relationship |
| Local accounting apps | Records | No cross-border payment, no escrow, no buyer checkout |

The framing: "We are not a marketplace and not a bank. We are the trust layer between a Tunisian seller and a foreign buyer." Do not say "we have no competitors".

## 10. Validation and traction

| Evidence | Status | What it proves |
|---|---|---|
| 20 producer interviews | Planned or done; say which | The problem is real and the language is right |
| 15 buyer interviews | Planned or done | Buyers will pay through a link |
| 10-producer pilot | Planned | Repeat use and operational load |
| Demo run three times clean | Required | The product works end to end |
| 5 design partners | Only if signed | A concrete commitment |

Never present a plan as traction. "We interviewed 20 producers, 14 said they would try it" is evidence; "we will have 1,000 sellers" is not.

## 11. Team

| Role | Person | What they own | Gap |
|---|---|---|---|
| P1 Money | Name | Ledger, escrow, fees, wallet, partner | Depth in card scheme rules |
| P2 Trust | Name | KYC, risk, disputes, security, ops | Legal and compliance time |
| P3 Experience | Name | Mobile, checkout, design, i18n | Native Darija review |
| P4 Intelligence | Name | Books, AI, scores, Passport, growth | Data science time |
| Advisors | Names or "to confirm" | Bank, legal, sector | Need a named fintech lawyer |

If a role is unfilled, say so; do not imply a team that is not there.

## 12. The ask

1. **Partner bank:** a pilot agreement, sandbox access, and a named contact for clearing, payouts and chargebacks.
2. **Pilot cohort:** introductions to 10 food or crafts producers selling to France.
3. **Legal:** a fintech lawyer for the payment, escrow and data questions, and a review of the consumer terms.
4. **Resources:** the amount needed to reach the pilot gate, with a one-line use of funds.
5. **Next milestone:** a dated, verifiable outcome, not "growth".

The ask is specific, sized and owned. If the pitch is for a prize rather than investment, the "resources" line becomes the pilot budget and the milestone.

## 13. Q&A preparation

| Likely question | Short answer | Evidence |
|---|---|---|
| Why won't a bank build this? | Banks do not serve this seller with a Darija-first link and books; we partner rather than compete | Partner model |
| What stops a competitor copying you? | Trust, local operations, the partner relationship and the seller record compound; the link alone is copyable | Honest moat |
| How do you make money? | 4% per order, seller pays, minimum €1 | Fee example |
| What if the buyer lies? | Delivery proof, a 5-day window, a human decision and card-scheme rules | Dispute file |
| What if the seller lies? | Shipping proof, tracking, buyer confirmation, manual review before release | Escrow file |
| Are you regulated? | Not yet; the legal characterisation is open and a partner bank holds the funds | Regulatory checklist |
| What about data protection? | Minimisation, EU residency by default, field-level encryption, no sale of data | Security file |
| What does the AI decide? | Nothing; it drafts, summarises and recommends; humans and rules decide | AI behaviour |
| How big is the market? | State the method and the source, or say "we are validating the wedge first" | Market section |
| What is the biggest risk? | Partner integration and legal clarity; both are gated before the pilot | Risk register |
| What have you actually built? | Read the honest-claims checklist | Section 4 |

## 14. Delivery notes

- Speak in the language of the audience; keep the product terms in the seller's language during the demo.
- Rehearse with the timer; cut words, not evidence.
- The demo starts from a clean state and a charged phone; the backup video is one click away.
- Do not read the slides; the slides carry the proof, the speaker carries the story.
- Leave the simulation banner visible and say the word "simulated" at least once.
- End on the promise, not on a feature list.

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-PIT-01 | The honest-claims checklist is complete and reviewed before every pitch | Rule | Required by acceptance row 1 |
| BR-PIT-02 | No market size, growth rate or revenue projection is shown without a cited source and a stated method | Rule | Defensible claims |
| BR-PIT-03 | Simulated capabilities are named as simulated on stage | Rule | Matches `BR-DEM-01` and `BR-DEM-03` |
| BR-PIT-04 | The demo runs on a real phone from a frozen build, with a backup video from the same build | Rule | Matches acceptance row 1 |
| BR-PIT-05 | The ask names a partner, a pilot cohort, a legal owner and a next milestone | Rule | Specific close |

## Open questions

1. Is the pitch 3 minutes or 6 minutes with the demo, and does the event count Q&A separately?
2. Which numbers have actually been validated by the time of the pitch: interviews, design partners, pilot commitments?
3. Is a market size slide required by the format, or can the wedge carry the pitch without one?
4. Who delivers the demo, and who answers the technical questions?
5. Is the Passport included in the demo or named as a preview? This changes the honest-claims table.
6. Are the Darija strings reviewed before the pitch, or does the demo show English and French only?
7. Is the ask a prize, a pilot, an investment, or all three? The close must match the room.
8. Does the backup video show the same result as the live demo, or a shorter cut? If shorter, say so.
