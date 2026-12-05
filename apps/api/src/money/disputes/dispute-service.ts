import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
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

    return withTransaction(this.pool, async (client) => {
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
      await client.query(
        `INSERT INTO money.disputes
           (id, order_id, reason, status, opened_at, description, buyer_contact)
         VALUES ($1, $2, $3, 'OPENED', $4, $5, $6)`,
        [disputeId, input.orderId, reason, openedAt.toISOString(), description, buyerContact],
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
      };
    });
  }

  /** The Ops queue reads this immediately; oldest first. */
  async listOpen(limit = 50): Promise<DisputeView[]> {
    const result = await this.pool.query(
      `SELECT d.id, d.order_id, d.reason, d.status, d.description, d.opened_at,
              d.decided_at, o.public_ref, o.seller_id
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
    }));
  }
}
