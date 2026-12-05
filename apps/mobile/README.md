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

Fields in the screen catalog that the contract does not carry yet (photo, expiry,
destination countries, receive currency, voice) are **not** built: the contract
changes first (`M-30`, `ADR-017`).

## Notes

- `exactOptionalPropertyTypes` is off here only because `@wassla/domain` ships
  TypeScript source that does not satisfy it.
- All darija strings in `src/i18n/messages.ts` are `[CONFIRM]` until a native
  speaker reviews them.
