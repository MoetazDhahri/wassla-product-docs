import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpsRiskService, PgOpsRiskDatabase, type RiskOrderActions } from '../../src/index.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);
const NOW = new Date('2026-12-06T10:00:00.000Z');

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Ops risk queue integration', () => {
  let pool: Pool;
  let service: OpsRiskService;
  const calls: string[] = [];
  const orders: RiskOrderActions = {
    clear: async (orderId, client) => {
      calls.push(`clear:${orderId}`);
      await (client as Pool).query(`UPDATE money.orders SET risk_verdict = 'ALLOW' WHERE id = $1`, [
        orderId,
      ]);
    },
    block: async (orderId, reason, client) => {
      calls.push(`block:${orderId}:${reason}`);
      await (client as Pool).query(`UPDATE money.orders SET risk_verdict = 'BLOCK' WHERE id = $1`, [
        orderId,
      ]);
    },
  };

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    const database = new PgOpsRiskDatabase(pool);
    service = new OpsRiskService(database, new AuditLog(database), orders, () => NOW);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createFlaggedOrder(): Promise<string> {
    const sellerId = randomUUID();
    await pool.query(`INSERT INTO auth.users (id, phone_e164, kyc_level) VALUES ($1, $2, 'L1')`, [
      sellerId,
      phone(),
    ]);
    const id = randomUUID();
    await pool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, item_title, unit_price_minor, quantity,
          shipping_minor, total_minor, currency, risk_verdict, risk_reasons,
          created_at, updated_at)
       VALUES ($1, $2, $3, 'PAID_HELD', 'Olive oil', 7000, 1, 1000, 8000, 'EUR',
               'REVIEW', '["RK-04","RK-24"]'::jsonb, $4, $4)`,
      [
        id,
        `RSK-${id.slice(0, 8)}`,
        sellerId,
        new Date(NOW.getTime() - 2 * 60 * 60_000).toISOString(),
      ],
    );
    return id;
  }

  it('lists flagged orders with reasons, records the view and computes the average', async () => {
    const orderId = await createFlaggedOrder();
    const items = await service.listFlagged(50, NOW);
    const item = items.find((entry) => entry.orderId === orderId);
    expect(item).toMatchObject({ reasons: ['RK-04', 'RK-24'], ageMs: 2 * 60 * 60_000 });

    const staffId = randomUUID();
    const detail = await service.getDetail({
      orderId,
      staffId,
      traceId: 'trace-risk-view',
      now: NOW,
    });
    expect(detail?.reasons).toEqual(['RK-04', 'RK-24']);

    const view = await pool.query(
      `SELECT action FROM audit.entries WHERE action = 'ops.risk.case.viewed' AND subject_id = $1`,
      [orderId],
    );
    expect(view.rows[0]).toMatchObject({ action: 'ops.risk.case.viewed' });
    await expect(service.averageTimeToOpen(NOW)).resolves.toBeGreaterThan(0);
  });

  it('clears and blocks with a reason, and refuses a non-writer', async () => {
    const clearOrder = await createFlaggedOrder();
    await service.decide({
      orderId: clearOrder,
      reviewerId: randomUUID(),
      role: 'ops_reviewer',
      decision: 'CLEAR',
      reasonCode: 'K01_FALSE_POSITIVE',
      traceId: 'trace-clear',
      now: NOW,
    });
    expect(calls.at(-1)).toBe(`clear:${clearOrder}`);
    await expect(
      service.decide({
        orderId: clearOrder,
        reviewerId: randomUUID(),
        role: 'ops_reviewer',
        decision: 'BLOCK',
        reasonCode: 'K02_CONFIRMED_FRAUD',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'invalid_state' });

    const blockOrder = await createFlaggedOrder();
    await service.decide({
      orderId: blockOrder,
      reviewerId: randomUUID(),
      role: 'compliance',
      decision: 'BLOCK',
      reasonCode: 'K02_CONFIRMED_FRAUD',
      now: NOW,
    });
    expect(calls.at(-1)).toBe(`block:${blockOrder}:K02_CONFIRMED_FRAUD`);

    await expect(
      service.decide({
        orderId: blockOrder,
        reviewerId: randomUUID(),
        role: 'ops_agent',
        decision: 'CLEAR',
        reasonCode: 'K01_FALSE_POSITIVE',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('refuses a decision without a reason code', async () => {
    const orderId = await createFlaggedOrder();
    await expect(
      service.decide({
        orderId,
        reviewerId: randomUUID(),
        role: 'ops_reviewer',
        decision: 'CLEAR',
        reasonCode: '',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
  });
});
