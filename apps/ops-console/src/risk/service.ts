import { randomUUID } from 'node:crypto';
import type { AuditLog } from '@wassla/audit';
import { assertPermission, type StaffRole } from '@wassla/auth';
import type { OpsRiskDatabase } from './postgres.js';
import {
  RISK_DECISION_LABELS,
  RISK_DECISION_REASONS,
  RISK_DECISIONS,
  RiskOpsError,
  type RiskAlert,
  type RiskDecision,
  type RiskDecisionReason,
  type RiskDetail,
} from './types.js';

export interface RiskOrderActions {
  clear(orderId: string, client?: unknown): Promise<void>;
  block(orderId: string, reasonCode: string, client?: unknown): Promise<void>;
}

interface OrderRow {
  id: string;
  public_ref: string;
  seller_id: string;
  total_minor: string | number;
  currency: 'EUR' | 'TND';
  risk_reasons: readonly string[] | null;
  updated_at: Date;
}

interface EventRow {
  type: string;
  actor_type: string;
  occurred_at: Date;
}

function minor(value: string | number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

function alertOf(row: OrderRow, now: Date): RiskAlert {
  return {
    orderId: row.id,
    publicRef: row.public_ref,
    sellerId: row.seller_id,
    totalMinor: minor(row.total_minor),
    currency: row.currency,
    reasons: row.risk_reasons ?? [],
    updatedAt: row.updated_at,
    ageMs: Math.max(0, now.getTime() - row.updated_at.getTime()),
  };
}

const COLUMNS = `id, public_ref, seller_id, total_minor, currency, risk_reasons, updated_at`;

/**
 * P2-034: the Ops risk queue. A case is an order whose risk verdict is REVIEW.
 * The decision calls P1's clear/block path, requires `risk:write`, and is
 * audited; every case open is timed for the average time-to-open metric.
 */
export class OpsRiskService {
  constructor(
    private readonly database: OpsRiskDatabase,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly orders: RiskOrderActions,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async listFlagged(limit = 50, now: Date = this.clock()): Promise<RiskAlert[]> {
    const result = await this.database.query(
      `SELECT ${COLUMNS} FROM money.orders
       WHERE risk_verdict = 'REVIEW'
       ORDER BY updated_at ASC, id
       LIMIT $1`,
      [Math.min(Math.max(limit, 1), 100)],
    );
    return (result.rows as OrderRow[]).map((row) => alertOf(row, now));
  }

  async getDetail(input: {
    orderId: string;
    staffId: string;
    traceId?: string | null;
    now?: Date;
  }): Promise<RiskDetail | null> {
    const now = input.now ?? this.clock();
    const result = await this.database.query(`SELECT ${COLUMNS} FROM money.orders WHERE id = $1`, [
      input.orderId,
    ]);
    const row = result.rows[0] as OrderRow | undefined;
    if (!row) return null;

    const events = await this.database.query(
      `SELECT type, actor_type, occurred_at
       FROM money.order_events WHERE order_id = $1 ORDER BY order_seq`,
      [input.orderId],
    );
    await this.database.query(
      `INSERT INTO ops.risk_views (id, order_id, staff_id, opened_at)
       VALUES ($1, $2, $3, $4)`,
      [randomUUID(), input.orderId, input.staffId, now.toISOString()],
    );
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.risk.case.viewed',
      subject: { type: 'order', id: input.orderId },
      outcome: 'success',
      summary: 'Viewed a risk case',
      traceId: input.traceId ?? null,
    });

    return {
      ...alertOf(row, now),
      events: (events.rows as EventRow[]).map((event) => ({
        type: event.type,
        actorType: event.actor_type,
        occurredAt: event.occurred_at,
      })),
    };
  }

  async decide(input: {
    orderId: string;
    reviewerId: string;
    role: StaffRole;
    decision: RiskDecision;
    reasonCode: string;
    traceId?: string | null;
    now?: Date;
  }): Promise<void> {
    assertPermission(input.role, 'risk:write');
    if (!(RISK_DECISIONS as readonly string[]).includes(input.decision)) {
      throw new RiskOpsError('validation_failed', 'Choose a valid decision.', 400);
    }
    if (!(RISK_DECISION_REASONS as readonly string[]).includes(input.reasonCode)) {
      throw new RiskOpsError('validation_failed', 'A reason code is required.', 400);
    }

    await this.database.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, risk_verdict FROM money.orders WHERE id = $1 FOR UPDATE`,
        [input.orderId],
      );
      const row = result.rows[0] as { id: string; risk_verdict: string } | undefined;
      if (!row) throw new RiskOpsError('not_found', 'Order not found.', 404);
      if (row.risk_verdict !== 'REVIEW') {
        throw new RiskOpsError('invalid_state', 'This case is no longer waiting for review.', 409);
      }

      if (input.decision === 'CLEAR') {
        await this.orders.clear(input.orderId, tx.raw);
      } else {
        await this.orders.block(input.orderId, input.reasonCode, tx.raw);
      }

      await this.audit.record({
        actor: { type: 'staff', id: input.reviewerId },
        action: input.decision === 'CLEAR' ? 'risk.case.cleared' : 'risk.case.blocked',
        subject: { type: 'order', id: input.orderId },
        outcome: 'success',
        summary: `${input.decision} (${input.reasonCode}: ${
          RISK_DECISION_LABELS[input.reasonCode as RiskDecisionReason]
        })`,
        traceId: input.traceId ?? null,
      });
    });
  }

  /** Average milliseconds between the flag and the first Ops open, last 30 days. */
  async averageTimeToOpen(now: Date = this.clock()): Promise<number | null> {
    const result = await this.database.query(
      `SELECT AVG(EXTRACT(EPOCH FROM (v.opened_at - o.updated_at)) * 1000) AS average_ms
       FROM ops.risk_views v
       JOIN money.orders o ON o.id = v.order_id
       WHERE v.opened_at >= $1`,
      [new Date(now.getTime() - 30 * 24 * 60 * 60 * 1_000).toISOString()],
    );
    const value = (result.rows[0] as { average_ms?: string | number | null } | undefined)
      ?.average_ms;
    if (value === null || value === undefined) return null;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
