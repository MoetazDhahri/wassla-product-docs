import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { assertDifferentReviewer } from '@wassla/auth';
import type { Pool } from 'pg';
import { withTransaction } from '../../db/client.js';
import type { OrderService } from '../orders/order-service.js';

export const DISPUTE_REASONS = [
  'NOT_RECEIVED',
  'NOT_AS_DESCRIBED',
  'BROKEN',
  'CHANGED_MIND',
  'OTHER',
] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

export type OpenDisputeErrorCode =
  'validation_failed' | 'not_found' | 'invalid_state' | 'already_open';

export class DisputeError extends Error {
  constructor(
    readonly code: OpenDisputeErrorCode,
    message: string,
    readonly status: 400 | 404 | 409 | 422,
  ) {
    super(message);
    this.name = 'DisputeError';
  }
}

export interface OpenDisputeInput {
  orderId: string;
  reason: DisputeReason;
  description: string;
  buyerContact: string;
  traceId?: string | null;
  now?: Date;
}

export interface DisputeView {
  id: string;
  orderId: string;
  orderPublicRef: string;
  sellerId: string;
  reason: DisputeReason;
  status: 'OPENED' | 'DECIDED';
  description: string | null;
  openedAt: Date;
  decidedAt: Date | null;
  responseDueAt: Date | null;
  sellerRespondedAt: Date | null;
  noResponse: boolean;
}

export type DisputeEvidenceAuthor = 'BUYER' | 'SELLER' | 'OPS';

export interface DisputeEvidence {
  id: string;
  disputeId: string;
  authorType: DisputeEvidenceAuthor;
  authorId: string | null;
  note: string | null;
  fileIds: readonly string[];
  createdAt: Date;
}

export interface DisputeNotifier {
  disputeOpened(input: {
    disputeId: string;
    sellerId: string;
    orderId: string;
    dueAt: Date;
  }): Promise<void>;
}

/** BR-DSP-02: the seller has 72 hours (simulated when the clock is accelerated). */
export const SELLER_RESPONSE_WINDOW_MS = 72 * 60 * 60 * 1_000;

/** BR-DSP-04: one appeal per side within 48 hours of the decision. */
export const APPEAL_WINDOW_MS = 48 * 60 * 60 * 1_000;

export type AppealSide = 'BUYER' | 'SELLER';

export interface DisputeAppeal {
  id: string;
  disputeId: string;
  side: AppealSide;
  reason: string;
  createdAt: Date;
  reviewerId: string | null;
  assignedAt: Date | null;
  decidedAt: Date | null;
  outcome: string | null;
}

const MAX_DESCRIPTION = 2_000;
const MAX_CONTACT = 255;

/**
 * P2-023: a buyer opens a dispute while the order is SHIPPED or
 * DELIVERED_PENDING. The dispute row and the order's DISPUTED transition commit
 * in one transaction, so release cannot slip between the two writes.
 */
export class DisputeService {
  constructor(
    private readonly pool: Pool,
    private readonly orders: Pick<OrderService, 'markDisputed'>,
    private readonly clock: () => Date = () => new Date(),
    private readonly notifier?: DisputeNotifier,
  ) {}

  async open(input: OpenDisputeInput): Promise<DisputeView> {
    const reason = input.reason;
    if (!(DISPUTE_REASONS as readonly string[]).includes(reason)) {
      throw new DisputeError('validation_failed', 'Choose a valid reason.', 400);
    }
    const description = input.description.trim();
    if (description.length === 0 || description.length > MAX_DESCRIPTION) {
      throw new DisputeError(
        'validation_failed',
        `Describe the problem in 1 to ${MAX_DESCRIPTION} characters.`,
        400,
      );
    }
    const buyerContact = input.buyerContact.trim();
    if (buyerContact.length < 3 || buyerContact.length > MAX_CONTACT) {
      throw new DisputeError('validation_failed', 'A contact is required.', 400);
    }

    const view: DisputeView = await withTransaction(this.pool, async (client) => {
      const orderResult = await client.query(
        `SELECT id, public_ref, seller_id, state
         FROM money.orders
         WHERE id = $1
         FOR UPDATE`,
        [input.orderId],
      );
      const order = orderResult.rows[0] as
        { id: string; public_ref: string; seller_id: string; state: string } | undefined;
      if (!order) throw new DisputeError('not_found', 'Order not found.', 404);
      if (order.state !== 'SHIPPED' && order.state !== 'DELIVERED_PENDING') {
        throw new DisputeError(
          'invalid_state',
          'A dispute can be opened only before the money is released.',
          409,
        );
      }

      const existing = await client.query(`SELECT id FROM money.disputes WHERE order_id = $1`, [
        input.orderId,
      ]);
      if (existing.rows[0]) {
        throw new DisputeError('already_open', 'A dispute is already open.', 409);
      }

      await this.orders.markDisputed(input.orderId, client);

      const disputeId = randomUUID();
      const openedAt = input.now ?? this.clock();
      const responseDueAt = new Date(openedAt.getTime() + SELLER_RESPONSE_WINDOW_MS);
      await client.query(
        `INSERT INTO money.disputes
           (id, order_id, reason, status, opened_at, description, buyer_contact,
            response_due_at)
         VALUES ($1, $2, $3, 'OPENED', $4, $5, $6, $7)`,
        [
          disputeId,
          input.orderId,
          reason,
          openedAt.toISOString(),
          description,
          buyerContact,
          responseDueAt.toISOString(),
        ],
      );

      await new AuditLog({
        query: (text: string, values?: readonly unknown[]) =>
          client.query(text, values ? [...values] : undefined),
      }).record({
        actor: { type: 'buyer' },
        action: 'dispute.opened',
        subject: { type: 'order', id: input.orderId },
        outcome: 'success',
        summary: `Dispute opened: ${reason}`,
        traceId: input.traceId ?? null,
      });

      return {
        id: disputeId,
        orderId: order.id,
        orderPublicRef: order.public_ref,
        sellerId: order.seller_id,
        reason,
        status: 'OPENED',
        description,
        openedAt,
        decidedAt: null,
        responseDueAt,
        sellerRespondedAt: null,
        noResponse: false,
      };
    });

    if (this.notifier) {
      await this.notifier
        .disputeOpened({
          disputeId: view.id,
          sellerId: view.sellerId,
          orderId: view.orderId,
          dueAt: view.responseDueAt ?? new Date(),
        })
        .catch(() => undefined);
    }

    return view;
  }

  /** Both sides can add notes and photo ids until the case is decided. */
  async addEvidence(input: {
    disputeId: string;
    authorType: DisputeEvidenceAuthor;
    authorId?: string | null;
    note?: string | null;
    fileIds?: readonly string[];
    traceId?: string | null;
  }): Promise<DisputeEvidence> {
    const note = input.note?.trim() ?? null;
    const fileIds = [...(input.fileIds ?? [])];
    if ((note === null || note.length === 0) && fileIds.length === 0) {
      throw new DisputeError('validation_failed', 'Add a note or at least one file.', 400);
    }
    if (note !== null && note.length > MAX_DESCRIPTION) {
      throw new DisputeError('validation_failed', 'The note is too long.', 400);
    }
    if (fileIds.length > 10) {
      throw new DisputeError('validation_failed', 'At most 10 files per entry.', 400);
    }

    return withTransaction(this.pool, async (client) => {
      const disputeResult = await client.query(
        `SELECT id, status FROM money.disputes WHERE id = $1 FOR UPDATE`,
        [input.disputeId],
      );
      const dispute = disputeResult.rows[0] as
        { id: string; status: 'OPENED' | 'DECIDED' } | undefined;
      if (!dispute) throw new DisputeError('not_found', 'Dispute not found.', 404);
      if (dispute.status !== 'OPENED') {
        throw new DisputeError('invalid_state', 'The dispute is already decided.', 409);
      }

      const evidenceId = randomUUID();
      const createdAt = this.clock();
      await client.query(
        `INSERT INTO money.dispute_evidence
           (id, dispute_id, author_type, author_id, note, file_ids, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          evidenceId,
          input.disputeId,
          input.authorType,
          input.authorId ?? null,
          note,
          JSON.stringify(fileIds),
          createdAt.toISOString(),
        ],
      );

      if (input.authorType === 'SELLER') {
        await client.query(
          `UPDATE money.disputes
           SET seller_responded_at = COALESCE(seller_responded_at, $2),
               seller_no_response_at = NULL
           WHERE id = $1`,
          [input.disputeId, createdAt.toISOString()],
        );
      }

      await new AuditLog({
        query: (text: string, values?: readonly unknown[]) =>
          client.query(text, values ? [...values] : undefined),
      }).record({
        actor: {
          type:
            input.authorType === 'SELLER'
              ? 'seller'
              : input.authorType === 'BUYER'
                ? 'buyer'
                : 'staff',
          ...(input.authorId ? { id: input.authorId } : {}),
        },
        action: 'dispute.evidence.added',
        subject: { type: 'dispute', id: input.disputeId },
        outcome: 'success',
        summary: `Evidence added by ${input.authorType}`,
        traceId: input.traceId ?? null,
      });

      return {
        id: evidenceId,
        disputeId: input.disputeId,
        authorType: input.authorType,
        authorId: input.authorId ?? null,
        note,
        fileIds,
        createdAt,
      };
    });
  }

  /** Marks sellers who missed the 72-hour window; safe to run repeatedly. */
  async markNoResponse(now: Date = this.clock()): Promise<number> {
    const result = await this.pool.query(
      `UPDATE money.disputes
       SET seller_no_response_at = $1
       WHERE status = 'OPENED'
         AND response_due_at IS NOT NULL
         AND response_due_at <= $1
         AND seller_responded_at IS NULL
         AND seller_no_response_at IS NULL
       RETURNING id, order_id`,
      [now.toISOString()],
    );
    for (const row of result.rows as Array<{ id: string; order_id: string }>) {
      await new AuditLog({
        query: (text, values) => this.pool.query(text, values ? [...values] : undefined),
      }).record({
        actor: { type: 'system' },
        action: 'dispute.seller.no_response',
        subject: { type: 'dispute', id: row.id },
        outcome: 'failure',
        summary: 'Seller did not respond within 72 hours',
        traceId: null,
      });
    }
    return result.rows.length;
  }

  /** The Ops queue reads this immediately; oldest first. */
  async listOpen(limit = 50): Promise<DisputeView[]> {
    const result = await this.pool.query(
      `SELECT d.id, d.order_id, d.reason, d.status, d.description, d.opened_at,
              d.decided_at, d.response_due_at, d.seller_responded_at,
              d.seller_no_response_at, o.public_ref, o.seller_id
       FROM money.disputes d
       JOIN money.orders o ON o.id = d.order_id
       WHERE d.status = 'OPENED'
       ORDER BY d.opened_at ASC, d.id
       LIMIT $1`,
      [Math.min(Math.max(limit, 1), 100)],
    );
    return (
      result.rows as Array<{
        id: string;
        order_id: string;
        reason: DisputeReason;
        status: 'OPENED' | 'DECIDED';
        description: string | null;
        opened_at: Date;
        decided_at: Date | null;
        response_due_at: Date | null;
        seller_responded_at: Date | null;
        seller_no_response_at: Date | null;
        public_ref: string;
        seller_id: string;
      }>
    ).map((row) => ({
      id: row.id,
      orderId: row.order_id,
      orderPublicRef: row.public_ref,
      sellerId: row.seller_id,
      reason: row.reason,
      status: row.status,
      description: row.description,
      openedAt: row.opened_at,
      decidedAt: row.decided_at,
      responseDueAt: row.response_due_at,
      sellerRespondedAt: row.seller_responded_at,
      noResponse: row.seller_no_response_at !== null,
    }));
  }

  /** One appeal per side, only within 48 hours of the decision. */
  async requestAppeal(input: {
    disputeId: string;
    side: AppealSide;
    reason: string;
    requestedBy?: string | null;
    traceId?: string | null;
    now?: Date;
  }): Promise<DisputeAppeal> {
    const reason = input.reason.trim();
    if (reason.length === 0 || reason.length > 1_000) {
      throw new DisputeError('validation_failed', 'A reason is required.', 400);
    }
    if (input.side !== 'BUYER' && input.side !== 'SELLER') {
      throw new DisputeError('validation_failed', 'Choose a valid side.', 400);
    }
    const now = input.now ?? this.clock();

    return withTransaction(this.pool, async (client) => {
      const disputeResult = await client.query(
        `SELECT id, status, decided_at FROM money.disputes WHERE id = $1 FOR UPDATE`,
        [input.disputeId],
      );
      const dispute = disputeResult.rows[0] as
        { id: string; status: string; decided_at: Date | null } | undefined;
      if (!dispute) throw new DisputeError('not_found', 'Dispute not found.', 404);
      if (dispute.status !== 'DECIDED' || dispute.decided_at === null) {
        throw new DisputeError('invalid_state', 'Only a decided dispute can be appealed.', 409);
      }
      if (now.getTime() - dispute.decided_at.getTime() > APPEAL_WINDOW_MS) {
        throw new DisputeError('invalid_state', 'The 48-hour appeal window has passed.', 409);
      }

      const existing = await client.query(
        `SELECT id FROM money.dispute_appeals WHERE dispute_id = $1 AND side = $2`,
        [input.disputeId, input.side],
      );
      if (existing.rows[0]) {
        throw new DisputeError('already_open', 'This side already appealed.', 409);
      }

      const appealId = randomUUID();
      await client.query(
        `INSERT INTO money.dispute_appeals
           (id, dispute_id, side, requested_by, reason, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          appealId,
          input.disputeId,
          input.side,
          input.requestedBy ?? null,
          reason,
          now.toISOString(),
        ],
      );
      await new AuditLog({
        query: (text: string, values?: readonly unknown[]) =>
          client.query(text, values ? [...values] : undefined),
      }).record({
        actor: { type: input.side === 'BUYER' ? 'buyer' : 'seller' },
        action: 'dispute.appeal.requested',
        subject: { type: 'dispute', id: input.disputeId },
        outcome: 'success',
        summary: `Appeal requested by ${input.side}`,
        traceId: input.traceId ?? null,
      });

      return {
        id: appealId,
        disputeId: input.disputeId,
        side: input.side,
        reason,
        createdAt: now,
        reviewerId: null,
        assignedAt: null,
        decidedAt: null,
        outcome: null,
      };
    });
  }

  /** AT22: the appeal reviewer must differ from the first decider. */
  async assignAppeal(input: {
    appealId: string;
    reviewerId: string;
    traceId?: string | null;
  }): Promise<void> {
    await withTransaction(this.pool, async (client) => {
      const result = await client.query(
        `SELECT a.id, a.reviewer_id, a.dispute_id, d.reviewer_id AS first_reviewer
         FROM money.dispute_appeals a
         JOIN money.disputes d ON d.id = a.dispute_id
         WHERE a.id = $1
         FOR UPDATE OF a`,
        [input.appealId],
      );
      const row = result.rows[0] as
        | {
            id: string;
            reviewer_id: string | null;
            dispute_id: string;
            first_reviewer: string | null;
          }
        | undefined;
      if (!row) throw new DisputeError('not_found', 'Appeal not found.', 404);
      if (row.reviewer_id !== null) {
        throw new DisputeError('invalid_state', 'The appeal is already assigned.', 409);
      }

      assertDifferentReviewer(row.first_reviewer ?? '', input.reviewerId);

      await client.query(
        `UPDATE money.dispute_appeals
         SET reviewer_id = $2, assigned_at = now()
         WHERE id = $1`,
        [row.id, input.reviewerId],
      );
      await new AuditLog({
        query: (text: string, values?: readonly unknown[]) =>
          client.query(text, values ? [...values] : undefined),
      }).record({
        actor: { type: 'staff', id: input.reviewerId },
        action: 'dispute.appeal.assigned',
        subject: { type: 'dispute', id: row.dispute_id },
        outcome: 'success',
        summary: 'Appeal assigned to a different reviewer',
        traceId: input.traceId ?? null,
      });
    });
  }
}
