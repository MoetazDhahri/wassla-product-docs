import { randomInt, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabasePool } from '../../src/db/client.js';
import { migrationDatabaseUrl } from '../../src/db/urls.js';
import { DisputeReviewService } from '../../src/money/disputes/review-service.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const NOW = new Date('2026-12-06T10:00:00.000Z');

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('dispute review integration', () => {
  let pool: Pool;
  let service: DisputeReviewService;

  beforeAll(() => {
    pool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-dispute-review-it',
    });
    service = new DisputeReviewService(pool, () => NOW);
  });

  beforeEach(async () => {
    await pool.query(
      `TRUNCATE risk.cases, money.disputes, money.order_events, money.order_timers,
                money.ledger_lines, money.ledger_postings, money.ledger_accounts,
                money.outbox, money.orders CASCADE`,
    );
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
       VALUES ($1, $2, $3, 'PAID_HELD', 'Item', 7000, 1, 0, 7000, 'EUR', 'ALLOW', now(), now())`,
      [id, `DR-${randomUUID().slice(0, 8)}`, sellerId],
    );
    return id;
  }

  async function addDispute(
    orderId: string,
    input: {
      reason?: 'NOT_RECEIVED' | 'BROKEN';
      outcome?: 'RELEASE' | 'FULL_REFUND';
      buyerContact?: string;
    } = {},
  ): Promise<void> {
    await pool.query(
      `INSERT INTO money.disputes
         (id, order_id, reason, status, outcome, opened_at, decided_at, buyer_contact)
       VALUES ($1, $2, $3, 'DECIDED', $4, $5, $5, $6)`,
      [
        randomUUID(),
        orderId,
        input.reason ?? 'BROKEN',
        input.outcome ?? 'FULL_REFUND',
        NOW.toISOString(),
        input.buyerContact ?? 'claire@example.com',
      ],
    );
  }

  it('opens a seller review after three lost disputes and writes the case and audit', async () => {
    const sellerId = await createSeller();
    for (let index = 0; index < 5; index += 1) {
      const orderId = await createOrder(sellerId);
      if (index < 3) await addDispute(orderId);
    }

    const review = await service.startSellerReview({
      sellerId,
      traceId: 'trace-review',
    });
    expect(review.metrics.shouldReview).toBe(true);

    const row = await pool.query(
      `SELECT subject_id, status, reasons FROM risk.cases WHERE id = $1`,
      [review.caseId],
    );
    expect(row.rows[0]).toMatchObject({ subject_id: sellerId, status: 'OPEN' });
    const audit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action = 'seller.review.started'`,
      [sellerId],
    );
    expect(audit.rows[0]).toBeTruthy();
  });

  it('blocks a buyer after three contradicted not-received disputes', async () => {
    const sellerId = await createSeller();
    const buyer = `claire-${randomUUID().slice(0, 6)}@example.com`;
    for (let index = 0; index < 3; index += 1) {
      const orderId = await createOrder(sellerId);
      await addDispute(orderId, {
        reason: 'NOT_RECEIVED',
        outcome: 'RELEASE',
        buyerContact: buyer,
      });
    }

    const metrics = await service.buyerMetrics(buyer);
    expect(metrics).toMatchObject({ contradictedNotReceived: 3, shouldBlock: true });
    await service.blockBuyer({ buyerKey: buyer, traceId: 'trace-block' });
    await expect(service.isBuyerBlocked(buyer)).resolves.toBe(true);
    await expect(service.listCases('BLOCKED')).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ subjectId: buyer })]),
    );
  });

  it('refuses a review or block before the thresholds', async () => {
    const sellerId = await createSeller();
    await createOrder(sellerId);
    await expect(service.startSellerReview({ sellerId })).rejects.toMatchObject({
      code: 'requirements_not_met',
    });
    await expect(service.blockBuyer({ buyerKey: 'new@example.com' })).rejects.toMatchObject({
      code: 'requirements_not_met',
    });
  });
});
