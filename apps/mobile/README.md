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
`http://localhost:4010`). `EXPO_PUBLIC_DEV_ACCESS_TOKEN` supplies a development
token until OTP sign-in lands. Nothing is committed.

## Screens

| Screen | Route | API | Notes |
|---|---|---|---|
| SC-11 Create link | `/` | `POST /v1/links` | Live "Buyer pays", fee and "You receive" from `@wassla/domain`. One idempotency key per payload; retry reuses it. |

Fields in the screen catalog that the contract does not carry yet (photo, expiry,
destination countries, receive currency, voice) are **not** built: the contract
changes first (`M-30`, `ADR-017`).

## Notes

- `exactOptionalPropertyTypes` is off here only because `@wassla/domain` ships
  TypeScript source that does not satisfy it.
- All darija strings in `src/i18n/messages.ts` are `[CONFIRM]` until a native
  speaker reviews them.
