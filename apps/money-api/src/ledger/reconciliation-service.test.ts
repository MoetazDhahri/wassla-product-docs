import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  PartnerOperationFailedError,
  PartnerStatementMissingError,
} from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { ReconciliationService } from './reconciliation-service.js';

const SELLER = 'seller-hamdi';
const PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN-RECON',
  parcelPhotoId: 'p1',
  receiptPhotoId: 'p2',
};

function setup(): {
  orders: OrderService;
  ledger: LedgerRepository;
  adapter: SandboxPartnerAdapter;
  reconciliation: ReconciliationService;
  db: ReturnType<typeof openDatabase>;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  const ledger = new LedgerRepository(db);
  const adapter = new SandboxPartnerAdapter();
  const orders = new OrderService(
    db,
    ledger,
    clock,
    adapter,
    new TimerStore(db),
  );
  return {
    orders,
    ledger,
    adapter,
    reconciliation: new ReconciliationService(db, ledger, clock),
    db,
  };
}

function heldOrder(orders: OrderService) {
  const order = orders.createOrder({
    sellerId: SELLER,
    itemTitle: 'Reconciliation order',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
  const started = orders.startPayment(order.id);
  return orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
}

function deliveredOrder(orders: OrderService) {
  const order = heldOrder(orders);
  orders.ship(order.id, PROOF);
  return orders.signalDelivery(order.id, 'CARRIER');
}

function releasedOrder(orders: OrderService) {
  const order = deliveredOrder(orders);
  return orders.confirm(order.id, 'BUYER');
}

test('a clean run matches; an injected difference freezes withdrawals', () => {
  const { orders, reconciliation, db } = setup();
  releasedOrder(orders);

  const clean = reconciliation.run('EUR');
  assert.equal(clean.status, 'MATCHED');
  assert.equal(clean.differenceMinor, 0);
  assert.equal(clean.internalMinor, 8000);

  reconciliation.setSandboxOffset('EUR', 1);
  const mismatch = reconciliation.run('EUR');
  assert.equal(mismatch.status, 'MISMATCH');
  assert.equal(mismatch.differenceMinor, -1);
  assert.equal(reconciliation.latest('EUR')?.status, 'MISMATCH');
  assert.equal(reconciliation.isFrozen('EUR'), true);
  const alerts = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'reconciliation.alert'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(alerts.length, 1);
  assert.equal(
    (JSON.parse(alerts[0]!.payload_json) as Record<string, unknown>)['severity'],
    'critical',
  );

  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'WITHDRAWALS_FROZEN',
  );

  reconciliation.setSandboxOffset('EUR', 0);
  const fixed = reconciliation.run('EUR');
  assert.equal(fixed.status, 'MATCHED');
  assert.equal(reconciliation.isFrozen('EUR'), true);
  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'WITHDRAWALS_FROZEN',
  );

  const unfrozen = reconciliation.unfreeze('EUR', 'ops-1');
  assert.equal(unfrozen.frozen, false);
  assert.equal(unfrozen.unfrozenBy, 'ops-1');
  orders.requestPayout(SELLER, 500);
  assert.equal(reconciliation.list('EUR').length, 3);
  const audit = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'reconciliation.unfrozen'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(audit.length, 1);
  assert.equal(
    (JSON.parse(audit[0]!.payload_json) as Record<string, unknown>)['opsId'],
    'ops-1',
  );
});

test('a sandbox statement file drives the run and a missing file is refused', () => {
  const { orders, reconciliation } = setup();
  releasedOrder(orders);
  const directory = mkdtempSync(join(tmpdir(), 'wassla-statement-'));
  const file = join(directory, 'EUR.json');

  writeFileSync(
    file,
    JSON.stringify({ currency: 'EUR', cutoff: '2026-12-05', balanceMinor: 8000 }),
  );
  const matched = reconciliation.runFromStatement('EUR', file);
  assert.equal(matched.status, 'MATCHED');
  assert.equal(matched.statementRef, file);

  writeFileSync(
    file,
    JSON.stringify({ currency: 'EUR', cutoff: '2026-12-05', balanceMinor: 8001 }),
  );
  const mismatch = reconciliation.runFromStatement('EUR', file);
  assert.equal(mismatch.status, 'MISMATCH');
  assert.equal(reconciliation.isFrozen('EUR'), true);
  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'WITHDRAWALS_FROZEN',
  );

  assert.throws(
    () => reconciliation.runFromStatement('EUR', join(directory, 'missing.json')),
    PartnerStatementMissingError,
  );
});

test('a one-cent statement mismatch freezes while orders, holds and refunds continue', () => {
  const { orders, reconciliation, db } = setup();
  releasedOrder(orders);
  const directory = mkdtempSync(join(tmpdir(), 'wassla-cent-'));
  const file = join(directory, 'EUR.json');
  writeFileSync(
    file,
    JSON.stringify({ currency: 'EUR', cutoff: '2026-12-05', balanceMinor: 8001 }),
  );

  const report = reconciliation.runFromStatement('EUR', file);
  assert.equal(report.status, 'MISMATCH');
  assert.equal(report.differenceMinor, -1);
  assert.equal(reconciliation.isFrozen('EUR'), true);
  const alerts = db
    .prepare(
      "SELECT COUNT(*) AS count FROM outbox WHERE event_type = 'reconciliation.alert'",
    )
    .get() as { count: number };
  assert.equal(alerts.count, 1);

  const held = heldOrder(orders);
  assert.equal(held.state, 'PAID_HELD');
  const refunded = orders.refund(held.id, 8000);
  assert.equal(refunded.state, 'REFUNDED');

  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'WITHDRAWALS_FROZEN',
  );
});

test('a matching statement does not unfreeze automatically', () => {
  const { orders, reconciliation } = setup();
  releasedOrder(orders);
  const directory = mkdtempSync(join(tmpdir(), 'wassla-cent-fixed-'));
  const file = join(directory, 'EUR.json');

  writeFileSync(
    file,
    JSON.stringify({ currency: 'EUR', cutoff: '2026-12-05', balanceMinor: 8001 }),
  );
  assert.equal(reconciliation.runFromStatement('EUR', file).status, 'MISMATCH');
  assert.equal(reconciliation.isFrozen('EUR'), true);

  writeFileSync(
    file,
    JSON.stringify({ currency: 'EUR', cutoff: '2026-12-05', balanceMinor: 8000 }),
  );
  assert.equal(reconciliation.runFromStatement('EUR', file).status, 'MATCHED');
  assert.equal(reconciliation.isFrozen('EUR'), true);
  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'WITHDRAWALS_FROZEN',
  );

  reconciliation.unfreeze('EUR', 'ops-2');
  orders.requestPayout(SELLER, 500);
});

test('a forced release failure leaves the order CONFIRMED, then retries', () => {
  const { orders, adapter } = setup();
  const order = deliveredOrder(orders);
  adapter.force('RELEASE', 'DECLINE');

  assert.throws(
    () => orders.confirm(order.id, 'BUYER'),
    PartnerOperationFailedError,
  );
  assert.equal(orders.getOrder(order.id).state, 'CONFIRMED');

  adapter.force('RELEASE', 'SUCCESS');
  const released = orders.release(order.id);
  assert.equal(released.state, 'RELEASED');
  assert.equal(released.netMinor, 7680);
});

test('a forced refund failure leaves the order held', () => {
  const { orders, adapter } = setup();
  const order = heldOrder(orders);
  adapter.force('REFUND', 'FAIL');
  assert.throws(
    () => orders.refund(order.id, 8000),
    PartnerOperationFailedError,
  );
  assert.equal(orders.getOrder(order.id).state, 'PAID_HELD');

  adapter.force('REFUND', 'SUCCESS');
  assert.equal(orders.refund(order.id, 8000).state, 'REFUNDED');
});

test('a forced payout failure leaves the payout REQUESTED, then settles', () => {
  const { orders, adapter } = setup();
  releasedOrder(orders);
  const payout = orders.requestPayout(SELLER, 500);

  adapter.force('PAYOUT', 'FAIL');
  assert.throws(
    () => orders.settlePayout(payout.id),
    PartnerOperationFailedError,
  );
  assert.equal(orders.getPayout(payout.id).status, 'REQUESTED');

  adapter.force('PAYOUT', 'SUCCESS');
  assert.equal(orders.settlePayout(payout.id).status, 'PAID');
});
