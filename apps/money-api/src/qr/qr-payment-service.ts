import { randomUUID } from 'node:crypto';
import {
  LimitExceededError,
  Money,
  NotFoundError,
  ValidationError,
  topUpPosting,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import type { LedgerRepository } from '../ledger/ledger-repository.js';
import { emitOutbox } from '../orders/events.js';
import type { Clock } from '../platform/clock.js';
import { LEVEL_LIMITS, type KycLevel } from '../platform/limits.js';

export interface QrPaymentRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly reference: string | null;
  readonly status: 'PENDING' | 'PAID' | 'CANCELLED';
  readonly qrPayload: string;
  readonly createdAt: string;
  readonly paidAt: string | null;
}

interface QrPaymentRow {
  id: string;
  seller_id: string;
  amount_minor: number;
  currency: 'EUR' | 'TND';
  reference: string | null;
  status: 'PENDING' | 'PAID' | 'CANCELLED';
  qr_payload: string;
  created_at: string;
  paid_at: string | null;
}

function map(row: QrPaymentRow): QrPaymentRecord {
  return {
    id: row.id,
    sellerId: row.seller_id,
    amountMinor: row.amount_minor,
    currency: row.currency,
    reference: row.reference,
    status: row.status,
    qrPayload: row.qr_payload,
    createdAt: row.created_at,
    paidAt: row.paid_at,
  };
}

/**
 * C-04 QR payment at a point of sale. The seller shows a payload; the buyer's
 * payment credits AVAILABLE delivery-free. Limits and caps still apply.
 */
export class QrPaymentService {
  constructor(
    private readonly db: Db,
    private readonly ledger: LedgerRepository,
    private readonly clock: Clock,
  ) {}

  create(
    sellerId: string,
    input: { amountMinor: number; reference?: string },
  ): QrPaymentRecord {
    const level = this.level(sellerId);
    const limits = LEVEL_LIMITS[level];
    if (level === 'L0' || level === 'L1') {
      throw new LimitExceededError(
        'level',
        'QR payments require KYC level L2 or higher.',
      );
    }
    const amount = Money.of(input.amountMinor, 'EUR');
    if (amount.minor < 100) {
      throw new ValidationError('the minimum QR payment is €1.00');
    }
    if (amount.minor > limits.perOrderMinor) {
      throw new LimitExceededError(
        'per_order',
        'The amount is above the seller per-order limit.',
      );
    }
    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const id = `qrp_${randomUUID()}`;
      this.db
        .prepare(
          `INSERT INTO qr_payments
             (id, seller_id, amount_minor, currency, reference, status,
              qr_payload, created_at)
           VALUES (?, ?, ?, 'EUR', ?, 'PENDING', ?, ?)`,
        )
        .run(
          id,
          sellerId,
          amount.minor,
          input.reference ?? null,
          `wassla://pay/${id}`,
          now.toISOString(),
        );
      emitOutbox(this.db, {
        eventType: 'qr_payment.created',
        aggregateType: 'QR_PAYMENT',
        aggregateId: id,
        aggregateVersion: 0,
        payload: { sellerId, amountMinor: amount.minor },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  pay(id: string): QrPaymentRecord {
    return withTransaction(this.db, () => {
      const payment = this.get(id);
      if (payment.status !== 'PENDING') return payment;
      const now = this.clock.now();
      this.ledger.post(
        topUpPosting({
          topUpId: `qr:${id}`,
          sellerId: payment.sellerId,
          amount: Money.of(payment.amountMinor, payment.currency),
          effectiveAt: now,
        }),
        now,
      );
      this.db
        .prepare(
          "UPDATE qr_payments SET status = 'PAID', paid_at = ? WHERE id = ? AND status = 'PENDING'",
        )
        .run(now.toISOString(), id);
      emitOutbox(this.db, {
        eventType: 'qr_payment.paid',
        aggregateType: 'QR_PAYMENT',
        aggregateId: id,
        aggregateVersion: 0,
        payload: {
          sellerId: payment.sellerId,
          amountMinor: payment.amountMinor,
        },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  cancel(id: string): QrPaymentRecord {
    return withTransaction(this.db, () => {
      const payment = this.get(id);
      if (payment.status !== 'PENDING') return payment;
      this.db
        .prepare(
          "UPDATE qr_payments SET status = 'CANCELLED' WHERE id = ? AND status = 'PENDING'",
        )
        .run(id);
      return this.get(id);
    });
  }

  get(id: string): QrPaymentRecord {
    const row = this.db
      .prepare('SELECT * FROM qr_payments WHERE id = ?')
      .get(id) as unknown as QrPaymentRow | undefined;
    if (row === undefined) throw new NotFoundError(`QR payment ${id}`);
    return map(row);
  }

  list(sellerId: string): readonly QrPaymentRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM qr_payments WHERE seller_id = ? ORDER BY created_at DESC',
      )
      .all(sellerId) as unknown as QrPaymentRow[];
    return rows.map(map);
  }

  private level(sellerId: string): KycLevel {
    const row = this.db
      .prepare('SELECT kyc_level FROM seller_settings WHERE seller_id = ?')
      .get(sellerId) as { kyc_level: KycLevel } | undefined;
    return row?.kyc_level ?? 'L1';
  }
}
