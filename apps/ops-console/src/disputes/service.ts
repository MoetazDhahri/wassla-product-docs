import type { AuditLog } from '@wassla/audit';
import { assertPermission, type StaffRole } from '@wassla/auth';
import { decisionDeadline, isDecisionOverdue } from './deadline.js';
import type { OpsDisputeDatabase, OpsDisputeTransaction } from './postgres.js';
import {
  DISPUTE_DECISION_LABELS,
  DISPUTE_DECISION_REASONS,
  DISPUTE_DECISIONS,
  DisputeOpsError,
  type DisputeDecision,
  type DisputeDecisionReason,
  type DisputeReason,
  type OpsDisputeDetail,
  type OpsDisputeItem,
} from './types.js';

export interface DisputeOrderActions {
  release(orderId: string, client?: unknown): Promise<void>;
  refund(orderId: string, amountMinor: number, client?: unknown): Promise<void>;
}

export interface OverdueDecisionNotifier {
  alert(input: {
    disputeId: string;
    orderPublicRef: string;
    deadline: Date;
    ageMs: number;
  }): Promise<void>;
}

interface DisputeRow {
  id: string;
  order_id: string;
  public_ref: string;
  seller_id: string;
  reason: DisputeReason;
  status: 'OPENED' | 'DECIDED';
  opened_at: Date;
  refund_amount_minor: string | number | null;
  total_minor: string | number;
  currency: 'EUR' | 'TND';
  description?: string | null;
  buyer_contact?: string | null;
}

interface EventRow {
  id: string;
  type: string;
  from_state: string | null;
  to_state: string | null;
  actor_type: string;
  occurred_at: Date;
}

function minor(value: string | number | null): number | null {
  if (value === null) return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function itemOf(row: DisputeRow, now: Date): OpsDisputeItem {
  const openedAt = row.opened_at;
  return {
    id: row.id,
    orderId: row.order_id,
    publicRef: row.public_ref,
    sellerId: row.seller_id,
    reason: row.reason,
    status: row.status,
    openedAt,
    ageMs: Math.max(0, now.getTime() - openedAt.getTime()),
    decisionDeadline: decisionDeadline(openedAt),
    overdue: isDecisionOverdue(openedAt, now),
    totalMinor: minor(row.total_minor) ?? 0,
    currency: row.currency,
    refundAmountMinor: minor(row.refund_amount_minor),
  };
}

const SELECT_DISPUTE = `SELECT d.id, d.order_id, d.reason, d.status, d.opened_at,
  d.refund_amount_minor, d.description, d.buyer_contact,
  o.public_ref, o.seller_id, o.total_minor, o.currency
  FROM money.disputes d
  JOIN money.orders o ON o.id = d.order_id`;

/**
 * P2-024: the Ops queue and decision path for P2-023 disputes. A decision needs
 * the `disputes:decide` permission and a reason code, calls P1's release/refund
 * in the same transaction, and writes `dispute.decided`.
 */
export class OpsDisputeService {
  constructor(
    private readonly database: OpsDisputeDatabase,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly orders: DisputeOrderActions,
    private readonly clock: () => Date = () => new Date(),
    private readonly overdueNotifier?: OverdueDecisionNotifier,
  ) {}

  async listOpen(limit = 50, now: Date = this.clock()): Promise<OpsDisputeItem[]> {
    const result = await this.database.query(
      `${SELECT_DISPUTE}
       WHERE d.status = 'OPENED'
       ORDER BY d.opened_at ASC, d.id
       LIMIT $1`,
      [Math.min(Math.max(limit, 1), 100)],
    );
    return (result.rows as DisputeRow[]).map((row) => itemOf(row, now));
  }

  async getDetail(input: {
    disputeId: string;
    staffId: string;
    traceId?: string | null;
    now?: Date;
  }): Promise<OpsDisputeDetail | null> {
    const now = input.now ?? this.clock();
    const result = await this.database.query(`${SELECT_DISPUTE} WHERE d.id = $1`, [
      input.disputeId,
    ]);
    const row = result.rows[0] as DisputeRow | undefined;
    if (!row) return null;

    const events = await this.database.query(
      `SELECT id, type, from_state, to_state, actor_type, occurred_at
       FROM money.order_events
       WHERE order_id = $1
       ORDER BY order_seq`,
      [row.order_id],
    );

    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.dispute.viewed',
      subject: { type: 'dispute', id: row.id },
      outcome: 'success',
      summary: 'Viewed dispute case',
      traceId: input.traceId ?? null,
    });

    return {
      ...itemOf(row, now),
      description: row.description ?? null,
      buyerContact: row.buyer_contact ?? null,
      events: (events.rows as EventRow[]).map((event) => ({
        id: event.id,
        type: event.type,
        fromState: event.from_state,
        toState: event.to_state,
        actorType: event.actor_type,
        occurredAt: event.occurred_at,
      })),
    };
  }

  async decide(input: {
    disputeId: string;
    reviewerId: string;
    role: StaffRole;
    outcome: DisputeDecision;
    reasonCode: string;
    refundAmountMinor?: number;
    evidenceIds?: readonly string[];
    note?: string | null;
    traceId?: string | null;
    now?: Date;
  }): Promise<OpsDisputeDetail> {
    assertPermission(input.role, 'disputes:decide');
    if (!(DISPUTE_DECISIONS as readonly string[]).includes(input.outcome)) {
      throw new DisputeOpsError('validation_failed', 'Choose a valid outcome.', 400);
    }
    if (!(DISPUTE_DECISION_REASONS as readonly string[]).includes(input.reasonCode)) {
      throw new DisputeOpsError('validation_failed', 'A reason code is required.', 400);
    }
    const now = input.now ?? this.clock();

    return this.database.transaction(async (tx) => {
      const row = await this.lock(tx, input.disputeId);
      if (row.status !== 'OPENED') {
        throw new DisputeOpsError('invalid_state', 'The dispute is already decided.', 409);
      }

      const total = minor(row.total_minor) ?? 0;
      let refundAmount: number | null = null;
      if (input.outcome === 'FULL_REFUND') {
        refundAmount = total;
      } else if (input.outcome === 'PARTIAL_REFUND') {
        const amount = input.refundAmountMinor;
        if (
          amount === undefined ||
          !Number.isSafeInteger(amount) ||
          amount <= 0 ||
          amount >= total
        ) {
          throw new DisputeOpsError(
            'validation_failed',
            'A partial refund must be above zero and below the order total.',
            400,
          );
        }
        refundAmount = amount;
      }

      if (input.outcome === 'RELEASE') {
        await this.orders.release(row.order_id, tx.raw);
      } else {
        await this.orders.refund(row.order_id, refundAmount ?? total, tx.raw);
      }

      await tx.query(
        `UPDATE money.disputes
         SET status = 'DECIDED', outcome = $2, refund_amount_minor = $3, decided_at = $4,
             decision_reason_code = $5, decision_evidence_ids = $6::jsonb,
             reviewer_id = $7, decision_note = $8
         WHERE id = $1`,
        [
          row.id,
          input.outcome,
          refundAmount,
          now.toISOString(),
          input.reasonCode,
          JSON.stringify(input.evidenceIds ?? []),
          input.reviewerId,
          input.note?.trim() ?? null,
        ],
      );

      await this.audit.record({
        actor: { type: 'staff', id: input.reviewerId },
        action: 'dispute.decided',
        subject: { type: 'dispute', id: row.id },
        outcome: 'success',
        summary: `${input.outcome} (${input.reasonCode}: ${
          DISPUTE_DECISION_LABELS[input.reasonCode as DisputeDecisionReason]
        })`,
        traceId: input.traceId ?? null,
      });

      return {
        ...itemOf({ ...row, status: 'DECIDED', refund_amount_minor: refundAmount }, now),
        description: row.description ?? null,
        buyerContact: row.buyer_contact ?? null,
        events: [],
      };
    });
  }

  /**
   * P2-036: once the five-working-day deadline passes, notify the lead once and
   * stamp `overdue_alerted_at` so a restart does not page again.
   */
  async markOverdue(now: Date = this.clock()): Promise<number> {
    const result = await this.database.query(
      `SELECT d.id, d.opened_at, o.public_ref
       FROM money.disputes d
       JOIN money.orders o ON o.id = d.order_id
       WHERE d.status = 'OPENED' AND d.overdue_alerted_at IS NULL`,
    );
    let alerted = 0;
    for (const row of result.rows as Array<{
      id: string;
      opened_at: Date;
      public_ref: string;
    }>) {
      if (!isDecisionOverdue(row.opened_at, now)) continue;
      const updated = await this.database.query(
        `UPDATE money.disputes SET overdue_alerted_at = $2
         WHERE id = $1 AND overdue_alerted_at IS NULL
         RETURNING id`,
        [row.id, now.toISOString()],
      );
      if (!updated.rows[0]) continue;
      alerted += 1;
      await this.audit.record({
        actor: { type: 'system' },
        action: 'dispute.decision.overdue',
        subject: { type: 'dispute', id: row.id },
        outcome: 'failure',
        summary: 'Decision deadline passed; lead alerted',
        traceId: null,
      });
      if (this.overdueNotifier) {
        await this.overdueNotifier
          .alert({
            disputeId: row.id,
            orderPublicRef: row.public_ref,
            deadline: decisionDeadline(row.opened_at),
            ageMs: Math.max(0, now.getTime() - row.opened_at.getTime()),
          })
          .catch(() => undefined);
      }
    }
    return alerted;
  }

  private async lock(tx: OpsDisputeTransaction, disputeId: string): Promise<DisputeRow> {
    const result = await tx.query(`${SELECT_DISPUTE} WHERE d.id = $1 FOR UPDATE`, [disputeId]);
    const row = result.rows[0] as DisputeRow | undefined;
    if (!row) throw new DisputeOpsError('not_found', 'Dispute not found.', 404);
    return row;
  }
}
