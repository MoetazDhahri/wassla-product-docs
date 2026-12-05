# Mobile Architecture

Purpose: define how the seller app (`apps/mobile`) is structured, how it behaves offline, how it keeps secrets and the simulation banner, and how it is built and released; with short sections on the buyer checkout and the ops console.
Owner: P3
Related: [System overview](01-system-overview.md) · [Backend architecture](02-backend-architecture.md) · [API and events](05-api-and-events.md) · [AI architecture](07-ai-architecture.md) · [Security and privacy](08-security-and-privacy.md) · [Infrastructure and observability](09-infrastructure-and-observability.md) · [Testing and quality](10-testing-and-quality.md) · [Navigation](../03-design/03-information-architecture-and-navigation.md) · [i18n, RTL, accessibility and voice UX](../03-design/06-i18n-rtl-accessibility-and-voice-ux.md) · [Buyer checkout and ops console design](../03-design/08-buyer-checkout-and-ops-console-design.md) · [ADR-002](../04-decisions/ADR-002-mobile-stack-react-native-expo.md) · [ADR-003](../04-decisions/ADR-003-buyer-web-checkout-no-install.md) · [ADR-013](../04-decisions/ADR-013-offline-first-scope.md) · [ADR-014](../04-decisions/ADR-014-i18n-and-rtl-first-class.md) · [ADR-020](../04-decisions/ADR-020-simulation-transparency.md)

The primary target is mid- and low-end Android phones on unreliable mobile data. iOS is also supported. Screens, copy and layout are defined in `03-design/`; this file defines the machinery.

---

## 1. Principles

| # | Principle |
|---|---|
| 1 | **The server is the source of truth for money and order state.** The app never computes a balance, a fee or an order state; it displays what the server says, with the time it was fetched. |
| 2 | **Offline is for records, not for money.** Bookkeeping entries and voice notes can wait for a connection. Anything that moves money or changes an order cannot (`ADR-013`). |
| 3 | **Unknown is not failed.** After a money action with an unclear result, the app shows "pending" and checks again; it never shows "failed" for an unknown outcome. |
| 4 | **Every state-changing request carries an idempotency key** generated before the first attempt and reused on every retry (`BR-SEC-08`). |
| 5 | **Secrets stay in secure storage**; tokens in memory; nothing sensitive in logs, screenshots or analytics. |
| 6 | **Three languages, right-to-left included, from day one** (`ADR-014`). |
| 7 | **The simulation banner cannot be forgotten** (M-26, `ADR-020`). |
| 8 | **Light and fast** on a 2 GB phone: budgets in section 14 are release gates. |

## 2. Structure of `apps/mobile`

| Path | Contents |
|---|---|
| `app/` | Expo Router routes only: thin files that render a screen from `src/features`. Groups: `(auth)`, `(onboarding)`, `(main)` with tabs, `(modals)` |
| `src/features/<feature>/` | One folder per feature, each with `screens`, `components`, `queries` (wrappers over the generated client), `store` (local state), `strings` (feature texts per language) |
| `src/platform/` | Cross-cutting services: `api` (client setup, idempotency keys, trace headers, error mapping), `storage` (secure store, local database), `offline` (queue and sync), `push`, `links` (deep links), `device` (biometrics, binding), `camera`, `audio`, `analytics`, `errors`, `env` (environment descriptor and banner state), `i18n`, `theme` |
| `src/shared/` | Small utilities and shared components not worth a package |
| `packages/*` (outside the app) | `domain` (money formatting and parsing, state labels), `api-client` (generated), `ui` (components and shared strings), `design-tokens`, `config` (brand and environment configuration) |

Features: `auth`, `onboarding-kyc`, `links`, `orders`, `shipping`, `disputes`, `dashboard`, `wallet`, `cards`, `notifications`, `settings`, `developer` (API keys and webhooks), and the P4 feature modules `books`, `inventory`, `passport`, `scores`, `assistant`, `voice`.

Boundary rules, enforced by an automated check in CI:

1. A feature never imports another feature's internals. Shared needs go to `src/platform`, `src/shared` or a package.
2. Only `src/platform/api` talks to the network.
3. Only `src/platform/storage` touches secure storage and the local database.
4. Screens contain no money arithmetic; they call `packages/domain` helpers.
5. No literal product name in code or strings (section 12).

## 3. Navigation

| Aspect | Design |
|---|---|
| Router | Expo Router (file-based, typed routes). The tab set and screen map come from the navigation and screen catalog documents |
| Root gate | The root layout reads session state: no session shows `(auth)`; first run after sign-in shows `(onboarding)` until the minimum profile exists; otherwise `(main)` |
| Level gating | Features that need a higher verification level (for example payouts, wallet top-up, cards) stay visible and open an upgrade explanation instead of failing (`BR-KYC-04`, `BR-WAL-07`, `BR-CRD-01`) |
| Modals | Step-up (biometric or OTP), assistant proposal confirmation, share sheet, camera capture, and quote confirmation are modal routes that return a result to the caller |
| Confirmation routes | The assistant confirmation screen is a route keyed by a proposal identifier. It loads the server-held parameters and renders from them (`BR-AI-03`) |
| Back behaviour | Android back follows the stack; the money flows (payout, refund) disable swipe-back after submission and show pending state |
| Resume | After login or a deep link into a protected area, the intended route is stored in memory and resumed |
| Feature flags | The router hides entries for flags that are off (read from the app-config endpoint) |

## 4. State management

| Kind | Tool | Rule |
|---|---|---|
| Server state | TanStack Query | Everything that comes from the API. Never copied into another store |
| Local state | Zustand | Small stores per concern: `session` (in-memory handles), `preferences` (language, theme, reduced motion), `drafts` (link draft, entry draft, persisted so a closed app loses nothing), `environment` (banner and clock mode), `queueStatus`, `stepUp` (in memory only, expires in 5 minutes) |
| Form state | A form library with schemas derived from the generated client types `[PROPOSED]` | Validation messages are translated keys |
| Navigation params | Route params | Identifiers only, never personal data or tokens |

Money values travel as integer minor units with a currency. Input fields parse digit strings into integers using the currency's exponent; display uses locale-aware formatting from `packages/domain`. No floating-point arithmetic on money.

## 5. Data fetching and caching

| Topic | Design |
|---|---|
| Client | Generated from OpenAPI; one instance adds authentication, trace headers, language, and the environment reading |
| Idempotency | A key is created when the user taps, stored with the pending mutation, and reused on automatic retries and after step-up |
| Retries | Reads retry twice with backoff. Mutations do not retry on their own, except queued items (section 6) and replays after step-up with the same key |
| Cancellation | Requests are cancelled when a screen loses focus |
| Pagination | Infinite lists with the server cursor |
| Invalidation | By resource after mutations, on app foreground when stale, and on push arrival for the affected order or notification list |
| Persistence | Selected queries are persisted in the encrypted local database so the last known data shows offline, with an "updated at" label. Persisted: dashboard, orders, links, books entries, counterparties, notifications. Maximum age 7 days |
| Money safety | Wallet balances and order states may show stale from cache with a visible "last updated" time, but every money-moving control is disabled offline and for data older than its stale time |
| Environment | Every response header is read; a change in environment or clock mode updates the banner state at once |

Stale times `[PROPOSED]`:

| Resource | Stale after |
|---|---|
| Dashboard | 30 seconds |
| Orders list, order detail | 30 seconds, 15 seconds while the detail screen is focused |
| Wallet and balances | 15 seconds |
| Links | 5 minutes |
| Profile, limits | 5 to 10 minutes |
| Indicative exchange rate | 60 seconds, displayed with "as of" time |
| Books summary | 60 seconds |
| Notifications | 60 seconds |
| Categories, carriers, language lists | 24 hours |

## 6. Offline queue (S-15)

### 6.1 What is queued

| Queued when offline | Not queued, ever |
|---|---|
| Bookkeeping entries (create; edit or void of own, non-grade-3 entries) | Payouts, refunds, conversions, top-ups, card actions |
| Customer and supplier records needed by those entries | Order state changes: shipping submission, delivery declaration, cancellation |
| Evidence photos attached to entries | Link creation or edits (needs limit checks and creates a public page) |
| Voice recordings, kept as encrypted files until transcription | KYC submission, consents, API keys, anything needing step-up |

Voice note flow offline: the recording is saved and shown in a "voice notes waiting" list. When the connection returns it is transcribed, and the result becomes an assistant proposal that the seller must still confirm on screen (`BR-AI-03`); nothing is created without that confirmation.

For non-queueable work, the app saves a **draft** locally (link, shipment form, KYC photos) so nothing is lost, and tells the seller it will be sent when online. Photo uploads resume after interruptions.

### 6.2 Queue design

| Item | Rule |
|---|---|
| Storage | Local database, encrypted; key in secure storage (section 7) |
| Item | Client identifier, kind, payload, idempotency key, client entry identifier (for books), base version (for edits), dependencies, attempts, last error, status (`PENDING`, `SYNCING`, `RETRY`, `CONFLICT`, `REJECTED`, `EXPIRED`, `DONE`) |
| Limits | At most 200 items and 30 days per item `[PROPOSED]`; at the limit the app asks the seller to connect before adding more; expired items stay visible for resubmission |
| Order | First in, first out within a dependency chain (a customer is created before entries that use it); up to 3 independent chains in parallel |
| Triggers | App foreground, connectivity regained, manual "sync now", and best-effort background task about every 15 minutes |
| Backoff | 5 seconds, 30 seconds, 2 minutes, 10 minutes, then every 30 minutes |
| Batching | Entries are sent through the batch endpoint with a per-item key; the server returns a result per item |
| Authentication | On an expired session, the queue pauses until sign-in; items stay encrypted for the same user only |
| Visibility | A "waiting to sync (n)" indicator; pending entries show a badge; totals are labelled estimates while items are pending |
| Sign-out and wipe | Sign-out with pending items warns first; remote device revocation wipes the queue |

### 6.3 Conflict rules

| Case | Rule |
|---|---|
| Same entry sent twice | Server deduplicates by client entry identifier; the second send returns the first result |
| Edit when the server version changed | Server returns a conflict with the current version. The seller chooses "keep mine" or "keep theirs"; amounts are never merged automatically |
| Edit or void of a grade 3 entry | Rejected; such entries are read-only |
| Entry refers to a customer created offline | The customer syncs first; if a matching customer exists the server returns the existing identifier and the app rewrites local references |
| Create then void while offline | Collapsed locally, nothing is sent |
| Date outside the accepted window (too far in the future or past) | Rejected with a message; the seller corrects it |
| Account suspended or feature disabled meanwhile | Rejected with the reason; item moves to "needs attention" |
| Evidence photo fails to upload | The entry stays evidence grade 1 until the photo uploads, then is upgraded (`BR-AI`-independent evidence grades of the catalog) |
| Device clock wrong | The server stamps received time; the entry date is the seller's chosen date |
| Validation error (4xx) | Marked `REJECTED` with a translated reason; never retried automatically |
| Too many requests | The retry hint of the server is respected |

## 7. Secure storage

| Data | Where | Notes |
|---|---|---|
| Refresh token | Platform secure store (keychain or keystore) | Bound to the device; rotated on use |
| Access token | Memory only | 15 minutes |
| Device private key | Hardware-backed key store where available, non-exportable | Used for step-up signatures (section 8) |
| Local database key | Secure store | Encrypts the queue and the persisted cache |
| Step-up grant | Memory only | 5 minutes |
| Language, theme, onboarding flags | Plain preferences | Not sensitive |
| Card number and security code | **Never stored or handled** | Shown only through the partner's secure widget (`BR-CRD-05`) |
| Documents and photos | App-private storage until uploaded, then deleted | Never in the gallery |

Additional protections `[PROPOSED]`: operating-system backup excluded for secure data and the database; screenshots and screen recording blocked and the app-switcher preview blurred on sensitive screens (card secrets, documents, Passport, API keys); clipboard not used for sensitive values; a warning (not a block) on rooted or jailbroken devices, with step-up still required; log output never contains tokens or personal data (`BR-SEC-06`).

## 8. Biometrics and device binding (S-14)

1. The seller enables biometric login in settings after signing in with OTP.
2. The app creates a key pair in the device's secure hardware, protected by biometrics.
3. The app registers the public key with the server after an OTP proof (`POST /v1/me/devices`).
4. For a step-up, the server issues a one-time challenge; the app asks for biometrics, signs the challenge, and sends the signature; the server returns a 5-minute grant (`BR-CRD-05`, `BR-CON-01`, payouts).
5. If biometrics are unavailable, changed (new fingerprint enrolled) or the key is invalidated, the app falls back to OTP and offers to re-bind.
6. **App lock:** the app locks after 2 minutes in the background `[PROPOSED]` and on cold start; unlock by biometrics or the device credential; 5 failed unlocks require a full OTP sign-in.
7. A new device always needs OTP; limits on withdrawals from a newly bound device are in [08-security-and-privacy.md](08-security-and-privacy.md).
8. A device can be revoked from another device or by Ops; the server stops honouring it at the next token refresh and at once for step-up.

Platform note: hardware-backed signing keys with a biometric gate need a native module in a development build, not the basic Expo client (section 17, question 1).

## 9. Push notifications

| Aspect | Design |
|---|---|
| Registration | After sign-in and after the seller sees why notifications matter (asked at a meaningful moment, not at first launch); token sent with `PUT /v1/me/devices/{id}/push-token`; refreshed when the platform changes it |
| Channels (Android) | `orders`, `money`, `security`, `reminders`, `assistant`, so the seller can mute one kind |
| Content | Generated by the server in the seller's language. By default the lock-screen text shows no amounts `[PROPOSED]`; a setting can show them |
| Data | Type, entity identifier and a deep link route; no personal data |
| Foreground | A small in-app notice and invalidation of the affected queries |
| Tap | Opens the deep link target after the auth gate |
| Source of truth | The in-app notification list. Push is best effort; the server falls back to SMS or WhatsApp by its own rules (`ADR-012`) |
| Badges | From the unread count |
| De-duplication | By notification identifier |

## 10. Deep links

Seller-app links use the app scheme from the brand configuration and verified app links on the link domain, restricted to paths under the app prefix so buyer link pages (`/l/{slug}`) always open in the browser.

| Route (relative) | Opens |
|---|---|
| `orders/{id}` | Order detail |
| `disputes/{id}` | Dispute detail and response |
| `kyc` | Verification screen |
| `wallet` | Wallet |
| `cards/{id}` | Card detail |
| `proposals/{id}` | Assistant confirmation screen |
| `notifications` | Notification list |

Rules: parameters are validated (identifiers only); links never carry tokens; an unknown route opens the home screen; links into protected screens wait for sign-in and then resume; no deferred deep links in v1.

## 11. Voice capture module (S-06)

| Aspect | Design |
|---|---|
| States | `idle`, `permission`, `recording`, `uploading`, `transcribing`, `review`, `error` |
| Capture | Push to talk; 16 kHz mono; compressed; at most 30 seconds (`BR-AI-27`); automatic stop after 2 seconds of silence; visible level meter |
| Permission | Explained before the system prompt; if denied, the typed path is offered |
| Interruptions | A phone call or app switch stops and saves the recording |
| Upload | Signed upload to private storage; resumable; audio deleted locally after success |
| Review | The transcript is shown and editable before parsing, so a speech error can be fixed `[PROPOSED]` |
| Result | A clarifying question or a proposal screen (section 3); never an automatic save |
| Offline | Saved encrypted, up to 20 notes and 7 days `[PROPOSED]`, then queued (section 6) |
| Privacy | Recording only while active, always with a visible indicator |
| Accessibility | A typed alternative on the same screen; no voice-only action |
| Budget | Recording stops to proposal shown in at most 8 seconds at p75 (`BR-NFR-08`) |

## 12. Document and parcel camera capture

| Aspect | Design |
|---|---|
| Identity documents | Guide overlay for the card; automatic capture when sharp; on-device checks for blur, glare and cut-off edges with a clear retry message; front and back; then selfie with the front camera |
| Parcel and receipt photos (`BR-ORD-11`) | Two required slots; retake allowed; the app records whether a photo was taken in the app or picked from the gallery, because in-app capture is stronger evidence `[PROPOSED]` |
| Processing | Resized to at most 1,600 pixels on the long side, compressed (about 300 to 500 KB), location data removed |
| Upload | Signed upload targets from the API; resumable in chunks; progress and retry; photos kept in private storage until uploaded |
| Evidence for entries and disputes | Same pipeline |
| Privacy | Documents are never written to the gallery; screenshots blocked on review screens |
| Fallback | If the camera is denied, an explanation and a path to settings; gallery pick for receipts only |

## 13. Internationalisation, right-to-left, theming, brand

### 13.1 i18n and RTL (`ADR-014`)

| Topic | Design |
|---|---|
| Library | i18next with namespaces per feature. Shared strings (error codes, order states, money labels) live in `packages/ui`, used by mobile and checkout web |
| Languages | `ar-TN` (right-to-left), `fr`, `en`; all complete before release |
| Fallback | `ar-TN` then `fr` then `en` `[PROPOSED]`; a missing key is a CI failure, not a runtime surprise |
| Layout | Logical (start and end) properties from the design tokens; directional icons mirrored, others not |
| Switching | Changing between right-to-left and left-to-right languages needs a restart of the layout engine; the app shows a short explanation and reloads itself |
| Mixed text | Amounts, phone numbers and Latin product names inside Arabic text are isolated so they do not reorder |
| Numbers and dates | Locale-aware formatting; digits default to Latin numerals in all three languages `[PROPOSED, design to confirm]`; times in Africa/Tunis; Gregorian calendar |
| Plurals | ICU rules (Arabic has six forms) |
| Text growth | French text is about 30% longer; layouts tolerate it and 200% font scaling |
| Strings | No concatenation; placeholders with named values; the product name is always a placeholder |
| Testing | A pseudo-language and an automated screenshot check in both directions |

### 13.2 Theming and brand configuration

| Item | Design |
|---|---|
| Tokens | `packages/design-tokens` provides colour, spacing, type scale, radius, elevation and motion; the app maps them into one theme object |
| Modes | Light first; dark mode and high contrast as the design document decides |
| Brand configuration | **The product name lives in one configuration in `packages/config`.** It holds the product name (Latin and Arabic script), legal entity name, link domain, app scheme, support contact, store identifiers, share-message template and terms addresses. Native names and icons are generated from it at build time; runtime code reads it |
| Changing the name | Edit that one configuration, swap the logo assets, rebuild; no string in a language file contains the name (`ADR-001`) |
| Guard | A CI check fails if the literal name appears outside the configuration, documentation and tests |
| Environment colour | Sandbox and staging builds use a distinct accent and an app-icon badge so they cannot be mistaken for a store release `[PROPOSED]` |

## 14. Simulation banner

| Aspect | Mechanism |
|---|---|
| Source | The environment descriptor from `GET /v1/meta/environment` and the environment header on every response (`M-26`) |
| Placement | A fixed bar in the root layout, above navigation, on every screen including sign-in, modals and the first frame after splash |
| Dismissal | Not dismissible |
| Content | "Simulation, no real money" in the current language, plus the clock mode when it is accelerated or manual (`BR-DEM-01`, `BR-DEM-02`) |
| Fail-safe | If the environment is not yet known (offline first launch), the banner is **shown**. It hides only when the server has confirmed a non-simulation environment |
| Generated documents | Receipts, invoices and the Passport are watermarked "SIMULATION" by the server in simulation environments |
| Notifications | Push and message texts from simulation environments carry a prefix |
| Test | An automated route crawl asserts the banner on every route of a non-production build |

## 15. Performance budgets (low-end Android)

Reference device class `[PROPOSED]`: 2 GB memory, 8-year-old-class quad-core processor, 720p screen, Android Go-class system. Budgets are release gates measured on a device lab each release.

| Budget | Target |
|---|---|
| Cold start to usable home screen | At most 3 seconds at p75 |
| Warm start | At most 1 second |
| Screen transition to first content | At most 300 ms (skeleton allowed, `loaders` rules of the design system) |
| Scrolling | Average at least 55 frames per second; at most 5% dropped frames on lists |
| JavaScript bundle (compiled) | At most 6 MB; a growth of more than 5% in one change fails CI |
| Download size (Android) | At most 45 MB |
| Memory in normal use | At most 250 MB |
| Network per screen | At most 100 KB compressed; images served in sized variants, thumbnails at most 150 KB |
| Calls at start | At most 4 |
| Background work | No polling. Push plus a best-effort background task every 15 minutes or more |

Techniques: Hermes engine; features, camera, audio, assistant and Passport loaded on demand; virtualised lists with tuned windows; memoised selectors; no heavy animation library; image caching; analytics batched and never blocking.

## 16. Error handling, analytics, build and release

### 16.1 Error handling

| Situation | Behaviour |
|---|---|
| No network | An offline notice; reads from cache; queueable work queued; money controls disabled |
| API error | Mapped from `code` to a translated message plus a recovery action; copy never blames the user; trace identifier available to copy |
| `step_up_required` | Opens the step-up modal, then replays the request with the same idempotency key |
| `version_conflict` | Refetch and retry once, else explain |
| `partner_unavailable` or unknown outcome on a money action | Pending state with reassurance that the money is safe, then polling; never "failed" |
| `quote_expired` | Fetch a new quote and ask again |
| Crash in a screen | A route-level error boundary with "try again"; fatal errors send a scrubbed report |
| Validation | Inline at the field, shown on blur, cleared as soon as fixed |

Crash and error reporting uses an error-tracking service with personal-data scrubbing and breadcrumbs that never contain input values.

### 16.2 Privacy-safe analytics

| Rule | Detail |
|---|---|
| Collection | First-party only, sent to our own endpoint (`POST /v1/telemetry/events`), stored in the EU region |
| Content | A fixed list of event names with typed properties (counts, enumerations, buckets). No free text, no names, phones, emails, exact amounts (amounts are bucketed), documents or tokens |
| Identity | A random installation identifier, and a salted pseudonymous user hash assigned on the server after sign-in. No advertising identifiers; no third-party analytics SDK |
| Consent | An opt-out in settings; the default and legal basis depend on advice `[CONFIRM]` |
| Delivery | Batched, never blocking, dropped when the queue is full |
| Retention | Raw events 90 days, aggregates 13 months `[PROPOSED]` |
| Purpose | Funnels (link created, link shared, first payment, first release), voice success rate, time to first link (`BR-DEM-04`), crash-free sessions, performance |

### 16.3 Build and release

| Topic | Design |
|---|---|
| Builds | Cloud builds of native binaries per environment, run by CI; development builds for native modules |
| Channels | `sandbox`, `staging`; `production` reserved and unused until the partner agreement exists |
| Over-the-air updates | JavaScript and assets only. A binary build is needed for native changes. The runtime version is tied to the native fingerprint so an update never reaches an incompatible binary |
| Update flow | Checked at launch and on foreground, downloaded in the background, applied on the next cold start; urgent fixes prompt a reload |
| Rollout | OTA updates go to 10%, then 50%, then 100%, with a gate on the crash-free session rate (at least 99.5%); rollback is republishing the previous update |
| Minimum version | `GET /v1/meta/app-config` returns the minimum supported version; older apps see a blocking upgrade screen. The API supports at least the two previous app minor versions `[PROPOSED]` |
| Signing | Store and update signing keys held in the secret manager; update code signing enabled `[PROPOSED]` |
| Versioning | Semantic app version, build number and update identifier shown in the About screen |
| Configuration | No secrets in the bundle; only public configuration per channel |
| Source maps | Uploaded privately to error tracking |
| Gates | Unit tests, mobile end-to-end smoke test, bundle-size check and banner crawl must pass before promotion ([10-testing-and-quality.md](10-testing-and-quality.md)) |
| Distribution | Internal builds to testers; store submission is manual |

## 17. `apps/checkout-web` (short)

| Aspect | Design |
|---|---|
| Stack | Next.js with server rendering, mobile first; no account, no install (`ADR-003`) |
| Pages | Link page, checkout form, payment hand-off and return, order status and tracking, "It arrived", "I have a problem". Screen identifiers follow the design document |
| Languages | Path prefixes for `ar`, `fr`, `en`; `ar` renders right-to-left; language detected from the browser and changeable |
| Link preview | Server-rendered metadata (seller name, product title, price, image) so WhatsApp and social previews work; an image generated on the server for the preview |
| Caching | Link pages cached for 60 seconds and revalidated on link change; order pages never cached |
| Payment | Redirect to the partner's hosted page; no card field on our domain (`BR-SEC-02`). The return page shows "confirming your payment" and polls the order for up to 60 seconds before telling the buyer an email will follow; the webhook, not the return, is the truth |
| Buyer identity | Signed order token in the link and in emails; no cookies needed |
| Trust | Seller verification level and completed orders shown (`BR-REP-01`) |
| States | Expired, sold out, disabled, unsupported country, already paid |
| Security | Strict content security policy, no third-party scripts, rate-limited submissions, bot protection on order creation |
| Banner | Server-rendered simulation banner, from the same descriptor |
| Budgets | Checkout page targets of the system overview (`BR-NFR-05`); accessibility WCAG 2.2 AA (`BR-NFR-10`) |

## 18. `apps/ops-console` (short)

| Aspect | Design |
|---|---|
| Stack | Next.js; deployed as its own container with low expected traffic |
| Sign-in | Staff single sign-in with multi-factor; roles `ops_agent`, `ops_reviewer`, `compliance`, `admin` (see [08](08-security-and-privacy.md)) |
| Screens | Order queue, KYC review, dispute queue and case view, risk cases, chargebacks, reconciliation, audit log search, sandbox controls (only outside production). Identifiers `OP-xx` follow the design document |
| Safety | Every page states that access is logged; actions require a reason code; four-eyes actions show who else must approve; destructive actions need typed confirmation |
| Documents | Opened through 10-minute signed links (`BR-SEC-04`), shown inline, download off by default, watermarked with the staff member's identifier `[PROPOSED]` |
| Session | Idle timeout of 15 minutes `[PROPOSED]`; optional network restriction |
| Data handling | No personal data in URLs; exports limited, reasoned and audited |
| Queue timers | Visible deadlines from `BR-KYC-01`, `BR-DSP-02`, `BR-DSP-03`, `BR-DSP-04` |
| AI | Shows dispute and KYC recommendations as recommendations, clearly marked, with the decision form separate (`BR-AI-04`) |
| Banner | Same simulation banner |

## Proposed catalog additions

| Proposed ID | Rule | Value | Reason |
|---|---|---|---|
| BR-MOB-01 | Offline queue limits | At most 200 items; each item expires after 30 days; only bookkeeping entries, their customers, evidence photos and voice notes are queueable | Makes `ADR-013` testable |
| BR-MOB-02 | Voice recording | At most 30 seconds; at most 20 offline notes, kept 7 days | Cost, storage and privacy |
| BR-MOB-03 | Minimum supported app version | Served by the API; the API supports the two previous minor versions | Safe rollout |
| BR-MOB-04 | App lock | After 2 minutes in the background and on cold start; 5 failed unlocks require OTP | Device protection |
| BR-MOB-05 | Performance budgets | Cold start at most 3 s p75; bundle at most 6 MB; download at most 45 MB; memory at most 250 MB | Low-end Android is the primary target |
| BR-MOB-06 | Simulation banner fail-safe | Shown unless the server has confirmed a non-simulation environment | Strengthens `BR-DEM-01` |
| BR-MOB-07 | Analytics | First-party only; event allow-list; no free text; amounts bucketed; opt-out available | Privacy by design (`BR-CON-03`) |
| BR-MOB-08 | Staged OTA rollout | 10%, 50%, 100% with a crash-free session gate of 99.5% | Limits the blast radius of a bad update |

## Open questions

1. Hardware-backed biometric signing keys and an encrypted local database need native modules. Do we accept development builds for the whole team from day one?
2. Do digits display as Latin or Arabic-Indic numerals in the Arabic interface? This file assumes Latin; the design document should confirm.
3. Should the lock-screen text of push notifications ever show amounts? This file hides them by default.
4. Is an analytics opt-out sufficient, or is a consent prompt required `[CONFIRM]`?
5. Do we pin the API certificate in the app? It improves safety but can lock users out after a rotation; deferred to [08-security-and-privacy.md](08-security-and-privacy.md).
