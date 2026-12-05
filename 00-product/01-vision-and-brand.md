# Vision and Brand

## 1. Name: Wassla (وصلة)

**Pronunciation:** WAS-la. **Arabic:** وصلة. **Latin spelling:** Wassla.

**Why this name:**
- **Link and connection.** *Wasla* means a link or a connection. The product starts with a payment link that connects a seller in Tunisia to a buyer abroad.
- **Proof and receipt.** *Wasl* (وصل) is the everyday Tunisian word for a receipt or proof. The plan's Passport and trust grades are built from receipts and proof.
- **Short, easy for three markets.** It reads naturally in Arabic, French and English, so a Tunisian in Lyon, Milan or Berlin can say and spell it.
- **Broad enough** to cover payments, wallet, cards and bookkeeping. A name like "Guarantee" would lock the brand to escrow only.

**Replaces:** "Maâk" (معاك), the working name in the original plan.

**Runner-up names considered:**

| Name | Meaning | Why not first |
|---|---|---|
| Thiqa (ثقة) | Trust | Very generic; many financial brands already use it |
| Jisr (جسر) | Bridge | Strong idea, but widely used by unrelated companies |
| Dhamen (ضامن) | Guarantor | Describes only the escrow, and sounds close to the German word "Damen" in a target market |

> **Open action `[CONFIRM]`:** Wassla is a working name. Before public use, run a trademark search (Tunisia, EU), a domain and app-store handle check, and have a native speaker review the Arabic spelling and connotations. If a conflict appears, fall back to the runner-ups. Nothing in the architecture depends on the name; it lives in one brand config (see `02-architecture/03-mobile-architecture.md`).

**Product naming inside the app:**

| Plan name | New name |
|---|---|
| Maâk Direct | **Wassla Pay** (payment link with delivery guarantee) |
| Maâk Passport | **Wassla Passport** (activity record) |
| Maâk Business / Finance | **Wassla Books** (sales, stock, income and expenses) |
| Maâk Assistant | **Wassla Assistant** (darija voice and text agent) |
| Maâk Readiness | **Wassla Readiness** (the two scores) |
| New | **Wassla Wallet**, **Wassla Card** |

## 2. Tagline

| Language | Tagline | Note |
|---|---|---|
| English | **Sell abroad. Get paid, safely.** | Primary |
| French | **Vendez à l'international, encaissez en toute confiance.** | |
| Arabic (darija) | **بيع لبرّا، واقبض بأمان** | `[CONFIRM]` native review |

## 3. Vision and mission

**Vision:** every small Tunisian maker, farmer and freelancer can sell to the world as easily as selling next door, and has a financial identity that grows with every sale.

**Mission:** remove the two things that kill cross-border small sales: the buyer's fear of paying a stranger and the seller's difficulty getting paid. Then give the seller the everyday financial tools (wallet, card, books, an assistant that speaks darija) that banks and apps built for big companies never offered.

## 3b. Product pillars: Sell · Manage · Understand · Prove · Grow

From the earlier SmartBiz report ("Manage. Understand. Prove. Grow."), with payments added in front. Secondary line: **"Your work deserves an identity"** (خدمتك تستاهل هوية). Details in `05-smartbiz-coverage-matrix.md`.

| Pillar | Product | Promise |
|---|---|---|
| **Sell** | Wassla Pay, Wallet, Card, buyer–seller chat | Sell abroad and get paid, safely |
| **Manage** | Wassla Books | Know where your money goes |
| **Understand** | Wassla Assistant | Ask in darija, get answers from your own numbers |
| **Prove** | Wassla Passport and Readiness | Turn daily work into a record others can trust |
| **Grow** | Academy, Growth, Plus | Learn, plan, and move toward financing |

## 4. The problem in one story

Hamdi, an olive-oil producer in Kef, has excellent bottled oil. Claire, a buyer in Lyon, wants 5 liters for 80 euros. Claire will not pay first, because she does not know Hamdi. Hamdi will not ship first, because he fears not being paid. The sale dies.

Wassla gives both of them a reason to go ahead: Claire pays into a licensed bank's protected account, Hamdi ships, Claire confirms, and Hamdi is paid. If the oil never arrives, Claire is refunded.

## 5. Positioning

**For** small Tunisian sellers and the people abroad who want to buy from them, **Wassla** is a mobile financial app **that** makes cross-border sales safe, using a payment link with delivery protection, **unlike** payment gateways and money-transfer services, which move money but do not protect the buyer or help the seller in their own language.

**Competitive reality (from the plan):** gateways (Konnect, Paymee), wallets (Flouci, D17), transfer services (Western Union, Remitly) and management tools (Finco, Swiver) each cover a part. The plan found no Tunisian service combining "money held until delivery is confirmed" with seller tools in darija. This claim is a research finding to be re-checked in interviews, not a proven fact.

**What is genuinely different:**
1. **Delivery-protected payment** for small cross-border sales.
2. **Darija voice-first** tools for sellers with no technical background.
3. **A financial identity (Passport)** built from real, verified sales.

## 6. Personas

| Persona | Who | Goal | Fear | Key screens |
|---|---|---|---|---|
| **Hamdi** (seller) | Olive-oil and dates producer, Kef. Phone only, no website, no euro account. Speaks darija, some French. | Sell packaged goods abroad at a better price and get paid for sure | Not being paid; complicated paperwork; being scammed | Create link, order detail, wallet, assistant |
| **Claire** (buyer) | Tunisian-origin buyer in Lyon, pays by card | Buy from a real Tunisian producer she can trust | Paying and receiving nothing | Checkout page, tracking, confirm or report |
| **Fatma** (home craftswoman) | Seamstress in Sfax who sells dresses from home to neighbours, relatives and a few customers abroad. Phone only, speaks darija, keeps accounts in her head or a notebook. | Know what she earns and spends, price her work correctly, and one day show a bank that her business is real | Complicated tools; being unable to prove her activity | Assistant (voice entry), Books, Passport, Readiness |
| **Sami** (freelancer, later) | Tunisian freelancer billing foreign clients | Get paid by foreign clients safely | Delays, fees, rules | Invoice, wallet, card |
| **Inès** (ops agent) | Wassla operations team member | Review sellers, decide disputes fairly and fast | Wrong decisions, fraud | Ops console |
| **Partner bank analyst** | Compliance contact at the bank | See that rules and controls are clear | Regulatory exposure | Reports, audit log |

## 7. Product principles

1. **Trust is the product.** Every screen answers "where is the money, and who can touch it?"
2. **Show the money state in plain words.** Held, released, refunded. Never jargon.
3. **Darija first, not translated afterthought.** Voice and text in darija, French and English are equal citizens, with full right-to-left support.
4. **Two minutes to first link.** A new seller creates a payment link within a minute of speaking their first sentence.
5. **No surprises.** The buyer pays exactly the total shown. The seller sees the fee and exchange rate before money moves.
6. **Small limits first, trust grows.** New sellers start with low limits that rise with verified, clean sales.
7. **Honest simulation.** While a feature runs on a sandbox, a visible banner says so.
8. **AI proposes, humans decide.** Agents draft and explain. Money moves only after an explicit tap.
9. **Every action is explainable.** A score point, a fee, a dispute decision: each one shows its reason.
10. **Privacy by default.** Collect the minimum, share only with explicit consent, never sell data.

## 8. Tone of voice

| Do | Don't |
|---|---|
| Short, warm, concrete: "Your money is safe until Claire confirms." | Banking jargon: "escrow disbursement pending" |
| Address the seller with respect and plainness | Condescend or over-explain |
| Say what happens next | Leave the user guessing |
| Admit simulation clearly | Hide that something is a demo |

Darija is written in Arabic script with the natural spoken register. French and English are plain and direct. See `03-design/07-content-and-microcopy.md`.

## 9. What Wassla is and is not

| Wassla **is** | Wassla **is not** |
|---|---|
| A payment, wallet, card and bookkeeping app for small sellers | A bank or a lender |
| A front-end to a licensed partner that holds the money | A deposit-taker in its own name |
| A readiness indicator for financing | A credit score or a loan decision |
| A record of commercial activity | An official registry or a tax-evasion tool |
| A tool whose agents recommend and ask | A system where AI moves money alone |

## 10. Visual identity direction (for the designer)

The detailed system is in `03-design/02-design-system.md`. The brief:

- **Feeling:** trustworthy, warm, calm, local. Not a crypto look, not a cold bank look.
- **Palette direction:** deep ink or teal for trust, warm sand for surfaces, an olive or green for "released", amber for "held", red reserved for "dispute and error". Money states are always color- and icon-coded together.
- **Logo direction:** a simple mark suggesting two ends joined by a link or a curve (a bridge or a loop), built from the Arabic letter shapes of وصلة and the Latin "W". Must work as a 1-color app icon.
- **Imagery:** real products (oil bottles, dates, pottery, textiles), not stock fintech illustrations.
- **Motion:** quiet and meaningful. Movement shows state changes (held → released), never decoration.
