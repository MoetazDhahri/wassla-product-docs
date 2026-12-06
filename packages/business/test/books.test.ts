import test from 'node:test';
import assert from 'node:assert/strict';

import { BooksError, BooksService } from '../src/books.ts';
import { OfflineSyncService } from '../src/offline.ts';
import { buildInvoice, buildMonthlyStatement, createPrivateExport, toCsv } from '../src/exports.ts';

const now = new Date('2026-03-15T12:00:00Z');

function books() {
  return new BooksService({ now: () => now });
}

test('manual entries use the fixed categories and evidence grades', () => {
  const service = books();
  const grade1 = service.createManualEntry({
    sellerId: 's1',
    type: 'income',
    category: 'INC-PROD',
    amountMinor: 80_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-01T10:00:00Z'),
  });
  const grade2 = service.createManualEntry({
    sellerId: 's1',
    type: 'expense',
    category: 'EXP-PACK',
    amountMinor: 12_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-02T10:00:00Z'),
    attachments: ['receipt.jpg'],
  });
  assert.equal(grade1.grade, 1);
  assert.equal(grade2.grade, 2);
  assert.throws(
    () =>
      service.createManualEntry({
        sellerId: 's1',
        type: 'income',
        category: 'EXP-PACK',
        amountMinor: 1,
        currency: 'TND',
        occurredAt: now,
      }),
    BooksError,
  );
});

test('editing a manual entry does not raise its grade', () => {
  const service = books();
  const entry = service.createManualEntry({
    sellerId: 's1',
    type: 'income',
    category: 'INC-PROD',
    amountMinor: 10_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-01T10:00:00Z'),
  });
  const edited = service.editEntry(entry.id, { amountMinor: 20_000 });
  assert.equal(edited.grade, 1);
  const withEvidence = service.attachEvidence(entry.id, 'invoice.jpg');
  assert.equal(withEvidence.grade, 2);
});

test('order release creates gross income and fee expense exactly once', () => {
  const service = books();
  const first = service.applyOrderRelease({
    sellerId: 's1',
    orderId: 'o1',
    grossMinor: 8000,
    feeMinor: 320,
    netMinor: 7680,
    currency: 'EUR',
    releasedAt: new Date('2026-03-03T10:00:00Z'),
  });
  const second = service.applyOrderRelease({
    sellerId: 's1',
    orderId: 'o1',
    grossMinor: 8000,
    feeMinor: 320,
    netMinor: 7680,
    currency: 'EUR',
    releasedAt: new Date('2026-03-03T10:00:00Z'),
  });
  assert.equal(first.length, 2);
  assert.equal(second.length, 2);
  assert.equal(service.listEntries('s1').length, 2);
  assert.equal(first[0]?.grade, 3);
  assert.equal(first[1]?.amountMinor, 320);
});

test('card spend maps to the fixed table and blocked groups are refused', () => {
  const service = books();
  const entry = service.applyCardSpend({
    sellerId: 's1',
    transactionId: 'c1',
    amountMinor: 20_000,
    currency: 'TND',
    merchantGroup: 'Fuel and service stations',
    settledAt: new Date('2026-03-04T10:00:00Z'),
  });
  assert.equal(entry.category, 'EXP-TRANS');
  assert.equal(entry.grade, 3);
  assert.throws(
    () =>
      service.applyCardSpend({
        sellerId: 's1',
        transactionId: 'c2',
        amountMinor: 1,
        currency: 'TND',
        merchantGroup: 'Gambling and betting',
        settledAt: now,
      }),
    BooksError,
  );
});

test('monthly summary and CSV export use the saved entries only', () => {
  const service = books();
  service.createManualEntry({
    sellerId: 's1',
    type: 'income',
    category: 'INC-PROD',
    amountMinor: 100_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-01T10:00:00Z'),
  });
  const expense = service.createManualEntry({
    sellerId: 's1',
    type: 'expense',
    category: 'EXP-PACK',
    amountMinor: 20_000,
    currency: 'TND',
    occurredAt: new Date('2026-03-02T10:00:00Z'),
  });
  service.voidEntry(expense.id, 'duplicate');
  const summary = service.monthlySummary('s1', 'TND', 2026, 3);
  assert.equal(summary.incomeMinor, 100_000);
  assert.equal(summary.expensesMinor, 0);
  assert.equal(summary.netMinor, 100_000);
  const statement = buildMonthlyStatement({
    books: service,
    sellerId: 's1',
    currency: 'TND',
    year: 2026,
    month: 3,
  });
  assert.equal(statement.summary.netMinor, 100_000);
  assert.match(toCsv(statement.entries), /INC-PROD/);
});

test('private exports and invoices carry the legal and simulation notes', () => {
  const exportFile = createPrivateExport('a,b\n1,2', { now });
  assert.equal(exportFile.private, true);
  assert.equal(exportFile.expiresAt.getTime(), now.getTime() + 10 * 60_000);
  const invoice = buildInvoice({
    orderId: 'o1',
    seller: { name: 'Hamdi' },
    buyer: { name: 'Claire' },
    lines: [{ description: 'Oil', amountMinor: 8000 }],
    feeMinor: 320,
    currency: 'EUR',
  });
  assert.equal(invoice.netMinor, 7680);
  assert.match(invoice.legalNote, /Not a legal e-invoice/);
  assert.equal(invoice.simulation, true);
});

test('offline sync deduplicates client IDs and rejects money movement', () => {
  const service = books();
  const sync = new OfflineSyncService(service);
  const entry = {
    sellerId: 's1',
    type: 'income' as const,
    category: 'INC-PROD',
    amountMinor: 10_000,
    currency: 'TND' as const,
    occurredAt: new Date('2026-03-01T10:00:00Z'),
    clientId: 'client-1',
    createdAt: new Date('2026-03-05T10:00:00Z'),
  };
  const first = sync.sync([entry, entry]);
  assert.equal(first.accepted.length, 2);
  assert.equal(service.listEntries('s1').length, 1);
  const rejected = sync.sync([
    {
      ...entry,
      clientId: 'client-2',
      category: 'WITHDRAW-FUNDS',
    },
  ]);
  assert.equal(rejected.rejected.length, 1);
});

test('order refunds reverse the order entries once', () => {
  const service = books();
  service.applyOrderRelease({
    sellerId: 's1',
    orderId: 'o2',
    grossMinor: 8000,
    feeMinor: 320,
    netMinor: 7680,
    currency: 'EUR',
    releasedAt: new Date('2026-03-03T10:00:00Z'),
  });
  const first = service.applyOrderRefund('o2', 's1', new Date('2026-03-06T10:00:00Z'), 'EUR');
  const second = service.applyOrderRefund('o2', 's1', new Date('2026-03-06T10:00:00Z'), 'EUR');
  assert.equal(first.length, 2);
  assert.equal(second.length, 0);
});
