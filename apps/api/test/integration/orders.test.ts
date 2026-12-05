import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvalidTransitionError, LimitExceededError } from '@wassla/domain';
import { createDatabasePool } from '../../src/db/client.js';
import { seedDemoData } from '../../src/db/seed.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';
import { LedgerRepository } from '../../src/money/ledger/ledger-repository.js';
import { Clock, DURATION } from '../../src/money/platform/clock.js';
import { SandboxPartnerAdapter } from '../../src/money/platform/partner-adapter.js';
import { SandboxRiskAssessor } from '../../src/money/platform/risk.js';
import { OrderService } from '../../src/money/orders/order-service.js';
import { TimerService, TimerStore } from '../../src/money/orders/timers.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);
const SELLER = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';
const PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN123456789',
  parcelPhotoId: 'file_parcel',
  receiptPhotoId: 'file_receipt',
};

describe.skipIf(!hasDatabase)('Postgres order lifecycle', () => {
  let adminPool: Pool;
  let appPool: Pool;
  let ledger: LedgerRepository;
  let orders: OrderService;
  let timers: TimerService;
  let clock: Clock;
  let adapter: SandboxPartnerAdapter;

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-orders-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-orders-it-app',
    });
    await seedDemoData(adminPool);
  });

  beforeEach(async () => {
    await adminPool.query(
      `TRUNCATE money.order_events, money.order_timers, money.ledger_lines,
                money.ledger_postings, money.ledger_accounts, money.outbox,
                money.orders CASCADE`,
    );
    await adminPool.query('ALTER SEQUENCE money.ledger_seq RESTART WITH 1');
    clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00.000Z'));
    ledger = new LedgerRepository(appPool);
    adapter = new SandboxPartnerAdapter();
    const store = new TimerStore(appPool);
    orders = new OrderService(appPool, ledger, clock, adapter, store, new SandboxRiskAssessor());
    timers = new TimerService(appPool, clock, store, orders);
  });

  afterAll(async () => {
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  async function createOrder() {
    return orders.createOrder({
      sellerId: SELLER,
      itemTitle: 'Olive oil 5L',
      unitPriceMinor: 7000,
      quantity: 1,
      shippingMinor: 1000,
    });
  }

  async function payAndHold() {
    const order = await createOrder();
    const started = await orders.startPayment(order.id);
    return orders.capture(order.id, {
      chargeRef: started.payment.chargeRef,
      signature: started.payment.signature,
      amountMinor: 8000,
      currency: 'EUR',
    });
  }

  it('refuses an order above the seller limit before writing anything', async () => {
    orders = new OrderService(
      appPool,
      ledger,
      clock,
      adapter,
      new TimerStore(appPool),
      new SandboxRiskAssessor(),
      {
        check: async () => ({ allowed: false, reasonCode: 'monthly_limit_exceeded' }),
      },
    );

    await expect(createOrder()).rejects.toBeInstanceOf(LimitExceededError);
    const rows = await adminPool.query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM money.orders',
    );
    expect(rows.rows[0]?.count).toBe(0);
  });

  it('runs the full happy path and posts the documented balances', async () => {
    const order = await createOrder();
    expect(order.state).toBe('CREATED');
    expect(order.totalMinor).toBe(8000);

    const started = await orders.startPayment(order.id);
    expect(started.order.state).toBe('AWAITING_PAYMENT');

    const held = await orders.capture(order.id, {
      chargeRef: started.payment.chargeRef,
      signature: started.payment.signature,
      amountMinor: 8000,
      currency: 'EUR',
    });
    expect(held.state).toBe('PAID_HELD');
    expect((await ledger.getBalance('LA-201', SELLER, 'EUR')).minor).toBe(8000);

    const shipped = await orders.ship(order.id, PROOF);
    expect(shipped.state).toBe('SHIPPED');
    const delivered = await orders.signalDelivery(order.id, 'CARRIER');
    expect(delivered.state).toBe('DELIVERED_PENDING');

    const released = await orders.confirm(order.id, 'BUYER');
    expect(released.state).toBe('RELEASED');
    expect(released.feeMinor).toBe(320);
    expect(released.netMinor).toBe(7680);
    expect((await ledger.getBalance('LA-202', SELLER, 'EUR')).minor).toBe(7680);
    expect((await ledger.getBalance('LA-301', undefined, 'EUR')).minor).toBe(320);
    expect((await ledger.integrityCheck()).ok).toBe(true);

    const events = await orders.getEvents(order.id);
    expect(events.map((event) => event['type'])).toEqual([
      'order.created',
      'order.payment.started',
      'order.paid',
      'order.held',
      'order.shipped',
      'order.delivery.signalled',
      'order.confirmed',
      'order.released',
    ]);
  });

  it('refuses release from PAID_HELD before calling the partner', async () => {
    const order = await payAndHold();
    const release = adapter.release.bind(adapter);
    let partnerCalls = 0;
    adapter.release = async (input) => {
      partnerCalls += 1;
      return release(input);
    };

    await expect(orders.release(order.id)).rejects.toThrow(InvalidTransitionError);
    expect(partnerCalls).toBe(0);
  });

  it('binds the capture signature to order, amount and currency', async () => {
    const order = await createOrder();
    const started = await orders.startPayment(order.id);

    await expect(
      orders.capture(order.id, {
        chargeRef: started.payment.chargeRef,
        signature: started.payment.signature,
        amountMinor: 9000,
        currency: 'EUR',
      }),
    ).rejects.toThrow(/partner_signature_valid/);
  });

  it('expires an unpaid order when the link timer fires', async () => {
    const order = await createOrder();
    clock.advanceDomain(DURATION.days(7));
    const result = await timers.runDue();
    expect(result.failed).toEqual([]);
    expect((await orders.getOrder(order.id)).state).toBe('EXPIRED');
  });

  it('auto-confirms and releases after the delivery window', async () => {
    const order = await payAndHold();
    await orders.ship(order.id, PROOF);
    await orders.signalDelivery(order.id, 'CARRIER');
    clock.advanceDomain(DURATION.days(5));
    const result = await timers.runDue();
    expect(result.failed).toEqual([]);
    expect((await orders.getOrder(order.id)).state).toBe('RELEASED');
    expect((await ledger.getBalance('LA-202', SELLER, 'EUR')).minor).toBe(7680);
  });

  it('refunds a held order and books no fee', async () => {
    const order = await payAndHold();
    const refunded = await orders.refund(order.id, 8000);
    expect(refunded.state).toBe('REFUNDED');
    expect(refunded.feeMinor).toBe(0);
    expect((await ledger.getBalance('LA-201', SELLER, 'EUR')).minor).toBe(0);
    expect((await ledger.getBalance('LA-301', undefined, 'EUR')).minor).toBe(0);
    expect((await ledger.integrityCheck()).ok).toBe(true);
  });
});
