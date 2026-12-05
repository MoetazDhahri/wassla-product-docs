import { redactText } from '@wassla/observability';

export const ACTOR_TYPES = ['seller', 'buyer', 'staff', 'agent', 'system', 'partner'] as const;

export type AuditActorType = (typeof ACTOR_TYPES)[number];
export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface AuditActor {
  type: AuditActorType;
  id?: string | null;
}

export interface AuditSubject {
  type: string;
  id: string;
}

export interface AuditEntryInput {
  actor: AuditActor;
  action: string;
  subject?: AuditSubject | null;
  outcome: AuditOutcome;
  summary?: string;
  traceId?: string | null;
  /** Required for agent actors (BR-AI-11). */
  tool?: string | null;
  /** Required for agent actors (BR-AI-11). */
  modelVersion?: string | null;
  occurredAt?: Date;
}

export interface AuditRow {
  id: string;
  actor_type: AuditActorType;
  actor_id: string | null;
  action: string;
  subject_type: string | null;
  subject_id: string | null;
  outcome: AuditOutcome;
  summary: string;
  trace_id: string | null;
  tool: string | null;
  model_version: string | null;
  occurred_at: Date;
}

export interface AuditQueryInput {
  subjectType: string;
  subjectId: string;
  from: Date;
  to: Date;
  limit?: number;
}

export interface AuditDatabase {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

export class AuditValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuditValidationError';
  }
}

export interface AuditLogOptions {
  clock?: () => Date;
}

const ACTION_PATTERN = /^[a-z][a-z0-9_.:-]{2,99}$/;
const MAX_SUMMARY_LENGTH = 1_000;

/**
 * The single audit writer for every module. The database trigger rejects
 * UPDATE/DELETE; this service only offers INSERT and read operations.
 */
export class AuditLog {
  private readonly clock: () => Date;

  constructor(
    private readonly database: AuditDatabase,
    options: AuditLogOptions = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
  }

  async record(input: AuditEntryInput): Promise<{ id: string }> {
    validateActor(input.actor);
    validateOutcome(input.outcome);
    if (!ACTION_PATTERN.test(input.action)) {
      throw new AuditValidationError('action must be a lowercase dotted/colon identifier');
    }

    const isAgent = input.actor.type === 'agent';
    if (isAgent && (!input.tool || !input.modelVersion)) {
      throw new AuditValidationError('agent actions require tool and modelVersion (BR-AI-11)');
    }
    if (!isAgent && (input.tool || input.modelVersion)) {
      throw new AuditValidationError('tool and modelVersion are only valid for agent actors');
    }

    const summary = redactText(input.summary ?? '').slice(0, MAX_SUMMARY_LENGTH);
    const occurredAt = input.occurredAt ?? this.clock();

    const result = await this.database.query(
      `INSERT INTO audit.entries
         (actor_type, actor_id, action, subject_type, subject_id, outcome, summary, trace_id, tool, model_version, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        input.actor.type,
        input.actor.id ?? null,
        input.action,
        input.subject?.type ?? null,
        input.subject?.id ?? null,
        input.outcome,
        summary,
        input.traceId ?? null,
        input.tool ?? null,
        input.modelVersion ?? null,
        occurredAt.toISOString(),
      ],
    );

    const row = result.rows[0] as { id: string } | undefined;
    if (!row) throw new Error('audit insert returned no id');
    return { id: String(row.id) };
  }

  async query(input: AuditQueryInput): Promise<AuditRow[]> {
    if (!input.subjectType || !input.subjectId) {
      throw new AuditValidationError('subjectType and subjectId are required');
    }
    if (
      Number.isNaN(input.from.getTime()) ||
      Number.isNaN(input.to.getTime()) ||
      input.from >= input.to
    ) {
      throw new AuditValidationError('from must be before to');
    }

    const limit = Math.min(Math.max(input.limit ?? 50, 1), 200);
    const result = await this.database.query(
      `SELECT id, actor_type, actor_id, action, subject_type, subject_id,
              outcome, summary, trace_id, tool, model_version, occurred_at
       FROM audit.entries
       WHERE subject_type = $1
         AND subject_id = $2
         AND occurred_at >= $3
         AND occurred_at < $4
       ORDER BY occurred_at DESC, id DESC
       LIMIT $5`,
      [input.subjectType, input.subjectId, input.from.toISOString(), input.to.toISOString(), limit],
    );

    return result.rows as AuditRow[];
  }

  /** Every Ops read of seller data must call this (BR-SEC-05). */
  async recordOpsRead(input: {
    staffId: string;
    sellerId: string;
    traceId?: string | null;
  }): Promise<{ id: string }> {
    return this.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.seller.read',
      subject: { type: 'seller', id: input.sellerId },
      outcome: 'success',
      summary: 'Ops opened seller record',
      traceId: input.traceId ?? null,
    });
  }

  /** Every sandbox control must call this (BR-SEC-05). */
  async recordSandboxControl(input: {
    staffId: string;
    control: string;
    traceId?: string | null;
  }): Promise<{ id: string }> {
    return this.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'sandbox.control',
      subject: { type: 'sandbox', id: input.control },
      outcome: 'success',
      summary: `Sandbox control: ${input.control}`,
      traceId: input.traceId ?? null,
    });
  }
}

function validateActor(actor: AuditActor): void {
  if (!ACTOR_TYPES.includes(actor.type)) {
    throw new AuditValidationError(`unknown actor type: ${String(actor.type)}`);
  }
}

function validateOutcome(outcome: AuditOutcome): void {
  if (!['success', 'failure', 'denied'].includes(outcome)) {
    throw new AuditValidationError(`unknown outcome: ${String(outcome)}`);
  }
}
