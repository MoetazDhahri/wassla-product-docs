import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  buildTransactions,
  filterTransactions,
  foldOrderEvents,
  paginateTransactions,
  receiptFor,
  toTransactionListView,
  toTransactionView,
} from '../src/index.ts';
import { at, created, releasedOrder, snapshot, step } from './helpers.ts';

function rowsFor(events: Parameters<typeof foldOrderEvents>[0]) {
  return buildTransactions(foldOrderEvents(events).values());
}

const heldOrder = (orderId: string, createdAt: Date) => {
  const order = snapshot({ orderId, createdAt });
  return [created(order), step(orderId, 2, 'order.paid', 'PAID_HELD', at(1))];
};

test('rows are newest first and carry the order facts', () => {
  const rows = rowsFor([
    ...heldOrder('order-old', new Date('2026-11-01T10:00:00Z')),
    ...heldOrder('order-new', new Date('2026-12-01T10:00:00Z')),
  ]);

  assert.deepEqual(
    rows.map((row) => row.orderId),
    ['order-new', 'order-old'],
  );
  assert.equal(rows[0]?.buyerFirstName, 'Claire');
  assert.equal(rows[0]?.totalMinor, 8_000);
  assert.match(rows[0]?.receiptUrl ?? '', /^https:\/\/wassla\.example\/receipts\//);
});

test('fee and net are null until the order is released', () => {
  const held = rowsFor(heldOrder('order-h', new Date('2026-12-01T10:00:00Z')));
  assert.equal(held[0]?.feeMinor, null);
  assert.equal(held[0]?.netMinor, null);
  assert.equal(held[0]?.releasedAt, undefined);

  const released = rowsFor(releasedOrder('order-r'));
  assert.equal(released[0]?.feeMinor, 320);
  assert.equal(released[0]?.netMinor, 7_680);
  assert.equal(released[0]?.releasedAt?.toISOString(), at(1_560).toISOString());
});

test('filters combine state, date range and search', () => {
  const rows = rowsFor([
    ...heldOrder('order-a', new Date('2026-12-01T10:00:00Z')),
    ...heldOrder('order-b', new Date('2026-12-03T10:00:00Z')),
    ...releasedOrder('order-c'),
  ]);

  assert.equal(filterTransactions(rows, { state: 'PAID_HELD' }).length, 2);
  assert.equal(filterTransactions(rows, { state: 'RELEASED' }).length, 1);

  assert.deepEqual(
    filterTransactions(rows, {
      from: new Date('2026-12-02T00:00:00Z'),
      to: new Date('2026-12-04T00:00:00Z'),
    }).map((row) => row.orderId),
    ['order-b'],
  );

  assert.deepEqual(
    filterTransactions(rows, { search: 'ws-orderc' }).map((row) => row.orderId),
    ['order-c'],
  );
  // The buyer's first name is searchable too (P4-019).
  assert.equal(filterTransactions(rows, { search: 'claire' }).length, 3);
  assert.equal(filterTransactions(rows, { search: 'nobody' }).length, 0);
});

test('pagination walks the list with an opaque cursor', () => {
  const rows = rowsFor(
    Array.from({ length: 5 }, (_, index) =>
      heldOrder(`order-${index}`, new Date(Date.UTC(2026, 11, index + 1, 10))),
    ).flat(),
  );

  const first = paginateTransactions(rows, { limit: 2 });
  assert.equal(first.items.length, 2);
  assert.ok(first.nextCursor);

  const second = paginateTransactions(rows, { limit: 2, cursor: first.nextCursor ?? '' });
  assert.equal(second.items.length, 2);
  assert.notEqual(second.items[0]?.orderId, first.items[0]?.orderId);

  const last = paginateTransactions(rows, { limit: 2, cursor: second.nextCursor ?? '' });
  assert.equal(last.items.length, 1);
  assert.equal(last.nextCursor, null);
});

test('the page size is clamped to the contract limits', () => {
  const rows = rowsFor(heldOrder('order-1', new Date('2026-12-01T10:00:00Z')));

  assert.equal(paginateTransactions(rows, { limit: 0 }).items.length, 1);
  assert.equal(paginateTransactions(rows, { limit: 500 }).items.length, 1);
});

test('a released order receipt shows fee, net and no refund', () => {
  const projection = foldOrderEvents(releasedOrder('order-rc')).get('order-rc');
  assert.ok(projection);

  const receipt = receiptFor(projection);
  assert.equal(receipt.totalMinor, 8_000);
  assert.equal(receipt.feeMinor, 320);
  assert.equal(receipt.netMinor, 7_680);
  assert.equal(receipt.refundedMinor, 0);
  assert.equal(receipt.releasedAt?.toISOString(), at(1_560).toISOString());
});

test('a refunded order receipt exposes the refund lines', () => {
  const order = snapshot({ orderId: 'order-rf' });
  const events = [
    created(order),
    step('order-rf', 2, 'order.paid', 'PAID_HELD', at(1)),
    step('order-rf', 3, 'order.refunded', 'REFUNDED', at(30), { refundedTotalMinor: 8_000 }),
  ];
  const projection = foldOrderEvents(events).get('order-rf');
  assert.ok(projection);

  const receipt = receiptFor(projection);
  assert.equal(receipt.state, 'REFUNDED');
  assert.equal(receipt.refundedMinor, 8_000);
});

test('the wire view matches the contract field names and formats', () => {
  const rows = rowsFor(releasedOrder('order-v'));
  const view = toTransactionView(rows[0] as (typeof rows)[number]);

  assert.deepEqual(Object.keys(view).sort(), [
    'counterparty_first_name',
    'created_at',
    'currency',
    'fee_minor',
    'net_minor',
    'order_id',
    'public_ref',
    'receipt_url',
    'released_at',
    'state',
    'total_minor',
    'updated_at',
  ]);
  assert.equal(view.created_at, new Date('2026-12-01T10:00:00Z').toISOString());
  assert.equal(view.fee_minor, 320);
});

test('a null fee survives the wire view', () => {
  const rows = rowsFor(heldOrder('order-n', new Date('2026-12-01T10:00:00Z')));
  const view = toTransactionView(rows[0] as (typeof rows)[number]);

  assert.equal(view.fee_minor, null);
  assert.equal(view.net_minor, null);
  assert.equal('released_at' in view, false);
});

test('a page maps to the contract list shape', () => {
  const rows = rowsFor(heldOrder('order-p', new Date('2026-12-01T10:00:00Z')));
  const list = toTransactionListView(paginateTransactions(rows, { limit: 1 }));

  assert.equal(list.items.length, 1);
  assert.equal(list.next_cursor, null);
});
