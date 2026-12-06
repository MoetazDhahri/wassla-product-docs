import { randomInt, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabasePool } from '../../src/db/client.js';
import { migrationDatabaseUrl } from '../../src/db/urls.js';
import type { OrderService } from '../../src/money/orders/order-service.js';
import { TimerService, TimerStore } from '../../src/money/orders/timers.js';
import { Clock } from '../../src/money/platform/clock.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const NOW = new Date('2026-12-06T10:00:00.000Z');

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('timer and queue resilience', () => {
  let pool: Pool;
  let store: TimerStore;
  let calls: number;
  let behavior: 'ok' | 'throw';

  beforeAll(() => {
    pool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-resilience-it',
    });
    store = new TimerStore(pool);
  });

  beforeEach(async () => {
    await pool.query(
      `TRUNCATE money.order_timers, money.order_events, money.outbox,
                money.ledger_lines, money.ledger_postings, money.ledger_accounts,
                money.orders CASCADE`,
    );
    calls = 0;
    behavior = 'ok';
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createTimer(): Promise<{ orderId: string; timerId: string }> {
    const sellerId = randomUUID();
    await pool.query(`INSERT INTO auth.users (id, phone_e164, kyc_level) VALUES ($1, $2, 'L1')`, [
      sellerId,
      phone(),
    ]);
    const orderId = randomUUID();
    await pool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, item_title, unit_price_minor, quantity,
          shipping_minor, total_minor, currency, risk_verdict, created_at, updated_at)
       VALUES ($1, $2, $3, 'AWAITING_PAYMENT', 'Item', 7000, 1, 0, 7000, 'EUR', 'ALLOW',
               now(), now())`,
      [orderId, `RES-${randomUUID().slice(0, 8)}`, sellerId],
    );
    const timerId = randomUUID();
    await pool.query(
      `INSERT INTO money.order_timers (id, order_id, kind, due_at, status, created_at)
       VALUES ($1, $2, 'LINK_EXPIRY', $3, 'PENDING', $4)`,
      [timerId, orderId, NOW.toISOString(), NOW.toISOString()],
    );
    return { orderId, timerId };
  }

  function service(): TimerService {
    const orders = {
      expireOrder: async () => {
        calls += 1;
        if (behavior === 'throw') throw new Error('worker killed mid-job');
      },
    } as unknown as OrderService;
    return new TimerService(pool, new Clock('ACCELERATED', NOW), store, orders);
  }

  async function status(timerId: string): Promise<string> {
    const result = await pool.query(`SELECT status FROM money.order_timers WHERE id = $1`, [
      timerId,
    ]);
    return (result.rows[0] as { status: string }).status;
  }

  it('fires a timer once when two workers race for it', async () => {
    const { timerId } = await createTimer();

    const [left, right] = await Promise.all([service().runDue(), service().runDue()]);

    expect(left.fired + right.fired).toBe(1);
    expect(calls).toBe(1);
    await expect(status(timerId)).resolves.toBe('FIRED');
  });

  it('rolls back a killed worker and lets the next run fire the timer', async () => {
    const { timerId } = await createTimer();
    behavior = 'throw';

    const crashed = await service().runDue();
    expect(crashed.failed).toHaveLength(1);
    expect(crashed.fired).toBe(0);
    await expect(status(timerId)).resolves.toBe('PENDING');

    behavior = 'ok';
    calls = 0;
    const recovered = await service().runDue();
    expect(recovered.fired).toBe(1);
    expect(calls).toBe(1);
    await expect(status(timerId)).resolves.toBe('FIRED');
  });

  it('does not create an event when the transaction is rolled back', async () => {
    const { orderId } = await createTimer();
    behavior = 'throw';
    await service().runDue();

    const events = await pool.query(
      `SELECT count(*)::int AS count FROM money.order_events WHERE order_id = $1`,
      [orderId],
    );
    expect(events.rows[0]).toMatchObject({ count: 0 });
  });
});
