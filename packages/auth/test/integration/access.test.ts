import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '@wassla/audit';
import { recordRoleChange } from '../../src/access.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

describe.skipIf(!hasDatabase)('role change audit integration', () => {
  let pool: Pool;
  let audit: AuditLog;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    audit = new AuditLog(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('writes an auditable role change', async () => {
    const staffId = randomUUID();
    const result = await recordRoleChange(audit, {
      actorId: 'admin-1',
      subjectStaffId: staffId,
      from: 'support',
      to: 'ops_agent',
      reason: 'trained on the dispute queue',
      traceId: 'trace-role-change',
    });
    expect(result.id).toBeDefined();

    const rows = await audit.query({
      subjectType: 'staff',
      subjectId: staffId,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.action).toBe('ops.staff.role.changed');
    expect(rows[0]?.summary).toBe('Role changed from support to ops_agent');
    expect(rows[0]?.trace_id).toBe('trace-role-change');
  });
});
