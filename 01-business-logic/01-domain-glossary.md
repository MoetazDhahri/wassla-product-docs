# Domain Glossary and Entity Overview

Plain definitions of every term used in Wassla. When two people use a word differently, this file wins.

## People and roles

| Term | Meaning |
|---|---|
| **Seller** | A Tunisian producer, artisan, or freelancer with a Wassla account who sells to people abroad. Has a wallet. |
| **Buyer** | A person abroad who pays through a payment link. Needs no account. Identified by email and delivery address on each order. |
| **Ops** | The Wassla operations team. Reviews sellers and decides disputes with the Ops console. |
| **Partner** | The licensed bank or payment institution that holds the money, processes card payments, makes payouts, and issues cards. |
| **Admin** | A technical or compliance user with elevated access to configuration and audit data. |

## Money terms

| Term | Meaning |
|---|---|
| **Payment link** | A shareable link or QR code created by a seller for a specific product, price and shipping cost. |
| **Order** | What is created when a buyer pays through a link. Has a lifecycle (states and timers). |
| **Escrow / held funds** | Money paid by the buyer that is protected at the partner and not yet available to the seller. In the app: "held". |
| **Release** | The step that moves held money to the seller, after delivery is confirmed. |
| **Auto-release** | Release triggered by the clock when the buyer does not respond within the confirmation window. |
| **Refund** | Money returned to the buyer, full or partial. |
| **Payout / withdrawal** | Money sent from the seller's wallet to their own bank account (RIB). |
| **Wallet** | The seller's balance view in Wassla. Funds are held by the partner in segregated accounts. Has `HELD`, `AVAILABLE`, `PENDING_OUT` sub-balances per currency. |
| **Sub-balance** | A named part of the wallet. `HELD` = escrowed for open orders. `AVAILABLE` = free to withdraw or spend. `PENDING_OUT` = being paid out. |
| **Fee** | Wassla's commission on an order (4% for goods), taken from the seller at release. |
| **Chargeback** | A dispute raised by the buyer through their own card bank, possibly after release. |
| **Reserve** | A part of the seller's money the partner may require to be held against chargebacks. |
| **Card (virtual)** | A debit card issued by the partner under the Wassla brand, spending from `AVAILABLE`. |
| **RIB** | Tunisian bank account identifier ("relevé d'identité bancaire"). |
| **Minor units** | The smallest money unit: cents for EUR, millimes for TND. All money is stored as whole numbers of minor units. |
| **FX quote** | A time-limited exchange rate offered for a conversion. |

## Ledger terms

| Term | Meaning |
|---|---|
| **Ledger** | The permanent record of every money movement, built as double-entry. |
| **Account (ledger)** | A named bucket in the ledger: for example "Seller 123 — AVAILABLE — EUR", "Escrow pool — EUR", "Wassla revenue — EUR". Not the same as a user account. |
| **Posting** | One balanced movement: amounts debited from some ledger accounts equal amounts credited to others. Never edited or deleted. |
| **Reconciliation** | Comparing Wassla's ledger with the partner's statement. Any difference is an incident. |
| **Idempotency key** | A unique key sent with a request so that sending it twice does the action once. |
| **Outbox** | A table that stores events in the same database transaction as the change, so events are never lost or sent for a change that did not happen. |

## Trust and compliance terms

| Term | Meaning |
|---|---|
| **KYC** | "Know your customer": verifying a seller's identity. Levels L0 to L3. |
| **Limit** | The maximum amount per order and per month for a KYC level. |
| **Dispute** | A buyer's complaint on an order, which freezes the release until decided. |
| **Decision table** | The fixed rules Ops uses to decide a dispute. |
| **Evidence grade** | How strongly an entry is proven: 1 declared, 2 document, 3 third-party verified. |
| **Consent** | A seller's explicit, time-limited, withdrawable permission to share data. |

## Products and intelligence terms

| Term | Meaning |
|---|---|
| **Wassla Pay** | The payment link with delivery guarantee. |
| **Wassla Books** | Income, expenses, inventory and customer ledger. |
| **Passport** | A signed PDF summarizing a seller's real activity history. |
| **BHS** | Business Health Score: how well the business is run. |
| **FRS** | Financing Readiness Score: how ready the seller's file is to share with a lender. Not a credit decision. |
| **Agent** | An AI helper with a narrow job and a fixed set of tools. |
| **Tool** | One action an agent may call (for example "create draft link"). |
| **Confirmation gate** | The rule that any change or sharing is confirmed by the user on a screen. |
| **Intent** | What the user wants, as understood by the assistant (for example "record sale"). |
| **Darija** | Tunisian Arabic, the spoken language of the sellers. |
| **Thread** | A chat conversation between one seller and one buyer about one payment link (pre-sale thread) or one order (order thread). |
| **System message** | An automatic line in a thread that reports an order event (paid, shipped, released…). Users cannot write or edit it. |
| **Tombstone** | The visible placeholder left where an Ops redaction removed a message. |
| **Estimated result** | Recorded income minus recorded expenses for a period. Not an official accounting profit. |
| **Sector mode** | The seller's activity type (artisan, farmer or producer, trader, service provider) that adapts fields and dashboard cards. |
| **Linked account** | An external e-wallet connected with the seller's consent so its transactions can be imported as provider-verified entries. |
| **Documents vault** | The seller's store of supporting documents that can be attached to entries and to the Passport. |
| **Voice record** | An audio recording used to create ledger entries; deleted soon after the entries are confirmed unless the seller opts in to keep it. |
| **Credit Readiness Report** | A seller-controlled PDF presenting the activity and the missing items for a financing application. Not a loan decision. |
| **Plan (Free, Plus)** | The seller's subscription level for advanced Books features. It never changes safety features or Pay fees. |
| **Seasonal profile** | The months in which a seasonal seller is normally active, used so irregular income is not penalised. |

## Technical environment terms

| Term | Meaning |
|---|---|
| **Sandbox** | A simulated partner bank. No real money. Used in demos and tests. |
| **Accelerated clock** | In sandbox, 1 minute equals 1 day, so timers can be shown live. |
| **Simulation banner** | The visible bar on every sandbox screen. |
| **Adapter** | The code layer that talks to a partner. Swapping partners means swapping the adapter only. |

## Entity relationships (in words)

- A **User** has one **Seller profile** (if a seller). A seller has one **Wallet** with sub-balances per currency, up to one **Card** per currency, many **Payment links**, many **KYC documents**, and many **Ledger entries** (bookkeeping).
- A **Payment link** produces many **Orders** (one per successful payment). An order has one **Shipment**, many **Order events**, at most one open **Dispute**, and many **Ledger postings**.
- A **Dispute** has many **Evidence items** and one **Decision**.
- A **Ledger posting** has two or more **Posting lines**, each touching a **Ledger account**.
- A **Passport** and **Score runs** are produced from a seller's bookkeeping entries.
- A **Consent** authorizes one **Partner share** of selected fields.
- **Audit log** records actions by users, Ops, and agents.

The full data model is in `../02-architecture/04-data-model.md`.
