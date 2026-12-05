# @wassla/notifications

**Purpose:** the notification skeleton of `P4-005`: a data-driven template registry in ar-TN, fr and en, the named parameters each message needs, the channel preference lookup, the `NT-*` anatomy of `BL11` §5 and the dedupe key. No sender, no provider, no retry yet.
**Owner:** Hadyl (P4 Business core)
**Ticket:** `P4-005`
**Reviewer:** P3
**Related:** [Notifications catalog](../../01-business-logic/11-notifications-catalog.md) · [ADR-012](../../04-decisions/ADR-012-notification-channels.md) · [Security and privacy](../../02-architecture/08-security-and-privacy.md)

---

> **Status:** registry and record building only. `P4-010` adds the sandbox channel senders, `P4-011` the thin-slice triggers, `P4-017` the full catalog and `P4-018` retries and fallback.

## 1. What is implemented

| Area | File | Behaviour |
|---|---|---|
| Data | `data/templates.json` | Nine templates covering the thin-slice set plus the OTP message, in three languages |
| Registry | `src/registry.ts` | Validation, lookup, locale fallback to French, parameter rendering |
| Secrets | `src/registry.ts` | `findSecretLeaks` rejects codes, card numbers and password words outside the OTP template |
| Preferences | `src/registry.ts` | `allowedChannels` — mandatory messages ignore the off switch, push needs the app |
| Records | `src/notifications.ts` | `buildNotifications` produces one queued record per allowed channel |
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

## 5. Tests

```powershell
cd packages/notifications
node --test
```

## 6. Known gaps

1. Only the thin-slice events are translated. `P4-017` completes the catalog for every Must event.
2. The template version is the catalog version, not a per-template integer as `BL11` §5 names it. A per-template `version` field is the better shape and should be added with `P4-017`.
3. `NT-X01` does not exist in `BL11`; the OTP message is named here so the OTP template has an id. It should be added to the catalog or renamed to the real `NT-*` row.
4. RTL rendering and the character-count limits of a push or SMS are not checked yet; `P3-018` and `P4-046` own the presentation side.
