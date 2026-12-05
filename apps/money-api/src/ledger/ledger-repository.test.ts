import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  IdempotencyConflictError,
  Money,
  UnbalancedPostingError,
  capturePosting,
  computeFee,
  computeNet,
  feeSweepPosting,
  partialRefundPosting,
  payoutPaidPosting,
  payoutRequestPosting,
  refundHeldPosting,
  refundPaidPosting,
  releasePosting,
  validatePosting,
} from '@wassla/domain';
import { openDatabase, type Db } from '../db/database.js';
import { LedgerRepository } from './ledger-repository.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');
const SELLER = 'seller-hamdi';

function setup(): { db: Db; ledger: LedgerRepository } {
  const db = openDatabase(':memory:');
  return { db, ledger: new LedgerRepository(db) };
}

function balance(
  ledger: LedgerRepository,
  code: Parameters<LedgerRepository['getBalance']>[0],
  ownerId: string | undefined,
  currency: 'EUR' | 'TND' = 'EUR',
): number {
  return ledger.getBalance(code, ownerId, currency).minor;
}

test('the €80 escrow flow produces exactly the documented balances', () => {
  const { ledger } = setup();
  const gross = Money.of(8000, 'EUR');
  const fee = computeFee(gross);
  const net = computeNet(gross);

  ledger.post(
    capturePosting({
      orderId: 'ord-1',
      sellerId: SELLER,
      amount: gross,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-101', undefined), 8000);
  assert.equal(balance(ledger, 'LA-201', SELLER), 8000);
  assert.equal(balance(ledger, 'LA-202', SELLER), 0);

  ledger.post(
    releasePosting({
      orderId: 'ord-1',
      sellerId: SELLER,
      gross,
      fee,
      net,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-201', SELLER), 0);
  assert.equal(balance(ledger, 'LA-202', SELLER), 7680);
  assert.equal(balance(ledger, 'LA-301', undefined), 320);

  ledger.post(
    feeSweepPosting({
      sweepId: 'sweep-1',
      amount: fee,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-111', undefined), 320);
  assert.equal(balance(ledger, 'LA-101', undefined), 7680);

  ledger.post(
    payoutRequestPosting({
      payoutId: 'pay-1',
      sellerId: SELLER,
      amount: Money.of(5000, 'EUR'),
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-202', SELLER), 2680);
  assert.equal(balance(ledger, 'LA-203', SELLER), 5000);

  ledger.post(
    payoutPaidPosting({
      payoutId: 'pay-1',
      sellerId: SELLER,
      amount: Money.of(5000, 'EUR'),
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-203', SELLER), 0);
  assert.equal(balance(ledger, 'LA-101', undefined), 2680);

  const report = ledger.integrityCheck();
  assert.equal(report.ok, true);
  assert.equal(report.totalDebitMinor, report.totalCreditMinor);
});

test('a full refund returns the money and books no fee', () => {
  const { ledger } = setup();
  const gross = Money.of(8000, 'EUR');
  ledger.post(
    capturePosting({
      orderId: 'ord-refund',
      sellerId: SELLER,
      amount: gross,
      effectiveAt: NOW,
    }),
  );
  ledger.post(
    refundHeldPosting({
      orderId: 'ord-refund',
      sellerId: SELLER,
      amount: gross,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-201', SELLER), 0);
  assert.equal(balance(ledger, 'LA-211', undefined), 8000);

  ledger.post(
    refundPaidPosting({
      orderId: 'ord-refund',
      amount: gross,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-211', undefined), 0);
  assert.equal(balance(ledger, 'LA-101', undefined), 0);
  assert.equal(balance(ledger, 'LA-301', undefined), 0);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('a €20 partial refund releases €60 and charges €2.40', () => {
  const { ledger } = setup();
  const gross = Money.of(8000, 'EUR');
  const refund = Money.of(2000, 'EUR');
  const released = gross.subtract(refund);
  const fee = computeFee(released);
  const net = computeNet(released);

  ledger.post(
    capturePosting({
      orderId: 'ord-partial',
      sellerId: SELLER,
      amount: gross,
      effectiveAt: NOW,
    }),
  );
  ledger.post(
    partialRefundPosting({
      orderId: 'ord-partial',
      sellerId: SELLER,
      gross,
      refund,
      net,
      fee,
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-201', SELLER), 0);
  assert.equal(balance(ledger, 'LA-211', undefined), 2000);
  assert.equal(balance(ledger, 'LA-202', SELLER), 5760);
  assert.equal(balance(ledger, 'LA-301', undefined), 240);
  assert.equal(ledger.integrityCheck().ok, true);
});

test('replaying the same idempotency key writes nothing new', () => {
  const { ledger } = setup();
  const input = {
    orderId: 'ord-idem',
    sellerId: SELLER,
    amount: Money.of(8000, 'EUR'),
    idempotencyRef: 'same-key',
    effectiveAt: NOW,
  };
  const first = ledger.post(capturePosting(input));
  const second = ledger.post(capturePosting(input));

  assert.equal(first.replayed, false);
  assert.equal(second.replayed, true);
  assert.equal(first.id, second.id);
  assert.equal(ledger.countPostings(), 1);
  assert.equal(balance(ledger, 'LA-201', SELLER), 8000);
});

test('reusing a key with a different payload is a conflict', () => {
  const { ledger } = setup();
  ledger.post(
    capturePosting({
      orderId: 'ord-a',
      sellerId: SELLER,
      amount: Money.of(8000, 'EUR'),
      idempotencyRef: 'conflict-key',
      effectiveAt: NOW,
    }),
  );
  assert.throws(
    () =>
      ledger.post(
        capturePosting({
          orderId: 'ord-b',
          sellerId: SELLER,
          amount: Money.of(9000, 'EUR'),
          idempotencyRef: 'conflict-key',
          effectiveAt: NOW,
        }),
      ),
    IdempotencyConflictError,
  );
});

test('the domain rejects an unbalanced posting before SQL', () => {
  assert.throws(
    () =>
      validatePosting({
        kind: 'P-01',
        idempotencyRef: 'bad',
        currency: 'EUR',
        effectiveAt: NOW,
        lines: [
          { accountCode: 'LA-101', direction: 'DEBIT', amount: Money.of(8000, 'EUR') },
          { accountCode: 'LA-201', direction: 'CREDIT', amount: Money.of(7000, 'EUR'), ownerId: SELLER },
        ],
      }),
    UnbalancedPostingError,
  );
});

test('the database refuses an unbalanced posting at INSERT', () => {
  const { db } = setup();
  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO ledger_postings
             (id, ledger_seq, kind, idempotency_ref, currency,
              debit_total_minor, credit_total_minor, line_count,
              effective_at, recorded_at, actor_type)
           VALUES ('bad', 1, 'P-01', 'bad-ref', 'EUR', 8000, 7000, 2,
                   '2026-12-05', '2026-12-05', 'SYSTEM')`,
        )
        .run(),
    /CHECK|constraint/i,
  );
});

test('the database refuses lines that do not sum to the declared totals', () => {
  const { db } = setup();
  const account = db
    .prepare(
      `INSERT INTO ledger_accounts
         (id, code, name, account_type, normal_side, owner_type, owner_id,
          currency, allow_negative, status, created_at)
       VALUES ('acct-a', 'LA-101', 'Client funds', 'ASSET', 'DEBIT', 'PLATFORM', '',
               'EUR', 0, 'OPEN', '2026-12-05')`,
    )
    .run();
  assert.ok(account);

  db.prepare(
    `INSERT INTO ledger_postings
       (id, ledger_seq, kind, idempotency_ref, currency, debit_total_minor,
        credit_total_minor, line_count, effective_at, recorded_at, actor_type)
     VALUES ('pst-bad', 1, 'P-01', 'bad-lines', 'EUR', 8000, 8000, 2,
             '2026-12-05', '2026-12-05', 'SYSTEM')`,
  ).run();
  db.prepare(
    `INSERT INTO ledger_lines
       (id, posting_id, line_no, account_id, direction, amount_minor, currency)
     VALUES ('l1', 'pst-bad', 1, 'acct-a', 'DEBIT', 8000, 'EUR')`,
  ).run();
  assert.throws(
    () =>
      db
        .prepare(
          `INSERT INTO ledger_lines
             (id, posting_id, line_no, account_id, direction, amount_minor, currency)
           VALUES ('l2', 'pst-bad', 2, 'acct-a', 'CREDIT', 7000, 'EUR')`,
        )
        .run(),
    /LEDGER_UNBALANCED_POSTING/,
  );
});

test('postings and lines are immutable in the database', () => {
  const { db, ledger } = setup();
  ledger.post(
    capturePosting({
      orderId: 'ord-immutable',
      sellerId: SELLER,
      amount: Money.of(8000, 'EUR'),
      effectiveAt: NOW,
    }),
  );
  assert.throws(
    () => db.prepare("UPDATE ledger_postings SET kind = 'P-99'").run(),
    /LEDGER_IMMUTABLE/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM ledger_lines').run(),
    /LEDGER_IMMUTABLE/,
  );
  assert.throws(
    () => db.prepare('DELETE FROM ledger_postings').run(),
    /LEDGER_IMMUTABLE/,
  );
});

test('a seller balance can never go negative', () => {
  const { db, ledger } = setup();
  ledger.post(
    capturePosting({
      orderId: 'ord-overdraw',
      sellerId: SELLER,
      amount: Money.of(8000, 'EUR'),
      effectiveAt: NOW,
    }),
  );
  assert.throws(
    () =>
      ledger.post(
        payoutRequestPosting({
          payoutId: 'pay-overdraw',
          sellerId: SELLER,
          amount: Money.of(5000, 'EUR'),
          effectiveAt: NOW,
        }),
      ),
    /LEDGER_INSUFFICIENT_FUNDS/,
  );
  assert.equal(ledger.countPostings(), 1);
  assert.equal(balance(ledger, 'LA-202', SELLER), 0);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM ledger_lines').get()!.c, 2);
});

test('EUR and TND balances are separate ledgers', () => {
  const { ledger } = setup();
  ledger.post(
    capturePosting({
      orderId: 'ord-eur',
      sellerId: SELLER,
      amount: Money.of(8000, 'EUR'),
      effectiveAt: NOW,
    }),
  );
  ledger.post(
    capturePosting({
      orderId: 'ord-tnd',
      sellerId: SELLER,
      amount: Money.of(261120, 'TND'),
      effectiveAt: NOW,
    }),
  );
  assert.equal(balance(ledger, 'LA-201', SELLER, 'EUR'), 8000);
  assert.equal(balance(ledger, 'LA-201', SELLER, 'TND'), 261120);
  assert.equal(ledger.integrityCheck().ok, true);
});
