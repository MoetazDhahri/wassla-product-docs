import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../../src/audit.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

describe.skipIf(!hasDatabase)('audit integration', () => {
  let pool: Pool;
  let audit: AuditLog;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    audit = new AuditLog(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('writes and reads a redacted entry by subject and period', async () => {
    const subjectId = randomUUID();
    const { id } = await audit.record({
      actor: { type: 'staff', id: 'staff-1' },
      action: 'ops.seller.read',
      subject: { type: 'seller', id: subjectId },
      outcome: 'success',
      summary: 'Opened seller for +21620000000 and 12345678',
      traceId: 'trace-audit-1',
    });

    expect(id).toBeDefined();
    const rows = await audit.query({
      subjectType: 'seller',
      subjectId,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.summary).toBe('Opened seller for [redacted] and [redacted]');
    expect(rows[0]?.trace_id).toBe('trace-audit-1');
  });

  it('stores agent tool and model version', async () => {
    const subjectId = randomUUID();
    await audit.record({
      actor: { type: 'agent', id: 'agent-1' },
      action: 'agent.proposal.created',
      subject: { type: 'order', id: subjectId },
      outcome: 'success',
      tool: 'create_link',
      modelVersion: 'claude-sonnet-5-5',
    });

    const rows = await audit.query({
      subjectType: 'order',
      subjectId,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
    });
    expect(rows[0]?.tool).toBe('create_link');
    expect(rows[0]?.model_version).toBe('claude-sonnet-5-5');
  });

  it('returns a subject-period query under one second with 100,000 rows', async () => {
    const subjectId = randomUUID();
    await pool.query(
      `INSERT INTO audit.entries
         (actor_type, action, subject_type, subject_id, outcome, summary, occurred_at)
       SELECT 'system', 'perf.audit', 'seller', $1, 'success', 'perf', now()
       FROM generate_series(1, 100000)`,
      [subjectId],
    );

    const started = performance.now();
    const rows = await audit.query({
      subjectType: 'seller',
      subjectId,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
      limit: 50,
    });
    const elapsedMs = performance.now() - started;

    expect(rows).toHaveLength(50);
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
