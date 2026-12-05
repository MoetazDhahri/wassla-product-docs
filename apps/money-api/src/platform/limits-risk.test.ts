import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LimitExceededError,
  RiskBlockedError,
  RiskReviewHoldError,
} from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { OrderService } from '../orders/order-service.js';
import { TimerStore } from '../orders/timers.js';
import { Clock } from '../platform/clock.js';
import { SandboxLimitService } from '../platform/limits.js';
import { SandboxPartnerAdapter } from '../platform/partner-adapter.js';
import { SandboxRiskAssessor } from '../platform/risk.js';
import { WalletService } from '../wallet/wallet-service.js';

const SELLER = 'seller-hamdi';
const PROOF = {
  carrier: 'Aramex',
  trackingNumber: 'TN-LIMITS',
  parcelPhotoId: 'p1',
  receiptPhotoId: 'p2',
};

function setup(): {
  db: ReturnType<typeof openDatabase>;
  clock: Clock;
  ledger: LedgerRepository;
  adapter: SandboxPartnerAdapter;
  orders: OrderService;
  wallet: WalletService;
  risk: SandboxRiskAssessor;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  const ledger = new LedgerRepository(db);
  const adapter = new SandboxPartnerAdapter();
  const store = new TimerStore(db);
  const limits = new SandboxLimitService(db, clock);
  const risk = new SandboxRiskAssessor(db);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    adapter,
    store,
    undefined,
    limits,
    risk,
  );
  const wallet = new WalletService(db, ledger, clock, orders);
  return { db, clock, ledger, adapter, orders, wallet, risk };
}

function order(orders: OrderService, totalMinor: number) {
  return orders.createOrder({
    sellerId: SELLER,
    itemTitle: 'Limits order',
    unitPriceMinor: totalMinor - 1000,
    quantity: 1,
    shippingMinor: 1000,
  });
}

test('L1 refuses an order above €300 and accepts it after L2', () => {
  const { orders, wallet } = setup();
  assert.throws(
    () => order(orders, 35_000),
    (error: unknown) =>
      error instanceof LimitExceededError &&
      error.code === 'LIMIT_PER_ORDER',
  );
  wallet.setKycLevel(SELLER, 'L2');
  assert.equal(order(orders, 35_000).state, 'CREATED');
});

test('the monthly limit is enforced at checkout start', () => {
  const { orders } = setup();
  const created = [
    order(orders, 30_000),
    order(orders, 30_000),
    order(orders, 30_000),
    order(orders, 30_000),
  ];
  for (let index = 0; index < 3; index += 1) {
    orders.startPayment(created[index]!.id);
  }
  assert.throws(
    () => orders.startPayment(created[3]!.id),
    (error: unknown) =>
      error instanceof LimitExceededError &&
      error.code === 'LIMIT_MONTHLY',
  );
});

test('a review verdict holds the release until Ops clears it', () => {
  const { orders, wallet } = setup();
  wallet.setKycLevel(SELLER, 'L3');
  const reviewed = order(orders, 120_000);
  const started = orders.startPayment(reviewed.id);
  assert.equal(orders.getOrder(reviewed.id).riskVerdict, 'REVIEW');

  const held = orders.capture(reviewed.id, {
    chargeRef: started.payment.chargeRef,
    signature: started.payment.signature,
    amountMinor: 120_000,
    currency: 'EUR',
    timestamp: started.payment.timestamp,
  });
  orders.ship(reviewed.id, PROOF);
  orders.signalDelivery(reviewed.id, 'CARRIER');

  assert.throws(
    () => orders.confirm(reviewed.id, 'BUYER'),
    RiskReviewHoldError,
  );
  const confirmed = orders.getOrder(reviewed.id);
  assert.equal(confirmed.state, 'CONFIRMED');
  assert.ok(orders.opsQueue().some((row) => row.id === reviewed.id));

  const cleared = orders.clearRisk(reviewed.id);
  assert.equal(cleared.riskVerdict, 'ALLOW');
  const released = orders.release(reviewed.id);
  assert.equal(released.state, 'RELEASED');
  assert.equal(released.netMinor, 115_200);
  assert.equal(held.state, 'PAID_HELD');
});

test('an L0 seller is blocked by the risk verdict', () => {
  const { db, clock, ledger, adapter, orders, wallet } = setup();
  wallet.setKycLevel(SELLER, 'L0');
  const withoutLimits = new OrderService(
    db,
    ledger,
    clock,
    adapter,
    new TimerStore(db),
    undefined,
    undefined,
    new SandboxRiskAssessor(db),
  );
  const blocked = withoutLimits.createOrder({
    sellerId: SELLER,
    itemTitle: 'Blocked order',
    unitPriceMinor: 7000,
    quantity: 1,
    shippingMinor: 1000,
  });
  assert.throws(
    () => withoutLimits.startPayment(blocked.id),
    RiskBlockedError,
  );
  assert.equal(withoutLimits.getOrder(blocked.id).state, 'CREATED');
  assert.ok(orders);
});
