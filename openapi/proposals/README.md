# Contract proposals

**Status:** proposal for team review. These files are **not** part of `wassla-v1.yaml`
and do not affect the mock server, the generated client or CI of the live contract.

## wallet-cards-books-chat-bills-assistant.yaml

Draft contract for the features that have screens in the reference set but no endpoints
yet: **wallet, cards, books, buyer-seller chat (seller side), bill payments and the
AI assistant**. It exists so that screens are not built on invented endpoints.

75 operations. 42 are listed in `02-architecture/05-api-and-events.md` section 2;
33 are **new** (marked `x-in-catalog: false`) and need the catalog updated if accepted.

### How to read and try it

```bash
pnpm openapi:lint:proposal      # redocly lint
pnpm openapi:examples:proposal  # every operation has an example and idempotency rules hold
pnpm mock:proposal              # Prism on http://localhost:4011
```

Mock behaviour differs from the real API in one way: Prism answers `400` when the
required `X-Step-Up-Grant` header is missing, where the real API answers
`401 step_up_required`. Use `Prefer: code=401` to see the real answer. Other
documented errors are reachable the same way, for example
`Prefer: code=409, example=quote_expired`.

It references the live file for shared errors, parameters and schemas
(`../wassla-v1.yaml#/components/...`), so any change to those flows through.

### Review checklist

- [ ] Owners: P1 wallet and cards, P4 books, chat, bills and assistant, P2 step-up, uploads and chat safety.
- [ ] The open decisions below have an answer or an owner.
- [ ] New operations (`x-in-catalog: false`) are accepted or struck.
- [ ] Money safety notes in the file header are satisfied.

### Open decisions (need an owner)

1. **Step-up transport.** Header `X-Step-Up-Grant` with a purpose-bound grant (this draft) versus a body field. Header keeps request bodies identical with and without step-up.
2. **Wallet history scope.** `balance_after_minor` is the AVAILABLE balance. Should HELD movements (`payment_held`) appear as lines, or only on the order? (P1)
3. **Generic uploads.** One `POST /v1/uploads/intents` for chat photos, Books evidence and voice, instead of one intent endpoint per feature as in the catalog. (P2)
4. **Chat pagination.** Messages read oldest to newest with `after` and `before` cursors, an exception to "newest first". (P4)
5. **Chat identity.** `buyer_name` is the first name before `PAID_HELD` and the full name after; never email or phone. Confirm with BR-CHT-06. (P4, P2)
6. **Bill payments and ADR-022.** The bills and `bill_payment` proposals are simulation only and depend on ADR-022 being accepted; `BR-AI-03` still forbids agent money tools for v1. (P4, P1, P2)
7. **Mandate defaults** (caps, step-up threshold, expiry) are required fields here with no server default. (P4)
8. **Card eligibility and 3-D Secure read** endpoints are additions to the catalog. (P1)
9. **FX quote.** Reuses `rate_micro` and `rate_source` from `Settlement`; the fee is explicit and in the target currency. (P1)
10. **Pagination default for chat messages** is 50 `[PROPOSED]`.

### Operations by feature

| Tag | Operation | Purpose | Step-up | In catalog | Owner |
|---|---|---|---|---|---|
| auth | `POST /v1/auth/step-up/challenge` | Start a step-up challenge for a sensitive action |  | yes | P2 |
| auth | `POST /v1/auth/step-up/verify` | Prove presence and receive a 5-minute step-up grant |  | yes | P2 |
| uploads | `POST /v1/uploads/intents` | Get a signed upload target for a photo or voice note |  | **new** | P2 |
| wallet | `GET /v1/wallet` | Balances per currency and any notice that limits what the wallet can do |  | yes | P1 |
| wallet | `GET /v1/wallet/transactions` | Wallet history, newest first |  | yes | P1 |
| wallet | `POST /v1/wallet/topups` | Get bank-transfer instructions to top up the wallet | step-up | yes | P1 |
| wallet | `GET /v1/wallet/topups/{id}` | Top-up status |  | yes | P1 |
| wallet | `POST /v1/wallet/fx-quotes` | Quote a EUR to TND conversion, valid 30 seconds |  | yes | P1 |
| wallet | `POST /v1/wallet/conversions` | Execute a conversion with a quote | step-up | yes | P1 |
| wallet | `GET /v1/kyc/payout-accounts` | The seller's verified RIBs, masked |  | yes | P1 |
| wallet | `POST /v1/payouts` | Withdraw Available money to a verified RIB | step-up | yes | P1 |
| wallet | `GET /v1/payouts` | The seller's payouts, newest first |  | yes | P1 |
| wallet | `GET /v1/payouts/{id}` | Payout status |  | yes | P1 |
| wallet | `PUT /v1/wallet/auto-payout` | Turn automatic daily payout on or off and set the threshold | step-up | yes | P1 |
| cards | `GET /v1/card-eligibility` | Can the seller request a card in this currency, and if not, why |  | **new** | P1 |
| cards | `POST /v1/cards` | Request a virtual card | step-up | yes | P1 |
| cards | `GET /v1/cards` | The seller's cards, masked |  | yes | P1 |
| cards | `GET /v1/cards/{id}` | Card and limits |  | yes | P1 |
| cards | `POST /v1/cards/{id}/freeze` | Freeze the card; every authorization is declined at once |  | yes | P1 |
| cards | `POST /v1/cards/{id}/unfreeze` | Unfreeze the card |  | yes | P1 |
| cards | `POST /v1/cards/{id}/terminate` | Terminate the card (final) | step-up | yes | P1 |
| cards | `POST /v1/cards/{id}/replace` | Lost or stolen: terminate this card and issue a new one with the same limits | step-up | yes | P1 |
| cards | `PUT /v1/cards/{id}/limits` | Set the per-payment and monthly limits at or below the level ceiling |  | yes | P1 |
| cards | `POST /v1/cards/{id}/secret-session` | Open the partner widget that shows number, expiry and code for 60 seconds | step-up | yes | P1 |
| cards | `GET /v1/cards/{id}/transactions` | Card activity, newest first |  | yes | P1 |
| cards | `GET /v1/card-challenges/{challenge_id}` | What the seller is being asked to approve in-app |  | **new** | P1 |
| cards | `POST /v1/card-challenges/{challenge_id}/decision` | Approve or refuse an online purchase in the app | step-up | **new** | P1 |
| books | `GET /v1/books/categories` | The fixed category list (frozen for v1) |  | yes | P4 |
| books | `POST /v1/books/entries` | Record a sale or an expense |  | yes | P4 |
| books | `GET /v1/books/entries` | List entries, newest first |  | yes | P4 |
| books | `GET /v1/books/entries/{id}` | One entry |  | yes | P4 |
| books | `PATCH /v1/books/entries/{id}` | Edit an entry; order and card entries are read-only |  | yes | P4 |
| books | `POST /v1/books/entries/{id}/void` | Void a manual entry with a reason |  | yes | P4 |
| books | `POST /v1/books/entries/{id}/evidence` | Attach one to three uploaded photos or documents (grade 2) |  | yes | P4 |
| books | `POST /v1/books/sync` | Upload entries queued offline, up to 50 per batch |  | yes | P4 |
| books | `GET /v1/books/summary` | Income, expenses and net for a period in one currency |  | yes | P4 |
| books | `POST /v1/counterparties` | Add a customer or a supplier |  | yes | P4 |
| books | `GET /v1/counterparties` | Customers and suppliers with balances |  | yes | P4 |
| chat | `GET /v1/chat/threads` | The Inbox: threads with unread counts, newest activity first |  | **new** | P4 |
| chat | `GET /v1/chat/threads/{id}` | One thread with its order or link header |  | **new** | P4 |
| chat | `GET /v1/chat/threads/{id}/messages` | Messages in order, with a cursor for polling |  | **new** | P4 |
| chat | `POST /v1/chat/threads/{id}/messages` | Send text, a quick reply or up to three photos |  | **new** | P4 |
| chat | `POST /v1/chat/threads/{id}/read` | Mark messages read up to a message |  | **new** | P4 |
| chat | `PUT /v1/chat/threads/{id}/mute` | Mute or unmute a thread (never hides messages or critical system messages) |  | **new** | P4 |
| chat | `PUT /v1/chat/threads/{id}/buyer-block` | Block or unblock the buyer of this thread |  | **new** | P4 |
| chat | `POST /v1/chat/messages/{id}/reports` | Report a message as spam, scam, abuse or other |  | **new** | P4 |
| chat | `GET /v1/chat/quick-replies` | The seller's canned replies (at most 20) |  | **new** | P4 |
| chat | `POST /v1/chat/quick-replies` | Add a quick reply |  | **new** | P4 |
| chat | `DELETE /v1/chat/quick-replies/{id}` | Remove a quick reply |  | **new** | P4 |
| bills | `GET /v1/billers` | Billers the seller has added, masked |  | **new** | P4 |
| bills | `POST /v1/billers` | Add a biller; only the seller can, never an agent | step-up | **new** | P4 |
| bills | `GET /v1/bill-mandates` | The seller's mandates (one active per currency) |  | **new** | P4 |
| bills | `POST /v1/bill-mandates` | Create a mandate: the written authority for agent bill payments | step-up | **new** | P4 |
| bills | `PUT /v1/bill-mandates/{id}` | Change a mandate; raising a cap or adding a biller needs step-up, lowering does not | step-up if required | **new** | P4 |
| bills | `POST /v1/bill-mandates/{id}/pause` | Pause agent payments at once |  | **new** | P4 |
| bills | `POST /v1/bill-mandates/{id}/resume` | Resume a paused mandate | step-up | **new** | P4 |
| bills | `POST /v1/bill-mandates/{id}/revoke` | Revoke a mandate immediately; it cannot be reactivated |  | **new** | P4 |
| bills | `GET /v1/bills` | Upcoming and overdue bills, soonest due first |  | **new** | P4 |
| bills | `GET /v1/bills/{id}` | One bill |  | **new** | P4 |
| bills | `POST /v1/bills/{id}/payments` | Pay or schedule a bill by hand (the manual path when the assistant is unavailable) | step-up if required | **new** | P4 |
| bills | `GET /v1/bill-payments` | Bill payment history with receipts, newest first |  | **new** | P4 |
| bills | `GET /v1/bill-payments/{id}` | One payment and its receipt |  | **new** | P4 |
| bills | `POST /v1/bill-payments/{id}/cancel` | Cancel a scheduled payment |  | **new** | P4 |
| assistant | `POST /v1/assistant/conversations` | Start a conversation |  | yes | P4 |
| assistant | `GET /v1/assistant/conversations` | The seller's conversations, newest first |  | **new** | P4 |
| assistant | `DELETE /v1/assistant/conversations/{id}` | Delete a conversation the seller no longer wants (not financial records) |  | **new** | P4 |
| assistant | `POST /v1/assistant/conversations/{id}/messages` | Send text or a transcript; get an answer, a question or a proposal |  | yes | P4 |
| assistant | `GET /v1/assistant/conversations/{id}/messages` | Conversation history, newest first |  | yes | P4 |
| assistant | `GET /v1/assistant/proposals` | Proposals waiting for the seller, including bill payments the agent could not make alone |  | **new** | P4 |
| assistant | `GET /v1/assistant/proposals/{id}` | A proposal with structured parameters for the confirm screen |  | yes | P4 |
| assistant | `PATCH /v1/assistant/proposals/{id}` | Edit a field on the confirm screen; the server re-validates and recomputes fee and net |  | **new** | P4 |
| assistant | `POST /v1/assistant/proposals/{id}/confirm` | Confirm on screen: the only way a proposal executes | step-up if required | yes | P4 |
| assistant | `POST /v1/assistant/proposals/{id}/reject` | Reject a proposal |  | yes | P4 |
| assistant | `POST /v1/voice/transcriptions` | Start transcribing an uploaded voice note (up to 60 seconds) |  | yes | P4 |
| assistant | `GET /v1/voice/transcriptions/{id}` | The transcript, shown to the seller before anything is saved |  | yes | P4 |

Owners: P1 = P1 Money, P2 = P2 Trust & Platform, P4 = P4 Business & Intelligence.
