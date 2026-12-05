# @wassla/mobile

**Owner:** P3 Experience (seller app), P4 AI UX.
**Status:** Expo Router app. First screen: **SC-11 Create link**, wired to
`POST /v1/links` through `@wassla/api-client`.

This app may import `@wassla/ui`, `@wassla/design-tokens`, `@wassla/domain` and
`@wassla/api-client`. It may **not** import `@wassla/api` or another app.

## Run it

```bash
pnpm mock                                   # contract mock server on http://localhost:4010
pnpm --filter @wassla/mobile web            # Expo web on http://localhost:8081
pnpm --filter @wassla/mobile test           # unit and screen tests
```

`EXPO_PUBLIC_API_URL` points the app at another host (default
`http://localhost:4010`). Against the Prism mock any number and any 6-digit code
sign in. The session is kept in memory only; persisting the refresh token needs
`expo-secure-store` and lands with the refresh flow.

## Screens

| Screen | Route | API | Notes |
|---|---|---|---|
| Sign in (SC-01/02) | `/` until signed in | `POST /v1/auth/otp/request`, `/verify`, `/v1/auth/logout` | E.164 normalisation (bare 8 digits get +216), resend countdown from `resend_after_seconds`, same idempotency key on retry, sign out clears the device even if offline. |
| Orders list | `/orders` | `GET /v1/orders` | Filter chips use the contract's single `state` query; cursor pagination; state shown as symbol and plain words (seller wording, e.g. "Paid, held safely"); unknown states shown neutral. |
| Order detail and timeline | `/orders/[id]` | `GET /v1/orders/{id}`, `GET /v1/orders/{id}/events` | Both load together or neither shows. History sorted oldest first with who did it; times shown in Tunisia time; unknown event types shown as "Update". Read-only: the contract has no seller action on an order yet. |
| Home | `/` | `GET /v1/dashboard`, `GET /v1/transactions?limit=5` | Held, on its way and paid out in the seller's one currency (EUR in cents, TND in millimes; never mixed), order counts by state (states with none are left out), and the five most recent transactions. The dashboard and the recent list load independently, each with its own retry. |
| Transactions | `/transactions` | `GET /v1/transactions` | State filter chips, optional From and To dates (`YYYY-MM-DD`, validated and applied only on "Apply dates"), cursor pagination. Fee and amount received show only once an order is paid out; the API returns null before that. |
| Links list | `/links` | `GET /v1/links` | Moved from `/`; see "SC-13 My links" below. |
| Settings | `/settings` | `GET /v1/me`, `PATCH /v1/me`, `GET /v1/limits` | Display name, language (shown in its own language; the app switches only after the server accepts it), notification channels (all three sent on every change because the contract replaces the object), limits with used and left. Profile and limits load independently, so a failed limits call does not hide the profile. After sign-in the app adopts the seller's saved language. Currency is not offered: changing it affects money and needs a product decision. |
| Link detail | `/links/[id]` | `GET /v1/links/{id}`, `PATCH /v1/links/{id}`, `POST /v1/links/{id}/disable` | Edit sends only changed fields; disable asks first, names the link and says paid orders are not affected; a 403 or 409 explains the link is locked; edit and disable are hidden once the link is disabled, expired or sold out. The minimum order total is left to the server on edit because the read model has no quantity. |
| SC-13 My links | `/links` | `GET /v1/links` | Loading, empty, error and retry states; cursor pagination ("Show more" keeps what is on screen if a page fails); status chips with symbol and words, unknown statuses shown as disabled; a 401 sends the seller back to sign-in. |
| SC-11 Create link | `/links/new` | `POST /v1/links` | Live "Buyer pays", fee and "You receive" from `@wassla/domain`. One idempotency key per payload; retry reuses it. |

### Buyer screens (no account)

The buyer has no account. Buyer routes are **not** wrapped in `AuthGate`, use
their own client (`BuyerApiProvider`, never the seller's session token) and
carry one order's buyer token only. Each screen sits inside `BuyerShell`:
Simulation banner (from `GET /v1/meta/environment`, silent if it fails), brand,
a language switcher with each language in its own script, and the "your payment
is held" footer. The first buyer screen of a visit picks the language from the
browser (Arabic, French, English, else English); a manual choice is never
overridden.

| Screen | Route | API | Notes |
|---|---|---|---|
| BY-01 Link page, BY-08 Link not available | `/p/[slug]` | `GET /v1/public/links/{slug}` | Seller trust card (verified or not, completed orders), exact total (price + shipping), how protection works, low-stock note. 404, 410 and sold out show "not available" and say nothing was charged; a network failure shows a retry instead. Switching language does not reload the offer. |
| BY-02 Delivery details | `/p/[slug]/checkout` | `POST /v1/public/links/{slug}/orders` | Email, name, country (only the link's destination countries), address, quantity (capped at stock and 99), terms box never pre-ticked. Blur-first validation, errors clear as the buyer fixes them. Live total. One Idempotency-Key per payload: the same form sent again reuses it, a changed form gets a new one. The buyer token is kept in memory for the visit only. |
| BY-05 Order status | `/o/[id]?t=<buyer token>` | `GET /v1/public/orders/{id}` | The token in the emailed link wins over the one saved at checkout; with neither, nothing is requested and the buyer is told to use the link in their email. State as symbol and words in the buyer's wording ("Paid, held safely"), with what happens next to the money. "It arrived" only when SHIPPED or DELIVERED_PENDING; "I have a problem" only while the money is held. Unknown states shown neutrally. Private-link warning on the page. |
| BY-06 Confirm arrival | `/o/[id]/confirm` | `POST /v1/public/orders/{id}/confirm-delivery` | Two steps; the second says the seller will be paid and it cannot be undone. One key per decision, reused on retry. 409 says the order already moved on and links to it. |
| BY-07 Report a problem | `/o/[id]/problem` | `POST /v1/public/orders/{id}/disputes` | Says first that the payment to the seller is paused, the seller has 72 hours and we decide within 5 working days. Reason (radio, shape not colour), description up to 2000, contact. The confirmation shows the real reply and decision dates from the response. |

**Not built because the contract has no field or endpoint for it** (the contract
changes first, `ADR-017`): paying (there is no payment session endpoint, so an
order stays "not paid yet" and the screen says nothing was charged), a buyer
order timeline, cancelling an order, a receipt, photos on a dispute, a buyer
phone number, and the product photo, description, return policy and expiry on
the link page. These are listed for the team in the PR.

Fields in the screen catalog that the contract does not carry yet (photo, expiry,
destination countries, receive currency, voice) are **not** built: the contract
changes first (`M-30`, `ADR-017`).

## Notes

- `exactOptionalPropertyTypes` is off here only because `@wassla/domain` ships
  TypeScript source that does not satisfy it.
- All darija strings in `src/i18n/messages.ts` are `[CONFIRM]` until a native
  speaker reviews them.
