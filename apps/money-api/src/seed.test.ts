import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORDER_STATES } from '@wassla/domain';
import { CardService } from './cards/card-service.js';
import { openDatabase } from './db/database.js';
import { LedgerRepository } from './ledger/ledger-repository.js';
import { OrderService } from './orders/order-service.js';
import { TimerService, TimerStore } from './orders/timers.js';
import { Clock } from './platform/clock.js';
import { SandboxPartnerAdapter } from './platform/partner-adapter.js';
import { StepUpService } from './platform/step-up.js';
import { seedDemoState } from './seed.js';
import { WalletService } from './wallet/wallet-service.js';

test('the demo seed creates one order in every state plus a card', () => {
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
  const wallet = new WalletService(db, ledger, clock, orders);
  const stepUp = new StepUpService(db, clock);
  const cards = new CardService(db, ledger, clock, stepUp);

  const result = seedDemoState({ orders, wallet, cards });
  const states = new Set(result.orders.map((order) => order.state));
  for (const state of ORDER_STATES) {
    assert.equal(states.has(state), true, `missing seeded state ${state}`);
  }
  assert.equal(states.size, ORDER_STATES.length);
  assert.equal(result.orders.length, ORDER_STATES.length);
  assert.equal(orders.listOrders().length, ORDER_STATES.length);

  for (const seeded of result.orders) {
    assert.equal(orders.getOrder(seeded.id).totalMinor, 8000);
  }
  const released = result.orders.find((order) => order.state === 'RELEASED');
  assert.ok(released);
  assert.equal(orders.getOrder(released.id).feeMinor, 320);
  assert.equal(orders.getOrder(released.id).netMinor, 7680);
  const refunded = result.orders.find((order) => order.state === 'REFUNDED');
  assert.ok(refunded);
  assert.equal(orders.getOrder(refunded.id).feeMinor, 0);
  const partial = result.orders.find(
    (order) => order.state === 'PARTIALLY_REFUNDED',
  );
  assert.ok(partial);
  assert.equal(orders.getOrder(partial.id).feeMinor, 240);
  assert.equal(orders.getOrder(partial.id).netMinor, 5760);

  assert.equal(cards.listCards(result.sellerId).length, 1);
  assert.equal(
    wallet.getSettings(result.sellerId).settings.kycLevel,
    'L2',
  );
  assert.ok(result.availableMinor > 0);
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});

test('the staged delivered order auto-releases after 5 accelerated minutes', () => {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  const ledger = new LedgerRepository(db);
  const store = new TimerStore(db);
  const orders = new OrderService(
    db,
    ledger,
    clock,
    new SandboxPartnerAdapter(),
    store,
  );
  const wallet = new WalletService(db, ledger, clock, orders);
  const stepUp = new StepUpService(db, clock);
  const cards = new CardService(db, ledger, clock, stepUp);
  const result = seedDemoState({ orders, wallet, cards });
  const staged = result.orders.find(
    (order) => order.state === 'DELIVERED_PENDING',
  );
  assert.ok(staged);

  clock.advanceReal(5);
  const run = new TimerService(db, clock, store, orders).runDue();
  assert.deepEqual(run.failed, []);
  assert.equal(orders.getOrder(staged.id).state, 'RELEASED');
  assert.equal(ledger.integrityCheck().ok, true);
});
