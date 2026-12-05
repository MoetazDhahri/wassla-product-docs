import { describe, expect, it } from 'vitest';
import { AuditLog, AuditValidationError, type AuditDatabase } from '../../src/audit.js';

class FakeDatabase implements AuditDatabase {
  readonly calls: Array<{
    text: string;
    values: readonly unknown[] | undefined;
  }> = [];
  rows: unknown[] = [{ id: '1' }];

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    return { rows: this.rows };
  }
}

const fixedClock = () => new Date('2026-12-05T18:00:00.000Z');

describe('AuditLog', () => {
  it('records a redacted summary and the correlation id', async () => {
    const database = new FakeDatabase();
    const audit = new AuditLog(database, { clock: fixedClock });

    const result = await audit.record({
      actor: { type: 'staff', id: 'staff-1' },
      action: 'ops.seller.read',
      subject: { type: 'seller', id: 'seller-1' },
      outcome: 'success',
      summary: 'Opened seller for +21620000000 and document 12345678',
      traceId: 'trace-1',
    });

    expect(result.id).toBe('1');
    const values = database.calls[0]?.values ?? [];
    expect(values[0]).toBe('staff');
    expect(values[1]).toBe('staff-1');
    expect(values[2]).toBe('ops.seller.read');
    expect(values[5]).toBe('success');
    expect(values[6]).toBe('Opened seller for [redacted] and document [redacted]');
    expect(values[7]).toBe('trace-1');
    expect(values[10]).toBe('2026-12-05T18:00:00.000Z');
  });

  it('requires tool and model version for agent actions (BR-AI-11)', async () => {
    const audit = new AuditLog(new FakeDatabase(), { clock: fixedClock });

    await expect(
      audit.record({
        actor: { type: 'agent', id: 'agent-1' },
        action: 'agent.proposal.created',
        outcome: 'success',
      }),
    ).rejects.toBeInstanceOf(AuditValidationError);

    const result = await audit.record({
      actor: { type: 'agent', id: 'agent-1' },
      action: 'agent.proposal.created',
      outcome: 'success',
      tool: 'create_link',
      modelVersion: 'claude-sonnet-5-5',
    });
    expect(result.id).toBe('1');
  });

  it('rejects tool fields on non-agent actors', async () => {
    const audit = new AuditLog(new FakeDatabase(), { clock: fixedClock });

    await expect(
      audit.record({
        actor: { type: 'staff', id: 'staff-1' },
        action: 'ops.seller.read',
        outcome: 'success',
        tool: 'create_link',
      }),
    ).rejects.toThrow(/only valid for agent/i);
  });

  it('queries by subject and period with a bounded limit', async () => {
    const database = new FakeDatabase();
    database.rows = [
      {
        id: '2',
        actor_type: 'staff',
        actor_id: 'staff-1',
        action: 'ops.seller.read',
        subject_type: 'seller',
        subject_id: 'seller-1',
        outcome: 'success',
        summary: 'Opened seller record',
        trace_id: 'trace-1',
        tool: null,
        model_version: null,
        occurred_at: new Date('2026-12-05T18:00:00.000Z'),
      },
    ];
    const audit = new AuditLog(database);

    const rows = await audit.query({
      subjectType: 'seller',
      subjectId: 'seller-1',
      from: new Date('2026-12-05T17:00:00.000Z'),
      to: new Date('2026-12-05T19:00:00.000Z'),
      limit: 500,
    });

    expect(rows).toHaveLength(1);
    const values = database.calls[0]?.values ?? [];
    expect(values[0]).toBe('seller');
    expect(values[1]).toBe('seller-1');
    expect(values[4]).toBe(200);
    expect(database.calls[0]?.text).toContain('ORDER BY occurred_at DESC');
  });

  it('provides the Ops and sandbox audit helpers', async () => {
    const database = new FakeDatabase();
    const audit = new AuditLog(database, { clock: fixedClock });

    await audit.recordOpsRead({ staffId: 'staff-1', sellerId: 'seller-1' });
    await audit.recordSandboxControl({
      staffId: 'staff-1',
      control: 'clock.advance',
    });

    expect(database.calls[0]?.values?.[2]).toBe('ops.seller.read');
    expect(database.calls[1]?.values?.[2]).toBe('sandbox.control');
  });
});
