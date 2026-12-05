import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgOpsOrderRepository } from '../../src/orders/postgres-repository.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Ops order repository integration', () => {
  let pool: Pool;
  let repository: PgOpsOrderRepository;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    repository = new PgOpsOrderRepository(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(): Promise<string> {
    const id = randomUUID();
    await pool.query(`INSERT INTO auth.users (id, phone_e164, kyc_level) VALUES ($1, $2, 'L1')`, [
      id,
      phone(),
    ]);
    return id;
  }

  async function createOrder(sellerId: string): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, item_title, unit_price_minor, quantity,
          shipping_minor, total_minor, currency, risk_verdict, created_at, updated_at)
       VALUES ($1, $2, $3, 'PAID_HELD', 'Chemise', 7000, 1, 1000, 8000, 'EUR', 'REVIEW',
               now() - interval '2 hours', now())`,
      [id, `IT-${randomUUID().slice(0, 8)}`, sellerId],
    );
    return id;
  }

  async function addEvent(
    orderId: string,
    seq: number,
    type: string,
    occurredAt: string,
  ): Promise<void> {
    await pool.query(
      `INSERT INTO money.order_events
         (id, order_id, order_seq, type, from_state, to_state, actor_type, actor_id,
          order_version_after, occurred_at, row_hash)
       VALUES ($1, $2, $3, $4, NULL, 'PAID_HELD', 'SYSTEM', NULL, $3, $5, $6)`,
      [randomUUID(), orderId, seq, type, occurredAt, `hash-${seq}-${randomUUID()}`],
    );
  }

  async function addPosting(orderId: string, sellerId: string): Promise<void> {
    const suffix = randomUUID().slice(0, 8);
    const debitAccount = randomUUID();
    const creditAccount = randomUUID();
    await pool.query(
      `INSERT INTO money.ledger_accounts
         (id, code, name, account_type, normal_side, owner_type, owner_id, currency)
       VALUES ($1, $2, 'PSP cash', 'ASSET', 'DEBIT', 'PLATFORM', NULL, 'EUR'),
              ($3, $4, 'Seller held', 'LIABILITY', 'CREDIT', 'SELLER', $5, 'EUR')`,
      [debitAccount, `PSP_${suffix}`, creditAccount, `HELD_${suffix}`, sellerId],
    );
    const postingId = randomUUID();
    await pool.query(
      `INSERT INTO money.ledger_postings
         (id, kind, idempotency_ref, order_id, currency, debit_total_minor,
          credit_total_minor, line_count, effective_at)
       VALUES ($1, 'PAYMENT_CAPTURED', $2, $3, 'EUR', 8000, 8000, 2, now())`,
      [postingId, `idem-${suffix}`, orderId],
    );
    await pool.query(
      `INSERT INTO money.ledger_lines
         (id, posting_id, line_no, account_id, direction, amount_minor, currency)
       VALUES ($1, $3, 1, $4, 'DEBIT', 8000, 'EUR'),
              ($2, $3, 2, $5, 'CREDIT', 8000, 'EUR')`,
      [randomUUID(), randomUUID(), postingId, debitAccount, creditAccount],
    );
  }

  it('filters, loads the timeline and postings, and audits the view', async () => {
    const sellerId = await createSeller();
    const orderId = await createOrder(sellerId);
    await addEvent(orderId, 2, 'order.paid', '2026-12-05T09:30:00.000Z');
    await addEvent(orderId, 1, 'order.created', '2026-12-05T09:00:00.000Z');
    await addPosting(orderId, sellerId);

    const page = await repository.list({
      filter: { sellerId, state: 'PAID_HELD', minTotalMinor: 8_000 },
      limit: 25,
      offset: 0,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.publicRef).toMatch(/^IT-/);

    const staffId = randomUUID();
    const detail = await repository.getDetail({
      orderId,
      staffId,
      traceId: 'trace-ops-order-1',
    });
    expect(detail?.events.map((event) => event.orderSeq)).toEqual([1, 2]);
    expect(detail?.postings[0]?.lines).toHaveLength(2);

    const audit = await pool.query(
      `SELECT actor_type, actor_id, action, subject_id, trace_id
       FROM audit.entries
       WHERE subject_id = $1 AND action = 'ops.order.viewed'`,
      [orderId],
    );
    expect(audit.rows[0]).toMatchObject({
      actor_type: 'staff',
      actor_id: staffId,
      subject_id: orderId,
      trace_id: 'trace-ops-order-1',
    });
  });

  it('returns null for a missing order without writing an audit entry', async () => {
    const missing = randomUUID();
    await expect(
      repository.getDetail({ orderId: missing, staffId: randomUUID() }),
    ).resolves.toBeNull();
    const audit = await pool.query(
      `SELECT count(*)::int AS count FROM audit.entries WHERE subject_id = $1`,
      [missing],
    );
    expect(audit.rows[0]?.count).toBe(0);
  });

  it('lists 1,000 orders under the two-second budget', async () => {
    const sellerId = await createSeller();
    const prefix = randomUUID().slice(0, 8);
    await pool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, item_title, unit_price_minor, quantity,
          shipping_minor, total_minor, currency, risk_verdict, created_at, updated_at)
       SELECT gen_random_uuid(), $1 || '-' || g, $2, 'PAID_HELD', 'Perf item', 1000, 1,
              0, 1000, 'EUR', 'ALLOW', now() - (g || ' minutes')::interval, now()
       FROM generate_series(1, 1000) AS g`,
      [prefix, sellerId],
    );

    const started = performance.now();
    const page = await repository.list({
      filter: { sellerId },
      limit: 25,
      offset: 0,
    });
    const elapsed = performance.now() - started;

    expect(page.total).toBe(1_000);
    expect(page.items).toHaveLength(25);
    expect(elapsed).toBeLessThan(2_000);
  });
});
