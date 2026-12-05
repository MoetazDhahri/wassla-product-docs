# Wassla — Product, Architecture and Design Documentation

> **Wassla** (وصلة) is a mobile fintech app that lets small Tunisian sellers sell to people abroad with confidence.
> The buyer pays, a licensed partner bank holds the money, and the seller is paid only after delivery is confirmed.
> Around that core sit a wallet, virtual cards, bookkeeping, and AI agents that work in Tunisian Arabic (darija).

This folder is the single, complete reference for building Wassla with a team of four. It combines the **business logic** (what the product must do and why) with the **technical documentation** (how it is built).

**Status:** working documentation for a fintech hackathon demo and the first pilot. Everything runs on a **sandbox bank** until a real partner agreement and legal review exist. This is not legal or financial advice.

**Origin:** derived from the plan *"معاك Direct — الخطة الكاملة بالدارجة"* (renamed Wassla), extended with three decisions taken afterward: a **wallet that holds funds**, **virtual cards issued under the brand**, and **AI agents**. Those three are marked `[PROPOSED]` wherever a rule or number is new.

---

## Build the workspace

The repository is also a pnpm and Turborepo workspace. On Node 24.3 or newer:

```bash
pnpm install
pnpm build
```

Then use `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm mock` (Prism at
`http://localhost:4010`) and `pnpm openapi:lint`. The full local gate is
`pnpm check`.

For the database and queues:

```bash
docker compose -f infra/docker-compose.yml up -d
cp .env.example .env
pnpm db:setup        # migrations + synthetic seed
pnpm test:integration
```

See [repository conventions](08-engineering-spec/07-repository-conventions.md),
the [OpenAPI contract](openapi/README.md) and the [local infrastructure
guide](infra/README.md).

---

## How to read this folder

| If you are… | Start with |
|---|---|
| Anyone, first day | this README → `00-product/01-vision-and-brand.md` → `00-product/02-moscow-scope.md` |
| Choosing what to build | `00-product/02-moscow-scope.md`, `00-product/03-team-and-work-split.md` |
| Building a money feature | `01-business-logic/00-business-rules-catalog.md` first, then the matching business-logic file |
| Building the app screens | `03-design/` and `02-architecture/03-mobile-architecture.md` |
| Building the backend | `02-architecture/` |
| Checking why something was chosen | `04-decisions/` |
| Preparing the demo | `07-demo-and-pitch/` |

## Folder map

| Folder | Contents |
|---|---|
| `00-product/` | Vision, brand, MoSCoW scope, team split, roadmap |
| `01-business-logic/` | Rules catalog, glossary, escrow lifecycle, fees and FX, wallet and ledger, cards, disputes, KYC and risk, Passport and scores, AI agent behavior, business tools, notifications |
| `02-architecture/` | System overview, backend, mobile, data model, API and events, partner bank integration, AI architecture, security and privacy, infrastructure, testing |
| `03-design/` | Principles, design system, navigation, screen catalog, user flows, i18n/RTL/accessibility, content and microcopy |
| `04-decisions/` | Architecture decision records (ADRs) and the decision log |
| `05-risk-compliance/` | Regulatory checklist and risk register |
| `06-workstreams/` | One backlog per team member, plus the dependency map |
| `07-demo-and-pitch/` | Demo script, acceptance tests, pitch outline |
| `08-engineering-spec/` | The exact build specification: tech stack with verified versions, protocols and wire formats, physical database schema, system design, infrastructure, accounts and setup checklist, repository conventions, error codes, runbooks, master project plan, decision closure register |

## Conventions used everywhere

**Feature IDs** (from the MoSCoW file): `M-xx` Must, `S-xx` Should, `C-xx` Could.
**Business rule IDs:** `BR-<AREA>-<nn>`, defined only in `01-business-logic/00-business-rules-catalog.md`.
**Decision IDs:** `ADR-nnn`.
**Workstream owners:** `P1 Money`, `P2 Trust`, `P3 Experience`, `P4 Business & Intelligence`.

**Status tags on rules and numbers:**

| Tag | Meaning |
|---|---|
| `[v1]` | A decision taken in the plan. We build with it and review it against real data. |
| `[CONFIRM]` | Needs an answer from the partner bank or a lawyer before real money moves. |
| `[PROPOSED]` | New in this documentation (not in the original plan). Needs team agreement. |

**Source-of-truth order** when two documents disagree:
1. `01-business-logic/00-business-rules-catalog.md` (numbers, timers, limits, fees)
2. The specific business-logic file for the area
3. Architecture documents
4. Design documents
5. Workstream backlogs

If you must change a number, change it in the catalog first, then fix whatever referenced it.

## Non-negotiables (never traded away for speed)

1. **Money is never released without delivery proof or buyer confirmation** (`BR-ORD-08`).
2. **Money is stored as integers** in the smallest unit (cents, millimes). No floating point.
3. **Every money movement is a balanced double-entry posting** and every state change is an immutable event.
4. **Every state-changing request is idempotent.**
5. **AI never moves money by itself.** A human confirms on screen (`BR-AI-03`).
6. **Card details are never seen by Wassla servers.** They stay on the partner's hosted page.
7. **Everything simulated says so**, on every screen (`M-26`).
8. **No loans, no crypto, no credit.**
