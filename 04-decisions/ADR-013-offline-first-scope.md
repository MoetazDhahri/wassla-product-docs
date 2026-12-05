# ADR-013: Offline-first only for bookkeeping, voice entries and read caching

Purpose: record exactly what works without a connection and what never does.
Owner: P3
Related: [Mobile architecture](../02-architecture/03-mobile-architecture.md) · [Books, inventory, academy and growth](../01-business-logic/10-books-inventory-academy-growth.md) · [Edge cases and failure modes](../01-business-logic/13-edge-cases-and-failure-modes.md) · [API and events](../02-architecture/05-api-and-events.md)

**Status:** Accepted for hackathon
**Date:** 2026-12-05

## Context

Hamdi may be in a market, a village or a car with weak signal. He still wants to note a sale or an expense when it happens. But money state must always be true: a screen that shows an old balance as current, or a withdrawal queued offline that fires later, would be dangerous. The offline queue is a Should (S-15), and the stack includes SQLite for it (`ADR-002`).

## Decision

**Works offline**

| Area | Behavior |
|---|---|
| Bookkeeping entries (income, expenses, stock notes) | Saved on the phone with a client-generated identifier, sent when the connection returns |
| Voice entries | The recording is saved as a pending draft. Transcription and parsing need the network, so they happen on reconnect. The user then confirms on screen (`ADR-010`). Nothing is saved to the books without that confirmation |
| Read caching | Recently seen dashboard, orders, history and the Passport view are readable offline, with a visible "last updated" time and an "offline" indicator |

**Requires a connection, always**

| Area | Why |
|---|---|
| Create or share a payment link | The link and its price must exist on the server |
| Release, refund, withdrawal, conversion, payout settings | Money actions need the live state, limits and the confirmation gate |
| Card actions (show details, freeze, change limits) | Partner call, biometric and OTP (`BR-CRD-05`) |
| Dispute actions, KYC submissions | Evidence needs a server record |
| Sign-in and OTP | Server-side |

**Sync rules**
1. Every queued item is sent with an idempotency key (`ADR-008`), so a resend cannot duplicate it.
2. Queued entries are append-only drafts. If the same entry is edited on two devices, the later edit is kept and the earlier is stored in history; conflicts never delete data silently.
3. The queue is stored encrypted on the device, and cleared on logout.
4. Offline entries carry the evidence grade of how they were created (a declared note is grade 1) and the time they were created, not the time they were synced.

## Options considered

| Option | Pros | Cons |
|---|---|---|
| **Offline for books, voice and read cache only** (chosen) | Helps real use in low signal; keeps money safe | Two modes of behavior to explain; sync logic to test |
| Fully offline-first, including money actions | Works anywhere | Unsafe: stale balances, queued withdrawals, conflicts with limits and holds |
| Online only | Simplest | Loses entries in weak-signal moments; hurts the bookkeeping habit that feeds Passport |
| Online with a retry banner | Cheap | The user must remember and redo the entry |

## Consequences

**Good**
- Bookkeeping data, which drives Passport and scores, is not lost to poor connectivity.
- No financial action can be taken on stale information.

**Bad**
- The UI needs clear offline states for each screen.
- Offline voice has a delay between speaking and seeing the parsed result.

**Risks**
- Users think a queued item is saved on the server. Mitigation: a visible "waiting to sync" state and a count.
- Clock changes on the phone distort entry dates. Mitigation: server records both client time and receive time.
- Lost or stolen phone with a queue on it. Mitigation: encryption, device binding (S-14), clear on remote sign-out.

## Related rules, features and ADRs

- Rules: BR-AI-01, BR-AI-12, BR-SEC-08, BR-CRD-05, BR-PAS-01.
- Features: S-15, S-02, S-06, S-07, S-14.
- ADRs: [ADR-002](ADR-002-mobile-stack-react-native-expo.md), [ADR-008](ADR-008-idempotency-and-outbox.md), [ADR-010](ADR-010-ai-agent-guardrails.md), [ADR-011](ADR-011-darija-speech-strategy.md).

## Review trigger

- Pilot data shows sellers lose money-related opportunities because link creation needs a connection.
- Sync conflicts exceed a rate we agree during the pilot.
- Partner or lawyer requires a different treatment of offline evidence `[CONFIRM]`.

## Open questions

- How long may a pending voice draft wait before it expires `[PROPOSED]`?
- Do we cache any buyer personal data on the seller's phone for offline reading, or hide it until online?
