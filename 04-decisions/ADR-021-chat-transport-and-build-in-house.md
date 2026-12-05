# ADR-021: Chat is built in-house on PostgreSQL, with cursor polling and push

**Status:** Accepted for hackathon
**Date:** 2026-12-05
**Owner:** P4 (with P2 for safety)
**Related:** M-31, S-23, S-24, `../01-business-logic/14-buyer-seller-chat.md`, `ADR-004`, `ADR-013`, `ADR-015`

## Context

Wassla needs a conversation between a seller (logged in, on a low-end Android phone with a weak connection) and a buyer (no account, on a mobile browser). Messages are evidence in disputes, must be kept for a fixed time, must respect EU and Tunisian data rules, and must be filterable for scams. The team is four people.

## Decision

1. **Build chat in-house** inside the modular monolith as the `chat` module, storing messages in PostgreSQL (append-only), attachments in private object storage.
2. **Transport: short polling with a cursor** ("give me messages after ID X"). Foreground thread every 3 seconds, thread list every 15 seconds, nothing while the app is in the background. **Push notifications** wake the app for new messages.
3. **Buyer access** by an emailed, hashed, scope-limited thread token; no account.
4. **No third-party chat SDK.**
5. A WebSocket gateway is **deferred**, not rejected: it can be added later in front of the same module using Redis publish and subscribe if latency complaints appear.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| Hosted chat service (Stream, Sendbird, Firebase and similar) | Fast to start; realtime included | Messages leave our control (evidence, retention, deletion, data location); per-user pricing; hard to attach the transcript to disputes and to run our own filters; vendor lock-in |
| WebSocket gateway now | True realtime | Sticky connections, scaling and reconnect logic on weak networks; more infrastructure; little benefit at pilot volumes |
| Server-sent events | Simple one-way push | Not natively supported by React Native; still needs polling fallback |
| **In-house with cursor polling and push (chosen)** | Full control of evidence and retention; no new infrastructure; works on weak networks; same code on mobile and web; easy to test | A few seconds of delay; more requests; need throttling |

## Consequences

**Good**
- Evidence integrity and the audit trail are ours.
- Data location follows `ADR-015`.
- One implementation for the app and the buyer page.

**Bad / risks**
- Up to about 3 seconds of delay in an open thread; acceptable for this use.
- Polling uses data. Mitigation: cursor queries are tiny, responses are empty most of the time, polling stops when the screen is not visible.
- We carry moderation and abuse work ourselves. Mitigation: `S-24`, reports, Ops tools.

**Capacity:** at 10,000 open threads polled every 3 seconds, the database sees on the order of 3,300 light indexed reads per second at the very peak, which one managed PostgreSQL instance with the right index handles. Pilot volume is far below that. If the open-thread count approaches 2,000 at once, add the WebSocket gateway.

## Review trigger

Revisit when any of these happens: more than 2,000 simultaneous open threads; users complain about delay; an app-store or provider policy requires realtime; a moderation need that requires a specialist vendor.
