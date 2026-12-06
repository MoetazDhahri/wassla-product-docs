import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { withTransaction } from '../../db/client.js';
import type { Clock } from '../platform/clock.js';
import type { OrderService } from './order-service.js';

export type TimerKind =
  | 'LINK_EXPIRY'
  | 'PAYMENT_ABANDON'
  | 'BUYER_CANCEL'
  | 'AUTO_CANCEL'
  | 'CONFIRM_WINDOW'
  | 'DELIVERY_ASK'
  | 'MAX_HOLD';

export interface TimerRow {
  readonly id: string;
  readonly order_id: string;
  readonly kind: TimerKind;
  readonly due_at: Date;
}

/**
 * The timer row is the truth; a delayed job is an optimisation and this
 * reconciler is the safety net (ADR-007). Firing re-checks the order state.
 */
export class TimerStore {
  constructor(private readonly pool: Pool) {}

  async schedule(
    client: PoolClient,
    orderId: string,
    kind: TimerKind,
    dueAt: Date,
    now: Date,
  ): Promise<void> {
    await this.cancel(client, orderId, kind);
    await client.query(
      `INSERT INTO money.order_timers
         (id, order_id, kind, due_at, status, created_at)
       VALUES ($1, $2, $3, $4, 'PENDING', $5)`,
      [randomUUID(), orderId, kind, dueAt, now],
    );
  }

  async cancel(client: PoolClient, orderId: string, kind?: TimerKind): Promise<void> {
    if (kind === undefined) {
      await client.query(
        `UPDATE money.order_timers
            SET status = 'CANCELLED'
          WHERE order_id = $1 AND status = 'PENDING'`,
        [orderId],
      );
      return;
    }
    await client.query(
      `UPDATE money.order_timers
          SET status = 'CANCELLED'
        WHERE order_id = $1 AND kind = $2 AND status = 'PENDING'`,
      [orderId, kind],
    );
  }

  async due(now: Date, limit = 100): Promise<readonly TimerRow[]> {
    const { rows } = await this.pool.query<TimerRow>(
      `SELECT id, order_id, kind, due_at
         FROM money.order_timers
        WHERE status = 'PENDING' AND due_at <= $1
        ORDER BY due_at, id
        LIMIT $2`,
      [now, limit],
    );
    return rows;
  }

  async claim(client: PoolClient, id: string, now: Date): Promise<boolean> {
    const result = await client.query(
      `UPDATE money.order_timers
          SET status = 'FIRED', fired_at = $1
        WHERE id = $2 AND status = 'PENDING'`,
      [now, id],
    );
    return result.rowCount === 1;
  }

  async fail(id: string): Promise<void> {
    // A killed worker must not lose the timer. Retry twice, then park it for Ops.
    await this.pool.query(
      `UPDATE money.order_timers
          SET attempts = attempts + 1,
              status = CASE WHEN attempts + 1 >= 3 THEN 'FAILED' ELSE 'PENDING' END
        WHERE id = $1`,
      [id],
    );
  }
}

export interface TimerRunResult {
  readonly fired: number;
  readonly actions: readonly string[];
  readonly failed: readonly string[];
}

export class TimerService {
  constructor(
    private readonly pool: Pool,
    private readonly clock: Clock,
    private readonly store: TimerStore,
    private readonly orders: OrderService,
  ) {}

  async runDue(): Promise<TimerRunResult> {
    const due = await this.store.due(this.clock.now());
    const actions: string[] = [];
    const failed: string[] = [];

    for (const timer of due) {
      try {
        await withTransaction(this.pool, async (client) => {
          const now = this.clock.now();
          if (!(await this.store.claim(client, timer.id, now))) return;
          await this.handle(client, timer.order_id, timer.kind, now);
          actions.push(`${timer.kind}:${timer.order_id}`);
        });
      } catch (error) {
        failed.push(
          `${timer.kind}:${timer.order_id}:${
            error instanceof Error ? error.message : String(error)
          }`,
        );
        await this.store.fail(timer.id);
      }
    }

    return { fired: actions.length, actions, failed };
  }

  private async handle(
    client: PoolClient,
    orderId: string,
    kind: TimerKind,
    now: Date,
  ): Promise<void> {
    switch (kind) {
      case 'LINK_EXPIRY':
        await this.orders.expireOrder(orderId, client);
        break;
      case 'PAYMENT_ABANDON':
        await this.orders.abandonPayment(orderId, client);
        break;
      case 'BUYER_CANCEL':
        await this.orders.emitReminder(orderId, 'buyer_cancel_window_open', now, client);
        break;
      case 'AUTO_CANCEL':
        await this.orders.cancel(orderId, 'SYSTEM', client);
        break;
      case 'CONFIRM_WINDOW':
        await this.orders.autoConfirmAndRelease(orderId, client);
        break;
      case 'DELIVERY_ASK':
        await this.orders.emitReminder(orderId, 'delivery_signal_missing', now, client);
        break;
      case 'MAX_HOLD':
        await this.orders.markMaxHold(orderId, now, client);
        break;
    }
  }
}
