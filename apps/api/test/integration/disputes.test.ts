import { randomInt, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabasePool } from '../../src/db/client.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';
import { DisputeService } from '../../src/money/disputes/dispute-service.js';
import { LedgerRepository } from '../../src/money/ledger/ledger-repository.js';
import { OrderService } from '../../src/money/orders/order-service.js';
import { TimerStore } from '../../src/money/orders/timers.js';
import { Clock } from '../../src/money/platform/clock.js';
import { SandboxPartnerAdapter } from '../../src/money/platform/partner-adapter.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const NOW = new Date('2026-12-05T10:00:00.000Z');
const SELLER = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';

describe.skipIf(!hasDatabase)('minimal dispute backend', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let orders: OrderService;
  let disputes: DisputeService;
  const notifications: Array<{ disputeId: string; sellerId: string; dueAt: Date }> = [];

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-disputes-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-disputes-it-app',
    });
    await adminPool.query(
      `INSERT INTO auth.users (id, phone_e164, kyc_level)
       VALUES ($1, $2, 'L1')
       ON CONFLICT (id) DO NOTHING`,
      [SELLER, `+2165${String(randomInt(10_000_000, 99_999_999))}`],
    );
    orders = new OrderService(
      appPool,
      new LedgerRepository(appPool),
      new Clock('ACCELERATED', NOW),
      new SandboxPartnerAdapter(),
      new TimerStore(appPool),
    );
    disputes = new DisputeService(appPool, orders, () => NOW, {
      disputeOpened: async (input) => {
        notifications.push(input);
      },
    });
  });

  beforeEach(async () => {
    await adminPool.query(
      `TRUNCATE money.disputes, money.order_events, money.order_timers,
                money.ledger_lines, money.ledger_postings, money.ledger_accounts,
                money.outbox, money.orders CASCADE`,
    );
  });

  afterAll(async () => {
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  async function createOrder(state = 'SHIPPED'): Promise<string> {
    const id = randomUUID();
    await adminPool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, item_title, unit_price_minor, quantity,
          shipping_minor, total_minor, currency, risk_verdict, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'Olive oil', 7000, 1, 1000, 8000, 'EUR', 'ALLOW',
               now() - interval '2 hours', now())`,
      [id, `DSP-${id.slice(0, 8)}`, SELLER, state],
    );
    return id;
  }

  it('opens a dispute, moves the order to DISPUTED and writes the record and audit', async () => {
    const orderId = await createOrder();

    const dispute = await disputes.open({
      orderId,
      reason: 'BROKEN',
      description: 'The bottle arrived cracked.',
      buyerContact: 'claire@example.com',
      traceId: 'trace-dispute-1',
    });

    expect(dispute).toMatchObject({
      orderId,
      reason: 'BROKEN',
      status: 'OPENED',
      description: 'The bottle arrived cracked.',
    });
    expect(dispute.responseDueAt?.toISOString()).toBe('2026-12-08T10:00:00.000Z');
    expect(notifications.at(-1)).toMatchObject({
      disputeId: dispute.id,
      sellerId: SELLER,
      dueAt: new Date('2026-12-08T10:00:00.000Z'),
    });

    const order = await adminPool.query(`SELECT state FROM money.orders WHERE id = $1`, [orderId]);
    expect(order.rows[0]).toMatchObject({ state: 'DISPUTED' });

    const event = await adminPool.query(
      `SELECT type, actor_type, from_state, to_state FROM money.order_events
       WHERE order_id = $1 ORDER BY order_seq DESC LIMIT 1`,
      [orderId],
    );
    expect(event.rows[0]).toMatchObject({
      type: 'order.disputed',
      actor_type: 'BUYER',
      from_state: 'SHIPPED',
      to_state: 'DISPUTED',
    });

    const row = await adminPool.query(
      `SELECT reason, status, description, buyer_contact, opened_at
       FROM money.disputes WHERE id = $1`,
      [dispute.id],
    );
    expect(row.rows[0]).toMatchObject({
      reason: 'BROKEN',
      status: 'OPENED',
      description: 'The bottle arrived cracked.',
      buyer_contact: 'claire@example.com',
    });
    expect((row.rows[0] as { opened_at: Date }).opened_at.toISOString()).toBe(NOW.toISOString());

    const audit = await adminPool.query(
      `SELECT action, summary FROM audit.entries
       WHERE action = 'dispute.opened' AND subject_id = $1`,
      [orderId],
    );
    expect(audit.rows[0]).toMatchObject({
      action: 'dispute.opened',
      summary: 'Dispute opened: BROKEN',
    });

    const queue = await disputes.listOpen(10);
    expect(queue.some((item) => item.id === dispute.id)).toBe(true);
  });

  it('refuses a dispute after release and a second dispute on the same order', async () => {
    const released = await createOrder('RELEASED');
    await expect(
      disputes.open({
        orderId: released,
        reason: 'OTHER',
        description: 'Too late.',
        buyerContact: 'claire@example.com',
      }),
    ).rejects.toMatchObject({ code: 'invalid_state', status: 409 });

    const shipped = await createOrder();
    await disputes.open({
      orderId: shipped,
      reason: 'NOT_RECEIVED',
      description: 'Nothing arrived.',
      buyerContact: 'claire@example.com',
    });
    await expect(
      disputes.open({
        orderId: shipped,
        reason: 'NOT_RECEIVED',
        description: 'Still nothing.',
        buyerContact: 'claire@example.com',
      }),
    ).rejects.toMatchObject({ code: 'invalid_state', status: 409 });
  });

  it('collects evidence from both sides and marks a seller who misses 72 hours', async () => {
    const orderId = await createOrder();
    const dispute = await disputes.open({
      orderId,
      reason: 'NOT_AS_DESCRIBED',
      description: 'Wrong colour.',
      buyerContact: 'claire@example.com',
    });

    const buyerEvidence = await disputes.addEvidence({
      disputeId: dispute.id,
      authorType: 'BUYER',
      note: 'Photo of the delivered item',
      fileIds: ['file-buyer-1'],
    });
    expect(buyerEvidence).toMatchObject({
      authorType: 'BUYER',
      note: 'Photo of the delivered item',
      fileIds: ['file-buyer-1'],
    });

    await disputes.addEvidence({
      disputeId: dispute.id,
      authorType: 'SELLER',
      authorId: randomUUID(),
      note: 'The colour is the one advertised.',
    });
    const responded = (await disputes.listOpen()).find((item) => item.id === dispute.id);
    expect(responded?.sellerRespondedAt).not.toBeNull();
    expect(responded?.noResponse).toBe(false);

    const unansweredOrder = await createOrder();
    const unanswered = await disputes.open({
      orderId: unansweredOrder,
      reason: 'NOT_RECEIVED',
      description: 'Nothing arrived.',
      buyerContact: 'claire@example.com',
    });
    const aftermath = new Date(NOW.getTime() + 73 * 60 * 60 * 1_000);
    expect(await disputes.markNoResponse(aftermath)).toBeGreaterThanOrEqual(1);
    const late = (await disputes.listOpen()).find((item) => item.id === unanswered.id);
    expect(late?.noResponse).toBe(true);

    const audit = await adminPool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action = 'dispute.seller.no_response'`,
      [unanswered.id],
    );
    expect(audit.rows[0]).toMatchObject({ action: 'dispute.seller.no_response' });

    await adminPool.query(`UPDATE money.disputes SET status = 'DECIDED' WHERE id = $1`, [
      dispute.id,
    ]);
    await expect(
      disputes.addEvidence({
        disputeId: dispute.id,
        authorType: 'OPS',
        note: 'Late evidence',
      }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
  });

  it('allows one appeal per side within 48 hours and assigns a different reviewer', async () => {
    const orderId = await createOrder();
    const dispute = await disputes.open({
      orderId,
      reason: 'BROKEN',
      description: 'Original decision follows.',
      buyerContact: 'claire@example.com',
      now: NOW,
    });
    const disputeId = dispute.id;
    const firstReviewer = randomUUID();
    await adminPool.query(
      `UPDATE money.disputes
       SET status = 'DECIDED', outcome = 'RELEASE', decided_at = $2, reviewer_id = $3
       WHERE id = $1`,
      [disputeId, NOW.toISOString(), firstReviewer],
    );

    const appeal = await disputes.requestAppeal({
      disputeId,
      side: 'BUYER',
      reason: 'New evidence arrived after the decision.',
      now: new Date(NOW.getTime() + 60 * 60 * 1_000),
      traceId: 'trace-appeal',
    });
    expect(appeal.side).toBe('BUYER');

    await expect(
      disputes.requestAppeal({
        disputeId,
        side: 'BUYER',
        reason: 'Second appeal.',
        now: new Date(NOW.getTime() + 2 * 60 * 60 * 1_000),
      }),
    ).rejects.toMatchObject({ code: 'already_open' });

    await expect(
      disputes.assignAppeal({ appealId: appeal.id, reviewerId: firstReviewer }),
    ).rejects.toMatchObject({ code: 'forbidden', status: 403 });

    const secondReviewer = randomUUID();
    await expect(
      disputes.assignAppeal({ appealId: appeal.id, reviewerId: secondReviewer }),
    ).resolves.toBeUndefined();
    const assigned = await adminPool.query(
      `SELECT reviewer_id FROM money.dispute_appeals WHERE id = $1`,
      [appeal.id],
    );
    expect(assigned.rows[0]).toMatchObject({ reviewer_id: secondReviewer });

    await expect(
      disputes.requestAppeal({
        disputeId,
        side: 'SELLER',
        reason: 'Too late.',
        now: new Date(NOW.getTime() + 49 * 60 * 60 * 1_000),
      }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
  });

  it('validates the reason, description and contact before any write', async () => {
    const orderId = await createOrder();
    await expect(
      disputes.open({
        orderId,
        reason: 'OTHER',
        description: '   ',
        buyerContact: 'claire@example.com',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    await expect(
      disputes.open({
        orderId,
        reason: 'OTHER',
        description: 'A real problem',
        buyerContact: '',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    const order = await adminPool.query(`SELECT state FROM money.orders WHERE id = $1`, [orderId]);
    expect(order.rows[0]).toMatchObject({ state: 'SHIPPED' });
  });
});
