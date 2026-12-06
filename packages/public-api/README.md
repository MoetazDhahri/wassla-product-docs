# @wassla/public-api

Signed webhooks and scoped seller API keys. **Owner:** P2 Trust & Platform
(`P2-040`).

## Webhooks

```ts
import { signWebhook, verifyWebhook } from "@wassla/public-api";

const header = signWebhook({ secret, eventId, body, timestamp: new Date() });
verifyWebhook({ secret, eventId, body, header });
```

- HMAC-SHA256 over `${timestamp}.${eventId}.${body}`.
- Header format: `t=<unix>,v1=<signature>`.
- Messages older than five minutes are rejected.
- A previous secret is accepted during rotation.
- Retry is exponential with jitter, five attempts, capped at one hour.

## API keys

```ts
const created = await keys.create({
  sellerId,
  name: "Shop integration",
  scopes: ["orders:read"],
});
// Return created.key once; only its SHA-256 hash is stored.

const authenticated = await keys.authenticate(created.key);
await keys.rotate(sellerId, created.id);
await keys.revoke(sellerId, created.id);
```

Scopes: `orders:read`, `orders:write`, `webhooks:manage`. Keys are listed with
a short prefix and never with the raw key or hash.
