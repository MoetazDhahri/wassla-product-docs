import { AuditLog, type AuditActorType, type AuditDatabase, type AuditOutcome } from './audit.js';

export interface AuditSearchInput {
  readonly actorType?: AuditActorType;
  readonly actorId?: string;
  readonly subjectType?: string;
  readonly subjectId?: string;
  readonly action?: string;
  readonly from: Date;
  readonly to: Date;
  readonly limit?: number;
}

export interface AuditListItem {
  readonly id: string;
  readonly actorType: AuditActorType;
  readonly actorId: string | null;
  readonly action: string;
  readonly subjectType: string | null;
  readonly subjectId: string | null;
  readonly outcome: AuditOutcome;
  readonly traceId: string | null;
  readonly occurredAt: Date;
}

export interface AuditEntryView extends AuditListItem {
  readonly summary: string;
}

interface RawAuditRow {
  id: string;
  actor_type: AuditActorType;
  actor_id: string | null;
  action: string;
  subject_type: string | null;
  subject_id: string | null;
  outcome: AuditOutcome;
  summary: string;
  trace_id: string | null;
  occurred_at: Date;
}

/**
 * P2-045: admin audit search. List rows expose identifiers only; the summary is
 * returned by getEntry, and every search, view and export is itself audited.
 */
export class AuditViewerService {
  private readonly audit: AuditLog;

  constructor(private readonly database: AuditDatabase) {
    this.audit = new AuditLog(database);
  }

  async search(staffId: string, input: AuditSearchInput): Promise<readonly AuditListItem[]> {
    validateRange(input);
    const rows = await this.rows(input);
    await this.audit.record({
      actor: { type: 'staff', id: staffId },
      action: 'ops.audit.searched',
      subject: { type: 'audit', id: staffId },
      outcome: 'success',
      summary: `Audit search: ${describe(input)}`,
    });
    return rows.map(toListItem);
  }

  async getEntry(staffId: string, id: string): Promise<AuditEntryView> {
    if (!id) throw new Error('audit id is required');
    const result = await this.database.query(
      `SELECT id, actor_type, actor_id, action, subject_type, subject_id,
              outcome, summary, trace_id, occurred_at
       FROM audit.entries
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0] as RawAuditRow | undefined;
    if (!row) throw new Error('audit entry not found');

    await this.audit.record({
      actor: { type: 'staff', id: staffId },
      action: 'ops.audit.viewed',
      subject: { type: 'audit', id },
      outcome: 'success',
      summary: 'Ops opened an audit entry',
    });
    return { ...toListItem(row), summary: row.summary };
  }

  async exportCsv(staffId: string, input: AuditSearchInput): Promise<string> {
    validateRange(input);
    const rows = await this.rows(input);
    await this.audit.record({
      actor: { type: 'staff', id: staffId },
      action: 'ops.audit.exported',
      subject: { type: 'audit', id: staffId },
      outcome: 'success',
      summary: `Audit export: ${describe(input)}`,
    });

    const header = [
      'id',
      'occurred_at',
      'actor_type',
      'actor_id',
      'action',
      'subject_type',
      'subject_id',
      'outcome',
      'trace_id',
      'summary',
    ];
    return [
      header.join(','),
      ...rows.map((row) =>
        [
          row.id,
          row.occurred_at.toISOString(),
          row.actor_type,
          row.actor_id,
          row.action,
          row.subject_type,
          row.subject_id,
          row.outcome,
          row.trace_id,
          row.summary,
        ]
          .map(csvCell)
          .join(','),
      ),
    ].join('\n');
  }

  private async rows(input: AuditSearchInput): Promise<RawAuditRow[]> {
    const values: unknown[] = [input.from.toISOString(), input.to.toISOString()];
    const filters: string[] = ['occurred_at >= $1', 'occurred_at < $2'];

    addFilter(filters, values, 'actor_type', input.actorType);
    addFilter(filters, values, 'actor_id', input.actorId);
    addFilter(filters, values, 'subject_type', input.subjectType);
    addFilter(filters, values, 'subject_id', input.subjectId);
    addFilter(filters, values, 'action', input.action);
    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    values.push(limit);

    const result = await this.database.query(
      `SELECT id, actor_type, actor_id, action, subject_type, subject_id,
              outcome, summary, trace_id, occurred_at
       FROM audit.entries
       WHERE ${filters.join(' AND ')}
       ORDER BY occurred_at DESC, id DESC
       LIMIT $${values.length}`,
      values,
    );
    return result.rows as RawAuditRow[];
  }
}

function addFilter(
  filters: string[],
  values: unknown[],
  column: string,
  value: string | undefined,
): void {
  if (value === undefined || value.length === 0) return;
  values.push(value);
  filters.push(`${column} = $${values.length}`);
}

function toListItem(row: RawAuditRow): AuditListItem {
  return {
    id: String(row.id),
    actorType: row.actor_type,
    actorId: row.actor_id,
    action: row.action,
    subjectType: row.subject_type,
    subjectId: row.subject_id,
    outcome: row.outcome,
    traceId: row.trace_id,
    occurredAt: new Date(row.occurred_at),
  };
}

function validateRange(input: AuditSearchInput): void {
  if (
    Number.isNaN(input.from.getTime()) ||
    Number.isNaN(input.to.getTime()) ||
    input.from >= input.to
  ) {
    throw new Error('from must be before to');
  }
}

function describe(input: AuditSearchInput): string {
  return (
    [
      input.actorType ? `actor=${input.actorType}` : null,
      input.action ? `action=${input.action}` : null,
      input.subjectType ? `subject=${input.subjectType}` : null,
    ]
      .filter(Boolean)
      .join(' ') || 'all entries'
  );
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}
