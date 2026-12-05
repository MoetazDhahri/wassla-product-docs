import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GuardFailedError,
  InvalidTransitionError,
  Money,
  WebhookTimestampError,
} from '@wassla/domain';import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { Clock, DURATION } from '../platform/clock.js';
import { IdempotencyStore, requestFingerprint } from '../platform/idempotency.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { OrderService } from './order-service.js';
import { TimerService, TimerStore } from './timers.js';

const SELLER = 'seller-hamdi';
const SELLER_PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN123456789',
  parcelPhotoId: 'file_parcel',
  receiptPhotoId: 'file_receipt',
};

function setup(): {
  orders: OrderService;
  ledger: LedgerRepository;
  clock: Clock;
  timers: TimerService;
  store: TimerStore;
  idempotency: IdempotencyStore;
  db: ReturnType<typeof openDatabase>;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock(
    'ACCELERATED',
    new Date('2026-12-05T10:00:00.000Z'),
  );
  const ledger = new LedgerRepository(db);
  const adapter = new SandboxPartnerAdapter();
  const store = new TimerStore(db);
  const orders = new OrderService(db, ledger, clock, adapter, store);
  const timers = new TimerService(db, clock, store, orders);
  const idempotency = new IdempotencyStore(db);
  return { orders, ledger, clock, timers, store, idempotency, db };
}

function createOrder(orders: OrderService) {
  return orders.createOrder({
    sellerId: SELLER,
    itemTitle: 'Olive oil 5L',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
}

function payAndHold(orders: OrderService) {
  const order = createOrder(orders);
  const started = orders.startPayment(order.id);
  return orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
}

test('happy path: link -> paid/held -> shipped -> delivered -> released', () => {
  const { orders, ledger } = setup();
  const order = createOrder(orders);
  assert.equal(order.state, 'CREATED');
  assert.equal(order.totalMinor, 8000);
  assert.equal(order.version, 0);

  const started = orders.startPayment(order.id);
  assert.equal(started.order.state, 'AWAITING_PAYMENT');
  assert.match(started.payment.chargeRef, /^sbx_ch_/);

  const held = orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
  assert.equal(held.state, 'PAID_HELD');
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 8000);
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 8000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 0);

  const duplicate = orders.capture(order.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
  assert.equal(duplicate.state, 'PAID_HELD');
  assert.equal(ledger.countPostings(), 1);

  const shipped = orders.ship(order.id, SELLER_PROOF);
  assert.equal(shipped.state, 'SHIPPED');
  const delivered = orders.signalDelivery(order.id, 'CARRIER');
  assert.equal(delivered.state, 'DELIVERED_PENDING');

  const released = orders.confirm(order.id, 'BUYER');
  assert.equal(released.state, 'RELEASED');
  assert.equal(released.feeMinor, 320);
  assert.equal(released.netMinor, 7680);

  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 320);
  assert.equal(ledger.integrityCheck().ok, true);

  const types = orders.getEvents(order.id).map((event) => event.type);
  assert.deepEqual(types, [
    'order.created',
    'order.payment.started',
    'order.paid',
    'order.held',
    'order.shipped',
    'order.delivery.signalled',
    'order.confirmed',
    'order.released',
  ]);
  const outbox = orders.listOutbox().map((row) => row.event_type);
  assert.ok(outbox.includes('order.released'));
});

test('a duplicate delivery signal changes nothing and logs an ignored event', () => {
  const { orders } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  const first = orders.signalDelivery(order.id, 'CARRIER');
  const duplicate = orders.signalDelivery(order.id, 'CARRIER');
  assert.equal(duplicate.state, first.state);
  assert.equal(duplicate.version, first.version);

  const ignored = orders
    .getEvents(order.id)
    .filter((event) => event['type'] === 'order.delivery.ignored');
  assert.equal(ignored.length, 1);
  assert.equal(ignored[0]?.['reason_code'], 'duplicate_or_after_dispute');
});

test('shipping proof refusal names the missing item', () => {
  const { orders } = setup();
  const order = payAndHold(orders);
  assert.throws(
    () => orders.ship(order.id, { ...SELLER_PROOF, trackingNumber: ' ' }),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'SHIPPING_PROOF_TRACKING_MISSING',
  );
  assert.throws(
    () => orders.ship(order.id, { ...SELLER_PROOF, receiptPhotoId: '' }),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'SHIPPING_PROOF_RECEIPT_PHOTO_MISSING',
  );
});

test('a non-zero reserve withholds part of the release', () => {
  const { orders, ledger, db, clock } = setup();
  const now = clock.now().toISOString();
  db.prepare(
    `INSERT INTO seller_settings
       (seller_id, kyc_level, receive_currency, reserve_bps, created_at, updated_at)
     VALUES (?, 'L2', 'EUR', 1000, ?, ?)`,
  ).run(SELLER, now, now);

  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  const released = orders.confirm(order.id, 'BUYER');

  assert.equal(released.state, 'RELEASED');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 6912);
  assert.equal(ledger.getBalance('LA-204', SELLER, 'EUR').minor, 768);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 320);
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);

  const early = orders.releaseMaturedReserves();
  assert.equal(early.released.length, 0);
  clock.advanceDomain(DURATION.days(31));
  const matured = orders.releaseMaturedReserves();
  assert.equal(matured.released.length, 1);
  assert.equal(matured.released[0]?.amountMinor, 768);
  assert.equal(ledger.getBalance('LA-204', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
  assert.equal(orders.releaseMaturedReserves().released.length, 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('an open chargeback blocks its reserve release', () => {
  const { orders, ledger, db, clock } = setup();
  const now = clock.now().toISOString();
  db.prepare(
    `INSERT INTO seller_settings
       (seller_id, kyc_level, receive_currency, reserve_bps, created_at, updated_at)
     VALUES (?, 'L2', 'EUR', 1000, ?, ?)`,
  ).run(SELLER, now, now);

  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  orders.confirm(order.id, 'BUYER');
  orders.openChargeback(order.id, {
    partnerCaseRef: 'cb-reserve-open',
    amountMinor: 500,
  });

  clock.advanceDomain(DURATION.days(31));
  const run = orders.releaseMaturedReserves();
  assert.equal(run.released.length, 0);
  assert.equal(ledger.getBalance('LA-204', SELLER, 'EUR').minor, 768);
});

test('a replayed valid capture is accepted once and ignored', () => {
  const { orders, ledger, db } = setup();
  const order = createOrder(orders);
  const started = orders.startPayment(order.id);
  const input = {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 8000,
    currency: 'EUR' as const,
    timestamp: started.payment.timestamp,
  };
  const first = orders.capture(order.id, input);
  assert.equal(first.state, 'PAID_HELD');
  const postings = ledger.countPostings();
  const cash = ledger.getBalance('LA-101', undefined, 'EUR').minor;
  const held = ledger.getBalance('LA-201', SELLER, 'EUR').minor;
  assert.equal(postings, 1);
  assert.equal(cash, 8000);
  assert.equal(held, 8000);

  const second = orders.capture(order.id, input);
  assert.equal(second.state, 'PAID_HELD');
  assert.equal(ledger.countPostings(), postings);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, cash);
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, held);

  const paidEvents = db
    .prepare(
      "SELECT COUNT(*) AS count FROM outbox WHERE event_type = 'order.paid'",
    )
    .get() as { count: number };
  assert.equal(paidEvents.count, 1);
});

test('capture without a timestamp is rejected and audited', () => {
  const { orders, ledger, db } = setup();
  const order = createOrder(orders);
  const started = orders.startPayment(order.id);
  assert.throws(
    () =>
      orders.capture(order.id, {
        chargeRef: started.payment.chargeRef,
        signature: started.payment.signature,
        amountMinor: 8000,
        currency: 'EUR',
        timestamp: undefined as unknown as string,
      }),
    WebhookTimestampError,
  );
  assert.equal(orders.getOrder(order.id).state, 'AWAITING_PAYMENT');
  assert.equal(ledger.countPostings(), 0);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'partner.webhook.rejected'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  assert.equal(
    (JSON.parse(events[0]!.payload_json) as Record<string, unknown>)['reason'],
    'timestamp',
  );
});

test('a stale webhook timestamp is rejected and audited', () => {
  const { orders, ledger, db } = setup();
  const order = createOrder(orders);
  const started = orders.startPayment(order.id);
  assert.throws(
    () =>
      orders.capture(order.id, {
        chargeRef: started.payment.chargeRef,
        signature: started.payment.signature,
        amountMinor: 8000,
        currency: 'EUR',
        timestamp: '2026-12-05T09:00:00.000Z',
      }),
    WebhookTimestampError,
  );
  assert.equal(orders.getOrder(order.id).state, 'AWAITING_PAYMENT');
  assert.equal(ledger.countPostings(), 0);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'partner.webhook.rejected'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  assert.equal(
    (JSON.parse(events[0]!.payload_json) as Record<string, unknown>)['reason'],
    'timestamp',
  );
});

test('a bad webhook signature is rejected and audited', () => {
  const { orders, ledger, db } = setup();
  const order = createOrder(orders);
  const started = orders.startPayment(order.id);
  assert.throws(
    () =>
      orders.capture(order.id, {
        chargeRef: started.payment.chargeRef,
        signature: 'wrong',
        amountMinor: 8000,
        currency: 'EUR',
        timestamp: '2026-12-05T10:00:00.000Z',
      }),
    GuardFailedError,
  );
  assert.equal(orders.getOrder(order.id).state, 'AWAITING_PAYMENT');
  assert.equal(ledger.countPostings(), 0);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'partner.webhook.rejected'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  assert.equal(
    (JSON.parse(events[0]!.payload_json) as Record<string, unknown>)['reason'],
    'signature',
  );
});

test('shipping requires the four proof items', () => {
  const { orders } = setup();
  const order = payAndHold(orders);
  assert.throws(
    () =>
      orders.ship(order.id, {
        ...SELLER_PROOF,
        parcelPhotoId: '',
      }),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'SHIPPING_PROOF_PARCEL_PHOTO_MISSING',
  );
});

test('link expires after 7 simulated days', () => {
  const { orders, clock, timers } = setup();
  const order = createOrder(orders);
  clock.advanceReal(7);
  const result = timers.runDue();
  assert.equal(result.failed.length, 0);
  assert.equal(orders.getOrder(order.id).state, 'EXPIRED');
});

test('payment attempt returns to CREATED after 30 minutes', () => {
  const { orders, clock, timers } = setup();
  const order = createOrder(orders);
  orders.startPayment(order.id);
  clock.advanceDomain(DURATION.minutes(30));
  timers.runDue();
  assert.equal(orders.getOrder(order.id).state, 'CREATED');
});

test('an unshipped paid order auto-cancels and refunds at day 10', () => {
  const { orders, ledger, clock, timers } = setup();
  const order = payAndHold(orders);
  clock.advanceDomain(DURATION.days(10));
  const result = timers.runDue();
  assert.equal(result.failed.length, 0);

  const cancelled = orders.getOrder(order.id);
  assert.equal(cancelled.state, 'CANCELLED');
  assert.equal(cancelled.refundedMinor, 8000);
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-211', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('the five-day confirmation window auto-confirms and releases', () => {
  const { orders, ledger, clock, timers } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  clock.advanceDomain(DURATION.days(5));
  const result = timers.runDue();
  assert.equal(result.failed.length, 0);
  const released = orders.getOrder(order.id);
  assert.equal(released.state, 'RELEASED');
  assert.equal(released.netMinor, 7680);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
});

test('a full refund before release returns the buyer money and books no fee', () => {
  const { orders, ledger } = setup();
  const order = payAndHold(orders);
  const refunded = orders.refund(order.id, 8000);
  assert.equal(refunded.state, 'REFUNDED');
  assert.equal(refunded.feeMinor, 0);
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-211', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a buyer can cancel only from day 5', () => {
  const { orders, clock } = setup();
  const order = payAndHold(orders);
  assert.throws(() => orders.cancel(order.id, 'BUYER'), GuardFailedError);
  clock.advanceDomain(DURATION.days(5));
  const cancelled = orders.cancel(order.id, 'BUYER');
  assert.equal(cancelled.state, 'CANCELLED');
});

test('payout moves AVAILABLE to PENDING_OUT, then out', () => {
  const { orders, ledger } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  orders.confirm(order.id, 'BUYER');

  const payout = orders.requestPayout(SELLER, 5000);
  assert.equal(payout.status, 'REQUESTED');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 2680);
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 5000);

  const paid = orders.settlePayout(payout.id);
  assert.equal(paid.status, 'PAID');
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 0);
  // The €3.20 fee is still unswept, so LA-101 = €26.80 AVAILABLE + €3.20 fee.
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 3000);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a failed payout returns the money to AVAILABLE', () => {
  const { orders, ledger } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  orders.confirm(order.id, 'BUYER');

  const payout = orders.requestPayout(SELLER, 1000);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 6680);
  const failed = orders.failPayout(payout.id);
  assert.equal(failed.status, 'FAILED');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 0);
});

test('a payout above AVAILABLE is refused', () => {
  const { orders } = setup();
  const order = payAndHold(orders);
  orders.refund(order.id, 8000);
  assert.throws(() => orders.requestPayout(SELLER, 500));
});

test('idempotency replays the first response and detects a different body', () => {
  const { idempotency } = setup();
  let calls = 0;
  const work = () => {
    calls += 1;
    return { ok: true, calls };
  };
  const fingerprint = requestFingerprint('POST', '/v1/orders', { a: 1 });

  const first = idempotency.execute('SELLER', SELLER, 'key-1', fingerprint, work);
  const second = idempotency.execute('SELLER', SELLER, 'key-1', fingerprint, work);
  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.deepEqual(second.value, first.value);
  assert.equal(calls, 1);

  assert.throws(() =>
    idempotency.execute(
      'SELLER',
      SELLER,
      'key-1',
      requestFingerprint('POST', '/v1/orders', { a: 2 }),
      work,
    ),
  );
});

test('the wallet view matches the ledger', () => {
  const { orders } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  orders.confirm(order.id, 'BUYER');

  const wallet = orders.wallet(SELLER);
  const eur = wallet.currencies.find((row) => row.currency === 'EUR');
  assert.ok(eur);
  assert.equal(eur.available, 7680);
  assert.equal(eur.held, 0);
  assert.equal(eur.pendingOut, 0);
  assert.equal(Money.of(eur.available as number, 'EUR').minor, 7680);
});

function orderInDispute(orders: OrderService) {
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  const opened = orders.openDispute(order.id, 'BROKEN');
  return opened.order;
}

test('a dispute freezes release; a release decision pays the seller', () => {
  const { orders, ledger } = setup();
  const order = orderInDispute(orders);
  assert.equal(order.state, 'DISPUTED');
  assert.throws(() => orders.release(order.id), InvalidTransitionError);
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 8000);

  const decided = orders.decideDispute(order.id, 'RELEASE');
  assert.equal(decided.order.state, 'RELEASED');
  assert.equal(decided.dispute.status, 'DECIDED');
  assert.equal(decided.dispute.outcome, 'RELEASE');
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 320);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a full-refund decision returns €80 and books no fee', () => {
  const { orders, ledger } = setup();
  const order = orderInDispute(orders);
  const decided = orders.decideDispute(order.id, 'FULL_REFUND');
  assert.equal(decided.order.state, 'REFUNDED');
  assert.equal(decided.order.refundedMinor, 8000);
  assert.equal(decided.order.feeMinor, 0);
  assert.equal(decided.dispute.outcome, 'FULL_REFUND');
  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-211', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a €20 partial-refund decision releases €60 and charges €2.40', () => {
  const { orders, ledger } = setup();
  const order = orderInDispute(orders);
  const decided = orders.decideDispute(order.id, 'PARTIAL_REFUND', 2000);
  assert.equal(decided.order.state, 'PARTIALLY_REFUNDED');
  assert.equal(decided.order.refundedMinor, 2000);
  assert.equal(decided.order.feeMinor, 240);
  assert.equal(decided.order.netMinor, 5760);
  assert.equal(decided.dispute.refundAmountMinor, 2000);

  assert.equal(ledger.getBalance('LA-201', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-211', undefined, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 5760);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 240);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 6000);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a partial refund must stay below the total and can be decided once', () => {
  const { orders } = setup();
  const order = orderInDispute(orders);
  assert.throws(() => orders.decideDispute(order.id, 'PARTIAL_REFUND', 8000));
  assert.throws(() => orders.decideDispute(order.id, 'PARTIAL_REFUND', 0));
  orders.decideDispute(order.id, 'PARTIAL_REFUND', 2000);
  assert.throws(() => orders.decideDispute(order.id, 'FULL_REFUND'));
});

test('money still held cannot be paid out and uses the P1-029 code', () => {
  const { orders, ledger, db } = setup();
  const order = payAndHold(orders);
  assert.equal(order.state, 'PAID_HELD');
  const postingsBefore = ledger.countPostings();
  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'HELD_FUNDS_NOT_WITHDRAWABLE',
  );
  assert.equal(ledger.countPostings(), postingsBefore);
  const events = db
    .prepare(
      "SELECT payload_json FROM outbox WHERE event_type = 'wallet.payout.refused'",
    )
    .all() as Array<{ payload_json: string }>;
  assert.equal(events.length, 1);
  const payload = JSON.parse(events[0]!.payload_json) as Record<
    string,
    unknown
  >;
  assert.equal(payload['code'], 'HELD_FUNDS_NOT_WITHDRAWABLE');
  assert.equal(payload['messageKey'], 'errors.held_funds_not_withdrawable');
  assert.equal('amountMinor' in payload, false);
});

test('fee sweep moves earned fees to own cash exactly once', () => {
  const { orders, ledger } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  orders.confirm(order.id, 'BUYER');
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 320);

  const first = orders.sweepFees();
  assert.equal(first.sweptMinor, 320);
  assert.equal(first.alreadySwept, false);
  assert.equal(ledger.getBalance('LA-111', undefined, 'EUR').minor, 320);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 7680);

  const second = orders.sweepFees();
  assert.equal(second.sweptMinor, 0);
  assert.equal(second.alreadySwept, true);

  const statement = orders.ledgerStatement(SELLER);
  assert.ok((statement['lines'] as unknown[]).length > 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('21 days without a signal asks the buyer, then 5 more queues manual review', () => {
  const { orders, clock, timers } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);

  clock.advanceDomain(DURATION.days(21));
  const asked = timers.runDue();
  assert.deepEqual(asked.failed, []);
  assert.equal(orders.getOrder(order.id).state, 'SHIPPED');
  assert.ok(
    orders
      .getEvents(order.id)
      .some(
        (event) =>
          event['type'] === 'order.reminder.due' &&
          event['reason_code'] === 'delivery_signal_missing',
      ),
  );

  clock.advanceDomain(DURATION.days(5));
  const reviewed = timers.runDue();
  assert.equal(reviewed.failed.length, 0);
  const flagged = orders.getOrder(order.id);
  assert.equal(flagged.state, 'SHIPPED');
  assert.equal(flagged.manualReview, 'NO_DELIVERY_SIGNAL');
  assert.ok(orders.opsQueue().some((row) => row.id === order.id));
});

test('max hold flags a shipped order after 45 simulated days', () => {
  const { orders, clock, timers } = setup();
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  clock.advanceDomain(DURATION.days(45));
  const result = timers.runDue();
  assert.equal(result.failed.length, 0);

  const held = orders.getOrder(order.id);
  assert.equal(held.state, 'SHIPPED');
  assert.equal(held.manualReview, 'MAX_HOLD');
  assert.ok(orders.opsQueue().some((row) => row.id === order.id));
  assert.equal(orders.getOrder(order.id).releasedAt, null);
});

function releaseOrder(orders: OrderService) {
  const order = payAndHold(orders);
  orders.ship(order.id, SELLER_PROOF);
  orders.signalDelivery(order.id, 'CARRIER');
  return orders.confirm(order.id, 'BUYER');
}

test('a chargeback freezes AVAILABLE; a win returns it', () => {
  const { orders, ledger } = setup();
  assert.throws(() =>
    orders.openChargeback(payAndHold(orders).id, {
      partnerCaseRef: 'cb-before-release',
      amountMinor: 1000,
    }),
  );

  const order = releaseOrder(orders);
  const chargeback = orders.openChargeback(order.id, {
    partnerCaseRef: 'cb-win',
    amountMinor: 5000,
  });
  assert.equal(chargeback.status, 'OPEN');
  assert.equal(chargeback.frozenMinor, 5000);
  assert.equal(chargeback.shortfallMinor, 0);
  assert.equal(orders.getOrder(order.id).chargebackStatus, 'OPEN');

  const opened = orders
    .getEvents(order.id)
    .find((event) => event['type'] === 'chargeback.opened');
  assert.ok(opened);
  const evidence = JSON.parse(String(opened['evidence_json'])) as Record<
    string,
    unknown
  >;
  const buyerConfirmation = evidence['buyerConfirmation'] as Record<
    string,
    unknown
  >;
  assert.equal(buyerConfirmation['confirmedAt'], order.confirmedAt);
  assert.equal(buyerConfirmation['deliverySignalSource'], 'CARRIER');
  assert.ok((buyerConfirmation['log'] as unknown[]).length > 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 2680);
  assert.equal(ledger.getBalance('LA-205', SELLER, 'EUR').minor, 5000);

  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'CHARGEBACK_OPEN',
  );

  const won = orders.resolveChargeback(chargeback.id, 'WON');
  assert.equal(won.status, 'WON');
  assert.equal(ledger.getBalance('LA-205', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7680);
  orders.requestPayout(SELLER, 500);
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 500);
});

test('a lost chargeback creates a receivable, then the next release clears it', () => {
  const { orders, ledger } = setup();
  const first = releaseOrder(orders);
  const chargeback = orders.openChargeback(first.id, {
    partnerCaseRef: 'cb-loss',
    amountMinor: 8000,
  });
  assert.equal(chargeback.frozenMinor, 7680);
  assert.equal(chargeback.shortfallMinor, 320);

  const lost = orders.resolveChargeback(chargeback.id, 'LOST');
  assert.equal(lost.status, 'LOST');
  assert.equal(ledger.getBalance('LA-205', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-121', SELLER, 'EUR').minor, 320);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 320);
  assert.equal(ledger.getSignedBalanceMinor('LA-111', undefined, 'EUR'), -320);

  assert.throws(
    () => orders.requestPayout(SELLER, 500),
    (error: unknown) =>
      error instanceof Error &&
      'code' in error &&
      error.code === 'CHARGEBACK_RECEIVABLE',
  );

  const second = releaseOrder(orders);
  assert.equal(second.state, 'RELEASED');
  assert.equal(ledger.getBalance('LA-121', SELLER, 'EUR').minor, 0);
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 7360);
  assert.equal(ledger.getBalance('LA-301', undefined, 'EUR').minor, 640);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 8000);
  assert.equal(ledger.getSignedBalanceMinor('LA-111', undefined, 'EUR'), 0);
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);

  orders.requestPayout(SELLER, 500);
  assert.equal(ledger.getBalance('LA-203', SELLER, 'EUR').minor, 500);
});




