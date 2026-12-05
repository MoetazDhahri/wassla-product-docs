import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LimitExceededError } from '@wassla/domain';
import { openDatabase } from '../db/database.js';
import { LedgerRepository } from '../ledger/ledger-repository.js';
import { Clock } from '../platform/clock.js';
import { QrPaymentService } from './qr-payment-service.js';

const SELLER = 'seller-hamdi';

function setup(level: 'L1' | 'L2' = 'L2'): {
  qr: QrPaymentService;
  ledger: LedgerRepository;
  db: ReturnType<typeof openDatabase>;
} {
  const db = openDatabase(':memory:');
  const clock = new Clock('ACCELERATED', new Date('2026-12-05T10:00:00Z'));
  db.prepare(
    `INSERT INTO seller_settings
       (seller_id, kyc_level, receive_currency, created_at, updated_at)
     VALUES (?, ?, 'EUR', ?, ?)`,
  ).run(
    SELLER,
    level,
    clock.now().toISOString(),
    clock.now().toISOString(),
  );
  return {
    qr: new QrPaymentService(db, new LedgerRepository(db), clock),
    ledger: new LedgerRepository(db),
    db,
  };
}

test('L1 cannot create a QR payment; L2 can', () => {
  const l1 = setup('L1');
  assert.throws(
    () => l1.qr.create(SELLER, { amountMinor: 5000 }),
    LimitExceededError,
  );
  const l2 = setup('L2');
  const payment = l2.qr.create(SELLER, { amountMinor: 5000 });
  assert.equal(payment.status, 'PENDING');
  assert.match(payment.qrPayload, /^wassla:\/\/pay\//);
});

test('paying a QR payment credits AVAILABLE and keeps coverage', () => {
  const { qr, ledger } = setup();
  const payment = qr.create(SELLER, { amountMinor: 5000 });
  const paid = qr.pay(payment.id);
  assert.equal(paid.status, 'PAID');
  assert.equal(ledger.getBalance('LA-202', SELLER, 'EUR').minor, 5000);
  assert.equal(ledger.getBalance('LA-101', undefined, 'EUR').minor, 5000);
  assert.equal(ledger.coverageCheck('EUR').ok, true);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a cancelled QR payment moves no money', () => {
  const { qr, ledger } = setup();
  const payment = qr.create(SELLER, { amountMinor: 5000 });
  const cancelled = qr.cancel(payment.id);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(ledger.countPostings(), 0);
  assert.equal(qr.list(SELLER).length, 1);
});

test('the per-order limit applies to QR payments', () => {
  const { qr } = setup();
  assert.throws(
    () => qr.create(SELLER, { amountMinor: 100_001 }),
    (error: unknown) =>
      error instanceof LimitExceededError &&
      error.code === 'LIMIT_PER_ORDER',
  );
});
