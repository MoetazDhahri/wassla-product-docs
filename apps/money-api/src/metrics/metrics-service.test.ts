import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { ReconciliationService } from '../ledger/reconciliation-service.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock, DURATION } from '../platform/clock.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { MetricsService } from './metrics-service.js';

const SELLER = 'seller-hamdi';

function setup(): {
  orders: OrderService;
  reconciliation: ReconciliationService;
  metrics: MetricsService;
  clock: Clock;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  const ledger = new LedgerRepository(db);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    new SandboxPartnerAdapter(),
    new TimerStore(db),
  );
  const reconciliation = new ReconciliationService(db, ledger, clock);
  return {
    orders,
    reconciliation,
    metrics: new MetricsService(db, ledger, reconciliation, clock),
    clock,
  };
}

function createOrder(orders: OrderService, title: string) {
  return orders.createOrder({
    sellerId: SELLER,
    itemTitle: title,
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
}

function capture(
  orders: OrderService,
  orderId: string,
  amountMinor = 8000,
) {
  const started = orders.startPayment(orderId);
  return orders.capture(orderId, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
}

test('metrics start empty and expose counts, timers and outbox lag', () => {
  const { orders, metrics } = setup();
  const empty = metrics.snapshot();
  assert.equal(empty.orders.total, 0);
  assert.equal(empty.timers.pending, 0);
  assert.equal(empty.outbox.pending, 0);
  assert.equal(empty.ledger.ok, true);

  const order = createOrder(orders, 'Awaiting payment');
  orders.startPayment(order.id);
  const current = metrics.snapshot();
  assert.equal(current.orders.total, 1);
  assert.equal(current.orders.byState['AWAITING_PAYMENT'], 1);
  assert.ok(current.timers.pending >= 2);
  assert.ok(current.outbox.pending >= 2);
  assert.equal(current.orders.awaitingPaymentOver30m, 0);
});

test('rejected partner webhooks are counted without personal data', () => {
  const { orders, metrics } = setup();
  const order = createOrder(orders, 'Rejected webhook');
  const started = orders.startPayment(order.id);
  assert.throws(() =>
    orders.capture(order.id, {
      chargeRef: started.payment.chargeRef,
      signature: 'not-the-signature',
      amountMinor: 8000,
      currency: 'EUR',
      timestamp: started.payment.timestamp,
    }),
  );

  const snapshot = metrics.snapshot();
  assert.equal(snapshot.webhooks.rejected, 1);
  assert.equal(JSON.stringify(snapshot).includes(SELLER), false);
});

test('stuck confirmation and overdue payment are counted after their windows', () => {
  const { orders, metrics, clock } = setup();
  const awaiting = createOrder(orders, 'Abandoned payment');
  orders.startPayment(awaiting.id);

  const confirmedOrder = createOrder(orders, 'Confirmed order');
  capture(orders, confirmedOrder.id);
  orders.ship(confirmedOrder.id, {
    carrier: 'Aramex',
    trackingNumber: 'TN-METRICS',
    parcelPhotoId: 'p1',
    receiptPhotoId: 'p2',
  });
  orders.signalDelivery(confirmedOrder.id, 'CARRIER');
  orders.confirm(confirmedOrder.id, 'BUYER', false);

  clock.advanceDomain(DURATION.minutes(31));
  const metricsAfter = metrics.snapshot();
  assert.equal(metricsAfter.orders.awaitingPaymentOver30m, 1);
  assert.equal(metricsAfter.orders.stuckConfirmed, 1);
  assert.equal(metricsAfter.orders.byState['CONFIRMED'], 1);
});

test('reconciliation status and ledger totals appear without personal data', () => {
  const { orders, reconciliation, metrics } = setup();
  const order = createOrder(orders, 'Reconciliation order');
  capture(orders, order.id);

  reconciliation.setSandboxOffset('EUR', 1);
  const mismatch = reconciliation.run('EUR');
  assert.equal(mismatch.status, 'MISMATCH');

  const snapshot = metrics.snapshot();
  assert.equal(snapshot.reconciliation.EUR, 'MISMATCH');
  assert.equal(snapshot.reconciliation.EURDifferenceMinor, -1);
  assert.equal(snapshot.ledger.ok, true);
  assert.equal(
    snapshot.ledger.totalDebitMinor,
    snapshot.ledger.totalCreditMinor,
  );
  assert.equal(JSON.stringify(snapshot).includes(SELLER), false);
});
