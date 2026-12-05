# @wassla/notifications

**Purpose:** the notification skeleton of `P4-005`: a data-driven template registry in ar-TN, fr and en, the named parameters each message needs, the channel preference lookup, the `NT-*` anatomy of `BL11` §5 and the dedupe key. No sender, no provider, no retry yet.
**Owner:** Hadyl (P4 Business core)
**Ticket:** `P4-005`
**Reviewer:** P3
**Related:** [Notifications catalog](../../01-business-logic/11-notifications-catalog.md) · [ADR-012](../../04-decisions/ADR-012-notification-channels.md) · [Security and privacy](../../02-architecture/08-security-and-privacy.md)

---

> **Status:** registry, record building and sandbox delivery. `P4-011` adds the thin-slice triggers, `P4-017` the full catalog and `P4-018` retries and channel fallback.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Data | `data/templates.json` | Nine templates covering the thin-slice set plus the OTP message, in three languages |
| Registry | `src/registry.ts` | Validation, lookup, locale fallback to French, parameter rendering |
| Secrets | `src/registry.ts` | `findSecretLeaks` rejects codes, card numbers and password words outside the OTP template |
| Preferences | `src/registry.ts` | `allowedChannels` — mandatory messages ignore the off switch, push needs the app |
| Records | `src/notifications.ts` | `buildNotifications` produces one queued record per allowed channel |
| Channels | `src/channels.ts` | Sandbox push, SMS, WhatsApp and email senders; credentials come from an injected secret store |
| Delivery | `src/dispatcher.ts` | `NotificationDispatcher` sends, records delivered/failed/unknown, never throws, deduplicates |
| Tests | `test/registry.test.ts` | 18 tests across catalog, secrets, fallback, rendering, preferences and dedupe |

## 2. Templates bundled so far

| Key | `NT-*` | Audience | Priority | Mandatory | Channels |
|---|---|---|---|---|---|
| `order.held.seller` | `NT-O03` | seller | critical | yes | push, whatsapp, sms |
| `order.held.buyer` | `NT-O04` | buyer | critical | yes | email |
| `order.shipped.buyer` | `NT-O13` | buyer | action | yes | email |
| `order.delivered.buyer` | `NT-O14` | buyer | critical | yes | email, push |
| `order.confirmed.seller` | `NT-O22` | seller | action | yes | push, in-app |
| `order.released.seller` | `NT-O23` | seller | critical | yes | push, whatsapp, sms |
| `order.released.buyer` | `NT-O24` | buyer | informational | no | email |
| `link.expired.seller` | `NT-O02` | seller | informational | no | push, in-app |
| `otp.login` | `NT-X01` | seller | critical | yes | sms |

The remaining `NT-*` rows of `BL11` are `P4-017`; the registry already fails a CI check when one is added without its three translations.

## 3. Rules enforced

| Rule | Behaviour |
|---|---|
| Three languages | Every template has `ar-TN`, `fr` and `en`; `assertCatalogComplete` is the CI gate |
| Fallback | A missing language resolves to French and writes one warning (`BR-NTF-07`) |
| Parameters | Declared and used sets must match; a missing value throws `MissingParameterError` |
| Secrets | A six-digit code, a card-like number or a password word fails registration outside `otp.login` |
| Mandatory | A mandatory message ignores the channel off switch (`BR-NTF-02`) |
| Installed | Push and in-app are dropped when `installed` is false |
| Dedupe | `event_id:audience:template_key`, stable across a re-delivery (`BL11` §5) |

## 4. Usage

```ts
const registry = createTemplateRegistry(); // data/templates.json

const records = buildNotifications({
  registry,
  templateKey: "order.held.seller",
  eventId: "evt-42",
  data: { buyerFirstName: "Sami", product: "Huile 5L", amount: "€80.00", shipByDate: "17/01" },
  preferences: { locale: "ar-TN" },
  now: new Date()
});
// 3 records: push, whatsapp, sms — all queued, same dedupeKey
```

## 5. Channels and delivery (`P4-010`)

`createSandboxSenders` builds the four external rails and `NotificationDispatcher` sends a record through one of them.

```ts
const secrets = staticSecretStore({ 'sms.apiKey': process.env.SMS_KEY ?? '' });
const dispatcher = new NotificationDispatcher({
  senders: createSandboxSenders({ secrets }),
  now: () => new Date(),
});

await dispatcher.dispatchAll(records, { recipientRef: 'seller-1' });
```

| Rule | Behaviour |
|---|---|
| Outcomes | Each send reports `delivered`, `failed` or `unknown` (`BL11` §5) |
| Credentials | The sender reads its key from the `SecretStore` on every send, so `P2-005` plugs in and rotation needs no restart |
| Missing credential | A `failed` attempt with reason `missing_credential`, never a crash |
| Outage | A sender that throws is caught and logged as `failed` / `sender_threw`; `dispatch` never rejects, so the business transaction that triggered the message is unaffected |
| Idempotence | One attempt per event and channel; a re-delivered domain event is suppressed |
| Privacy | An attempt stores `recipientRef` (opaque), the template key and the outcome — never the body, the title or an address |

`in-app` has no rail: the notification centre stores it, so the dispatcher returns no attempt for that channel.

Sandbox behaviour is injectable: `delivered` (default), `failed`, `unknown` or `throw`, with a per-channel override via `behaviours`.

## 6. Retries and fallback (`P4-018`)

Retry is opt-in through `retry`; without it a channel is attempted once, which is what `P4-010`'s tests assume.

```ts
const dispatcher = new NotificationDispatcher({
  senders,
  now: () => new Date(),
  retry: DEFAULT_RETRY_POLICY, // 3 attempts, 500 ms × 2, 2-minute critical budget
});
```

| Rule | Behaviour |
|---|---|
| Backoff | `baseDelayMs × factor^index`, capped at `maxDelayMs`; defaults 500 ms then 1,000 ms |
| Limit | `maxAttempts` per channel, default 3 |
| Budget | For a critical message, retries stop before the accumulated delay would pass `criticalBudgetMs` (2 minutes) |
| Fallback | Only a `critical` message falls back, and only after a definite `failed`; defaults `push → sms` and `whatsapp → sms` |
| `unknown` | Never retried and never replaced: the rail may already have delivered, so a second send could duplicate |
| `missing_credential` | Never retried and never replaced: the other rail reads the same broken store |
| Ops view | `summaryFor(dedupeKey)` returns the final status, the channels tried and the attempt count |

The retry delay is injected (`sleep`), so the schedule is asserted in the tests without waiting.

## 7. Order-event triggers (`P4-011`)

`buildTriggeredNotifications` turns one domain event into the messages for the right parties.

| Event | Templates |
|---|---|
| `order.paid` | `order.held.seller`, `order.held.buyer` |
| `order.shipped` | `order.shipped.buyer` |
| `order.delivery.signalled` | `order.delivered.buyer` |
| `order.confirmed` | `order.confirmed.seller` |
| `order.released` | `order.released.seller`, `order.released.buyer` |

Every other event sends nothing. `order.held` is absent on purpose: it is emitted with `order.paid`, so mapping both would send the seller two messages for one payment.

```ts
const records = buildTriggeredNotifications({
  registry,
  event: 'order.paid',
  eventId: 'evt-42',
  context: { buyerFirstName: 'Sami', product: 'Huile 5L', amount: '€80.00', shipByDate: '17/01',
             orderRef: 'WS-1', sellerFirstName: 'Hamdi', nextStep: '…' },
  audiences: { seller: { locale: 'ar-TN' }, buyer: { locale: 'fr' } },
  now: new Date(),
});
```

| Rule | Behaviour |
|---|---|
| Parameters | Taken from the template's declared `params`, so the data table cannot drift from the catalog |
| Missing value | `MissingParameterError`, never a half-filled message |
| Language | Seller and buyer each get their own locale |
| Idempotence | The dedupe key is `eventId:audience:templateKey`, stable across a re-delivery |
| Unknown event | Returns no records |

The test that every mapped key exists in the catalog is the guard against a rename in one place only.

## 8. Tests

```powershell
cd packages/notifications
node --test "test/*.test.ts"
```

## 9. Known gaps

1. Only the thin-slice events are translated. `P4-017` completes the catalog for every Must event.
2. The template version is the catalog version, not a per-template integer as `BL11` §5 names it. A per-template `version` field is the better shape and should be added with `P4-017`.
3. `NT-X01` does not exist in `BL11`; the OTP message is named here so the OTP template has an id. It should be added to the catalog or renamed to the real `NT-*` row.
4. RTL rendering and the character-count limits of a push or SMS are not checked yet; `P3-018` and `P4-046` own the presentation side.
