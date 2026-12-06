# @wassla/audit

The single append-only audit writer and query service for Wassla modules.
**Owner:** P2 Trust & Platform (`P2-008`).

## Rules

1. Only `AuditLog.record()` writes. There is no update or delete method.
2. The database trigger `audit_entries_append_only` rejects `UPDATE` and `DELETE`.
3. `summary` is passed through the observability redactor; never put names,
   phone numbers, documents, RIBs or free-text case content in it.
4. Agent actions (`actor.type === 'agent'`) require `tool` and `modelVersion`
   (`BR-AI-11`); the database check constraint enforces the same rule.
5. Ops modules call `recordOpsRead()` before returning seller data.
6. Sandbox controls call `recordSandboxControl()` before applying a control.
7. Queries are by subject and period and use the
   `audit_entries_subject_period_idx` index.

## Use

```ts
import { AuditLog } from "@wassla/audit";
import { Pool } from "pg";

const audit = new AuditLog(new Pool({ connectionString: process.env.DATABASE_URL }));

await audit.recordOpsRead({
  staffId: staff.id,
  sellerId,
  traceId,
});

await audit.record({
  actor: { type: "agent", id: agent.id },
  action: "agent.proposal.created",
  subject: { type: "order", id: orderId },
  outcome: "success",
  summary: "Proposal created",
  tool: "create_link",
  modelVersion: "claude-sonnet-5-5",
  traceId,
});
```

## Query

```ts
const rows = await audit.query({
  subjectType: "seller",
  subjectId,
  from: new Date(Date.now() - 86_400_000),
  to: new Date(),
  limit: 50,
});
```

The integration suite inserts 100,000 entries and asserts the subject-period
query returns in under one second.

## Ops viewer (`P2-045`)

`AuditViewerService` searches by actor, subject, action and period:

- list rows expose identifiers and outcomes but not summaries;
- `getEntry()` returns the summary and audits `ops.audit.viewed`;
- search and export are audited as `ops.audit.searched` and
  `ops.audit.exported`;
- export is CSV with quoted cells for the partner bank analyst;
- the viewer indexes `occurred_at` and `(action, occurred_at)` for month-scale
  searches.

## Test

```bash
pnpm --filter @wassla/audit test                # no database
pnpm --filter @wassla/audit test:integration    # PostgreSQL with migrations applied
```
