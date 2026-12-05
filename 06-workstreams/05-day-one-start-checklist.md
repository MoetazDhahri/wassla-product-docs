# Day-One Start Checklist

**Purpose:** give the team a concrete first day: what to set up, what to read, what each person does in the first hours, and the cadence that keeps the backend-first plan moving.
**Owner:** P2 (Trust & Platform)
**Related:** [START HERE](START-HERE.md) · [Five-person roster](01-five-person-roster.md) · [Backend-first plan](02-backend-first-launch-plan.md) · [First two weeks ticket board](03-first-two-weeks-ticket-board.md) · [AI agents plan](04-ai-agents-implementation-plan.md) · [Tech stack BOM](../08-engineering-spec/01-tech-stack-bill-of-materials.md) · [Accounts checklist](../08-engineering-spec/06-accounts-vendors-and-setup-checklist.md)

---

> **Status:** `[PROPOSED]` operating checklist. It assumes the five-person roster is accepted. If not, the first day still works from the four workstreams.

## 1. Before the first stand-up

| # | Check | Owner |
|---|---|---|
| 1 | Everyone has GitHub access, 2FA, and the shared vault | Chochane |
| 2 | The repo is cloned and the documented install command works for each person | Chochane |
| 3 | The ticket board exists and contains the Window 1 tickets | Chochane |
| 4 | The decision closure register is open and the first 10 rows are assigned | P2 |
| 5 | The team channel and the stand-up time are fixed | P3 |
| 6 | The demo seller, buyer, link and order names are agreed | P3 |
| 7 | The partner sandbox contact and the AI provider key are available or requested | Khalil, Moetaz |
| 8 | The three-language strings and the Darija reviewer are identified `[CONFIRM]` | Hajer |
| 9 | The sandbox banner text and simulation rule are read | All |
| 10 | Everyone reads `START-HERE`, the roster and the backend plan | All |

## 2. Day-one schedule

| Time | Activity | Output |
|---|---|---|
| 09:00–09:30 | Kickoff: scope, roster, backend-first rule, gates | Agreements recorded |
| 09:30–10:00 | Read the three start docs; ask questions | Shared understanding |
| 10:00–10:15 | Ticket board: claim Window 1 tickets, respect WIP 2 | Each person has two tickets |
| 10:15–12:30 | Deep work block 1 | First ticket moving |
| 12:30–13:00 | Mid-day integration check | Blockers named |
| 13:00–14:00 | Break | — |
| 14:00–17:00 | Deep work block 2 | First ticket near done |
| 17:00–17:15 | End-of-day stand-up: done, next, blocked | Board updated |

No meetings inside the deep-work blocks unless a gate is at risk.

## 3. First tasks by person

| Person | First task | Second task | Must not do |
|---|---|---|---|
| **Khalil** | `P1-001` money type | `P1-003` adapter stub | Start the ledger schema before the money type is tested |
| **Chochane** | `P2-001` monorepo | `P2-003` OpenAPI v0 | Add endpoints that are not in the spec |
| **Hadyl** | `P4-001` fee function | `P4-002` FX quote | Build link screens or AI tools |
| **Hajer** | `P3-001` design tokens | `P3-004` i18n scaffold | Build seller business screens before the contract |
| **Moetaz** | `P4-014` benchmark set | `P4-022` AI scaffold; review OpenAPI shapes | Build an agent with a money tool |

## 4. First stand-up agenda (30 minutes)

1. **Scope in one sentence** (2 min): a Tunisian seller gets paid from abroad with the money held until delivery.
2. **Backend-first rule** (3 min): contract, schema, money, trust; screens only against the mock.
3. **Roster and AI ownership** (5 min): confirm names, pairs and the Moetaz/Hajer joint AI accountability.
4. **Gates** (5 min): day 2 contract, day 5 first money, day 7 thin slice, day 10 trust core.
5. **Ticket claims** (5 min): each person claims two tickets from Window 1.
6. **Risks** (5 min): what could stop day 2; who owns each.
7. **Cadence and channels** (5 min): stand-up, integration check, demo days, decision register.

## 5. Cadence

| Ritual | When | Duration | Output |
|---|---|---|---|
| Daily stand-up | 09:00 | 15 min | Done, next, blocked |
| Mid-day integration check | 12:30 | 10 min | One order or one contract tested |
| Twice-weekly demo | Tuesday and Thursday, 16:00 | 20 min | What works end to end |
| Friday recalibration | Friday, 15:00 | 45 min | Velocity, scope, next week |
| Gate review | End of day 2, 5, 7, 10 | 30 min | Gate evidence recorded |
| Decision review | Weekly, with the gate | 20 min | Register updated |

## 6. Working rules

1. **Branches:** short-lived, named `feat/<ticket-id>-<slug>`, merged by squash or rebase.
2. **Pull requests:** under 400 changed lines where possible; one reviewer from the pair; no self-merge.
3. **WIP:** two open tickets per person; finish before starting.
4. **Red build:** stop new work and fix it; no exceptions during the first two weeks.
5. **Contract first:** an endpoint is added to OpenAPI before the handler or the client.
6. **Money rule:** integer minor units, balanced posting, idempotency key, immutable event.
7. **AI rule:** no money, send or decision tool; confirmation on screen; audit every call.
8. **Docs:** a decision made in chat goes to the register the same day.
9. **Demo truth:** if it is simulated, it is labelled simulated; if it is cut, it is named as not built.

## 7. What “day one done” looks like

- [ ] Everyone can install, build and run the mock.
- [ ] The ticket board has owners for Window 1.
- [ ] The money type, fee function and OpenAPI draft exist or are in review.
- [ ] The database and CI are provisioned or the blocker is named.
- [ ] The first stand-up agreements are written down.
- [ ] The team knows the day-2 gate and who signs it.

## 8. What “week one done” looks like

- [ ] OpenAPI v0, mock and generated client published.
- [ ] Ledger, idempotency and outbox exist and are tested.
- [ ] One sandbox order reaches `PAID_HELD` with balanced postings.
- [ ] OTP, sessions, KYC L0/L1 and limits work in sandbox.
- [ ] Links, shipping and notifications have a working skeleton.
- [ ] The seller shell and buyer checkout run against the mock.
- [ ] The AI benchmark and evaluation harness are started.
- [ ] No Must is red without a named owner and plan.

## 9. Blockers and escalation

| Blocker | Say it at | Escalate to | Deadline |
|---|---|---|---|
| Missing account or key | Stand-up | Chochane | Same day |
| OpenAPI disagreement | Mid-day check | Chochane | Same day |
| Migration conflict | Stand-up | Khalil | Same day |
| Partner sandbox delay | Stand-up | Khalil | 24 hours |
| Legal question | Weekly review | P2 | Record default |
| Ticket too large | Stand-up | P3 | Split same day |
| Gate at risk | Gate review | P3 + P2 | Decision recorded |

## 10. Communication

- One team channel for daily coordination.
- One ticket board as the source of truth for work state.
- One decision register as the source of truth for decisions.
- No direct messages for decisions that affect others; put them in the channel or the register.
- A blocker is not a status; it is a request for help with an owner and a deadline.

## Open questions

1. Is the stand-up at 09:00 Tunisia time, or another timezone?
2. Who is the backup facilitator if P3 is absent?
3. Is the ticket board in GitHub Projects, Linear, Notion, or the markdown file?
4. Does the team want a 30-minute kickoff or a shorter one?
5. Is Friday recalibration weekly from week one, or only after the first gate?
6. Who owns the demo seed data: P3 or P1?
7. Is the Darija reviewer available in week one, or does the team use `[CONFIRM]` strings?
