import { randomUUID } from 'node:crypto';
import { withTransaction, type Db } from '../db/database.js';
import type { Clock } from '../platform/clock.js';
import type { OrderService } from './order-service.js';

export type TimerKind =
  | 'LINK_EXPIRY'
  | 'PAYMENT_ABANDON'
  | 'BUYER_CANCEL'
  | 'AUTO_CANCEL'
  | 'CONFIRM_WINDOW'
  | 'DELIVERY_ASK'
  | 'DELIVERY_REVIEW'
  | 'MAX_HOLD';

export interface TimerRow {
  readonly id: string;
  readonly order_id: string;
  readonly kind: TimerKind;
  readonly due_at: string;
}

/**
 * The timer row is the truth; a delayed job is an optimisation and this
 * reconciler is the safety net (ADR-007). Firing re-checks the order state.
 */
export class TimerStore {
  constructor(private readonly db: Db) {}

  schedule(orderId: string, kind: TimerKind, dueAt: Date): void {
    this.cancel(orderId, kind);
    this.db
      .prepare(
        `INSERT INTO order_timers (id, order_id, kind, due_at, status, created_at)
         VALUES (?, ?, ?, ?, 'PENDING', ?)`,
      )
      .run(
        `tmr_${randomUUID()}`,
        orderId,
        kind,
        dueAt.toISOString(),
        new Date().toISOString(),
      );
  }

  cancel(orderId: string, kind?: TimerKind): void {
    if (kind === undefined) {
      this.db
        .prepare(
          `UPDATE order_timers SET status = 'CANCELLED'
            WHERE order_id = ? AND status = 'PENDING'`,
        )
        .run(orderId);
      return;
    }
    this.db
      .prepare(
        `UPDATE order_timers SET status = 'CANCELLED'
          WHERE order_id = ? AND kind = ? AND status = 'PENDING'`,
      )
      .run(orderId, kind);
  }

  due(now: Date, limit = 100): readonly TimerRow[] {
    return this.db
      .prepare(
        `SELECT id, order_id, kind, due_at
           FROM order_timers
          WHERE status = 'PENDING' AND due_at <= ?
          ORDER BY due_at, rowid
          LIMIT ?`,
      )
      .all(now.toISOString(), limit) as unknown as TimerRow[];
  }

  claim(id: string, now: Date): boolean {
    const result = this.db
      .prepare(
        `UPDATE order_timers SET status = 'FIRED', fired_at = ?
          WHERE id = ? AND status = 'PENDING'`,
      )
      .run(now.toISOString(), id);
    return result.changes === 1;
  }

  fail(id: string): void {
    this.db
      .prepare("UPDATE order_timers SET status = 'FAILED' WHERE id = ?")
      .run(id);
  }
}

export interface TimerRunResult {
  readonly fired: number;
  readonly actions: readonly string[];
  readonly failed: readonly string[];
}

export class TimerService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
    private readonly store: TimerStore,
    private readonly orders: OrderService,
  ) {}

  runDue(): TimerRunResult {
    const due = this.store.due(this.clock.now());
    const actions: string[] = [];
    const failed: string[] = [];

    for (const timer of due) {
      try {
        withTransaction(this.db, () => {
          const now = this.clock.now();
          if (!this.store.claim(timer.id, now)) return;
          this.handle(timer.order_id, timer.kind, now);
          actions.push(`${timer.kind}:${timer.order_id}`);
        });
      } catch (error) {
        failed.push(
          `${timer.kind}:${timer.order_id}:${error instanceof Error ? error.message : String(error)}`,
        );
        this.store.fail(timer.id);
      }
    }

    return { fired: actions.length, actions, failed };
  }

  private handle(orderId: string, kind: TimerKind, now: Date): void {
    switch (kind) {
      case 'LINK_EXPIRY':
        this.orders.expireOrder(orderId);
        break;
      case 'PAYMENT_ABANDON':
        this.orders.abandonPayment(orderId);
        break;
      case 'BUYER_CANCEL':
        this.orders.emitReminder(orderId, 'buyer_cancel_window_open', now);
        break;
      case 'AUTO_CANCEL':
        this.orders.cancel(orderId, 'SYSTEM');
        break;
      case 'CONFIRM_WINDOW':
        this.orders.autoConfirmAndRelease(orderId);
        break;
      case 'DELIVERY_ASK':
        this.orders.emitReminder(orderId, 'delivery_signal_missing', now);
        this.store.schedule(
          orderId,
          'DELIVERY_REVIEW',
          new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
        );
        break;
      case 'DELIVERY_REVIEW':
        this.orders.markNoDeliverySignal(orderId, now);
        break;
      case 'MAX_HOLD':
        this.orders.markMaxHold(orderId, now);
        break;
    }
  }
}
