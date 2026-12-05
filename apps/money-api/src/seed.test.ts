import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CardService } from './cards/card-service.js';
import { openDatabase } from './db/database.js';
import { LedgerRepository } from './ledger/ledger-repository.js';
import { OrderService } from './orders/order-service.js';
import { TimerStore } from './orders/timers.js';
import { Clock } from './platform/clock.js';
import { SandboxPartnerAdapter } from './platform/partner-adapter.js';
import { seedDemoState } from './seed.js';
import { WalletService } from './wallet/wallet-service.js';

test('the demo seed creates a released, a held and a staged order plus a card', () => {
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
  const cards = new CardService(db, ledger, clock);

  const result = seedDemoState({ orders, wallet, cards });
  const states = new Set(result.orders.map((order) => order.state));
  assert.equal(states.has('RELEASED'), true);
  assert.equal(states.has('PAID_HELD'), true);
  assert.equal(states.has('DELIVERED_PENDING'), true);

  assert.equal(cards.listCards(result.sellerId).length, 1);
  assert.equal(
    wallet.getSettings(result.sellerId).settings.kycLevel,
    'L2',
  );
  assert.ok(result.availableMinor > 0);
  assert.equal(ledger.integrityCheck().ok, true);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
});
