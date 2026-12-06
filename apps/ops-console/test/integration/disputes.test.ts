import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpsDisputeService, type DisputeOrderActions } from '../../src/disputes/service.js';
import { PgOpsDisputeDatabase } from '../../src/disputes/postgres.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);
const NOW = new Date('2026-12-05T10:00:00.000Z');

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Ops dispute queue integration', () => {
  let pool: Pool;
  let database: PgOpsDisputeDatabase;
  let service: OpsDisputeService;
  const calls: Array<{ action: 'release' | 'refund'; orderId: string; amount?: number }> = [];
  const overdueAlerts: Array<{ disputeId: string; orderPublicRef: string }> = [];
  const orders: DisputeOrderActions = {
    release: async (orderId) => {
      calls.push({ action: 'release', orderId });
    },
    refund: async (orderId, amountMinor) => {
      calls.push({ action: 'refund', orderId, amount: amountMinor });
    },
  };

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    database = new PgOpsDisputeDatabase(pool);
    service = new OpsDisputeService(database, new AuditLog(database), orders, () => NOW, {
      alert: async (input) => {
        overdueAlerts.push(input);
      },
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createCase(state = 'OPENED'): Promise<{
    sellerId: string;
    orderId: string;
    disputeId: string;
  }> {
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
       VALUES ($1, $2, $3, 'DISPUTED', 'Olive oil', 7000, 1, 1000, 8000, 'EUR', 'ALLOW',
               now(), now())`,
      [orderId, `DSP-${randomUUID().slice(0, 8)}`, sellerId],
    );
    const disputeId = randomUUID();
    await pool.query(
      `INSERT INTO money.disputes
         (id, order_id, reason, status, opened_at, description, buyer_contact)
       VALUES ($1, $2, 'BROKEN', $3, $4, 'Bottle cracked', 'claire@example.com')`,
      [disputeId, orderId, state, new Date(NOW.getTime() - 2 * 60 * 60_000).toISOString()],
    );
    return { sellerId, orderId, disputeId };
  }

  it('lists open disputes oldest-first with the deadline', async () => {
    const first = await createCase();
    const items = await service.listOpen(50, NOW);
    const item = items.find((entry) => entry.id === first.disputeId);
    expect(item).toMatchObject({
      reason: 'BROKEN',
      status: 'OPENED',
      overdue: false,
    });
    expect(item?.decisionDeadline.toISOString()).toBe('2026-12-11T08:00:00.000Z');
  });

  it('audits the view and decides with a reason, calling the refund flow', async () => {
    const { orderId, disputeId } = await createCase();
    const reviewerId = randomUUID();

    const detail = await service.getDetail({
      disputeId,
      staffId: reviewerId,
      traceId: 'trace-view',
      now: NOW,
    });
    expect(detail?.description).toBe('Bottle cracked');
    const view = await pool.query(
      `SELECT action FROM audit.entries WHERE action = 'ops.dispute.viewed' AND subject_id = $1`,
      [disputeId],
    );
    expect(view.rows[0]).toMatchObject({ action: 'ops.dispute.viewed' });

    await service.decide({
      disputeId,
      reviewerId,
      role: 'ops_reviewer',
      outcome: 'FULL_REFUND',
      reasonCode: 'D02_BUYER_EVIDENCE',
      evidenceIds: ['evidence-1', 'evidence-2'],
      note: 'Photos match the report.',
      traceId: 'trace-decide',
      now: NOW,
    });

    expect(calls.at(-1)).toEqual({ action: 'refund', orderId, amount: 8000 });
    const row = await pool.query(
      `SELECT status, outcome, refund_amount_minor, decided_at,
              decision_reason_code, decision_note, reviewer_id
       FROM money.disputes WHERE id = $1`,
      [disputeId],
    );
    expect(row.rows[0]).toMatchObject({
      status: 'DECIDED',
      outcome: 'FULL_REFUND',
      refund_amount_minor: '8000',
      decision_reason_code: 'D02_BUYER_EVIDENCE',
      decision_note: 'Photos match the report.',
      reviewer_id: reviewerId,
    });
    const audit = await pool.query(
      `SELECT action, summary FROM audit.entries WHERE action = 'dispute.decided' AND subject_id = $1`,
      [disputeId],
    );
    expect(audit.rows[0]?.summary).toContain('FULL_REFUND');
  });

  it('alerts the lead once when the decision deadline passes', async () => {
    const { disputeId } = await createCase();
    await pool.query(`UPDATE money.disputes SET opened_at = $2 WHERE id = $1`, [
      disputeId,
      new Date(NOW.getTime() - 10 * 24 * 60 * 60 * 1_000).toISOString(),
    ]);

    expect(await service.markOverdue(NOW)).toBeGreaterThanOrEqual(1);
    expect(overdueAlerts.some((alert) => alert.disputeId === disputeId)).toBe(true);
    expect(await service.markOverdue(NOW)).toBe(0);
  });

  it('refuses a role without the decision permission and a missing reason', async () => {
    const { disputeId } = await createCase();
    await expect(
      service.decide({
        disputeId,
        reviewerId: randomUUID(),
        role: 'support',
        outcome: 'RELEASE',
        reasonCode: 'D01_SELLER_EVIDENCE',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'forbidden', status: 403 });

    await expect(
      service.decide({
        disputeId,
        reviewerId: randomUUID(),
        role: 'ops_reviewer',
        outcome: 'PARTIAL_REFUND',
        reasonCode: '',
        refundAmountMinor: 1,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
  });

  it('refuses a second decision and an out-of-range partial refund', async () => {
    const { disputeId } = await createCase();
    await expect(
      service.decide({
        disputeId,
        reviewerId: randomUUID(),
        role: 'ops_reviewer',
        outcome: 'PARTIAL_REFUND',
        reasonCode: 'D04_PARTIAL_AGREEMENT',
        refundAmountMinor: 8_000,
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    await service.decide({
      disputeId,
      reviewerId: randomUUID(),
      role: 'ops_reviewer',
      outcome: 'RELEASE',
      reasonCode: 'D01_SELLER_EVIDENCE',
      now: NOW,
    });
    await expect(
      service.decide({
        disputeId,
        reviewerId: randomUUID(),
        role: 'ops_reviewer',
        outcome: 'RELEASE',
        reasonCode: 'D01_SELLER_EVIDENCE',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
  });
});
