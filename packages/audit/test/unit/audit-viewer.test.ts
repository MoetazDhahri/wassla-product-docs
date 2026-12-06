import { describe, expect, it } from 'vitest';
import type { AuditDatabase } from '../../src/audit.js';
import { AuditViewerService } from '../../src/index.js';

class ScriptedDatabase implements AuditDatabase {
  readonly calls: Array<{ text: string; values: readonly unknown[] | undefined }> = [];
  private readonly responses: Array<{ rows: unknown[] }> = [];

  push(rows: unknown[]): void {
    this.responses.push({ rows });
  }

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    return this.responses.shift() ?? { rows: [] };
  }
}

const from = new Date('2026-12-01T00:00:00.000Z');
const to = new Date('2026-12-31T23:59:59.000Z');

function row(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1',
    actor_type: 'staff',
    actor_id: 'staff-1',
    action: 'ops.seller.read',
    subject_type: 'seller',
    subject_id: 'seller-1',
    outcome: 'success',
    summary: 'Sensitive summary',
    trace_id: 'trace-1',
    occurred_at: new Date('2026-12-05T10:00:00.000Z'),
    ...overrides,
  };
}

describe('AuditViewerService', () => {
  it('searches with filters and hides the summary', async () => {
    const database = new ScriptedDatabase();
    database.push([row()]);
    database.push([{ id: 'audit-search' }]);
    const viewer = new AuditViewerService(database);

    const items = await viewer.search('admin-1', {
      actorType: 'staff',
      action: 'ops.seller.read',
      from,
      to,
      limit: 25,
    });

    expect(items).toEqual([
      {
        id: '1',
        actorType: 'staff',
        actorId: 'staff-1',
        action: 'ops.seller.read',
        subjectType: 'seller',
        subjectId: 'seller-1',
        outcome: 'success',
        traceId: 'trace-1',
        occurredAt: new Date('2026-12-05T10:00:00.000Z'),
      },
    ]);
    expect(items[0]).not.toHaveProperty('summary');
    expect(database.calls[0]?.text).toContain('actor_type = $3');
    expect(database.calls[0]?.text).toContain('action = $4');
    expect(database.calls[1]?.text).toContain('INSERT INTO audit.entries');
  });

  it('returns the summary only when an admin opens the entry and audits the view', async () => {
    const database = new ScriptedDatabase();
    database.push([row()]);
    database.push([{ id: 'audit-view' }]);
    const viewer = new AuditViewerService(database);

    await expect(viewer.getEntry('admin-1', '1')).resolves.toMatchObject({
      id: '1',
      summary: 'Sensitive summary',
    });
    expect(database.calls[1]?.values).toContain('ops.audit.viewed');
  });

  it('exports escaped CSV and audits the export', async () => {
    const database = new ScriptedDatabase();
    database.push([row({ summary: 'He said "stop"' })]);
    database.push([{ id: 'audit-export' }]);
    const viewer = new AuditViewerService(database);

    const csv = await viewer.exportCsv('admin-1', { from, to });

    expect(csv.split('\n')[0]).toContain('summary');
    expect(csv).toContain('"He said ""stop"""');
    expect(database.calls[1]?.values).toContain('ops.audit.exported');
  });

  it('rejects an inverted period before querying', async () => {
    const database = new ScriptedDatabase();
    const viewer = new AuditViewerService(database);
    await expect(viewer.search('admin-1', { from: to, to: from })).rejects.toThrow(
      'from must be before to',
    );
    expect(database.calls).toHaveLength(0);
  });
});
