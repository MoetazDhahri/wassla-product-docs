import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  ReadModelError,
  buildDashboard,
  buildTransactions,
  foldOrderEvents,
  fromMoneyOrders,
  moneyOrderEvents,
} from '../src/index.ts';
import type { MoneyOrderRow } from '../src/index.ts';

function row(overrides: Partial<MoneyOrderRow> = {}): MoneyOrderRow {
  return {
    id: '00000000-0000-7000-8000-000000000001',
    public_ref: 'WS-8F2K1Q',
    seller_id: '00000000-0000-7000-8000-0000000000aa',
    state: 'PAID_HELD',
    // pg returns bigint as a string.
    unit_price_minor: '7000',
    quantity: 1,
    shipping_minor: '1000',
    total_minor: '8000',
    currency: 'EUR',
    fee_minor: null,
    net_minor: null,
    refunded_minor: '0',
    created_at: new Date('2026-12-01T10:00:00Z'),
    updated_at: new Date('2026-12-01T10:01:00Z'),
    released_at: null,
    buyer_first_name: 'Claire',
    ...overrides,
  };
}

test('bigint strings from pg become checked integers', () => {
  const projections = fromMoneyOrders([row()]);
  const projection = projections.get('00000000-0000-7000-8000-000000000001');

  assert.equal(projection?.order.totalMinor, 8_000);
  assert.equal(projection?.order.unitPriceMinor, 7_000);
  assert.equal(projection?.refundedMinor, 0);
  assert.equal(projection?.state, 'PAID_HELD');
  assert.equal(projection?.order.buyerFirstName, 'Claire');
});

test('a released order keeps its fee, net and release date', () => {
  const releasedAt = new Date('2026-12-05T18:00:00Z');
  const projections = fromMoneyOrders([
    row({ state: 'RELEASED', fee_minor: '320', net_minor: '7680', released_at: releasedAt }),
  ]);

  const projection = [...projections.values()][0];
  assert.equal(projection?.feeMinor, 320);
  assert.equal(projection?.netMinor, 7_680);
  assert.equal(projection?.releasedAt?.toISOString(), releasedAt.toISOString());
});

test('an invalid amount is refused, not silently rounded', () => {
  assert.throws(() => fromMoneyOrders([row({ total_minor: 'not-a-number' })]), ReadModelError);
  assert.throws(() => fromMoneyOrders([row({ total_minor: '1.5' })]), ReadModelError);
});

test('replaying the rebuilt log matches the live projection (P4-026)', () => {
  const rows = [
    row(),
    row({
      id: '00000000-0000-7000-8000-000000000002',
      public_ref: 'WS-9T4M2B',
      state: 'RELEASED',
      fee_minor: '320',
      net_minor: '7680',
      released_at: new Date('2026-12-05T18:00:00Z'),
      updated_at: new Date('2026-12-05T18:00:00Z'),
    }),
    row({
      id: '00000000-0000-7000-8000-000000000003',
      public_ref: 'WS-7Q1XZ9',
      state: 'SHIPPED',
      updated_at: new Date('2026-12-03T09:00:00Z'),
    }),
    row({
      id: '00000000-0000-7000-8000-000000000004',
      public_ref: 'WS-5R8N3K',
      state: 'PARTIALLY_REFUNDED',
      fee_minor: '240',
      net_minor: '5760',
      refunded_minor: '2000',
      updated_at: new Date('2026-12-06T12:00:00Z'),
    }),
  ];

  const live = fromMoneyOrders(rows);
  const replay = foldOrderEvents(moneyOrderEvents(rows));

  assert.deepEqual(buildTransactions(replay.values()), buildTransactions(live.values()));
  assert.deepEqual(buildDashboard(replay.values()), buildDashboard(live.values()));
});

test('a CREATED order has a single event and no representative step', () => {
  const events = moneyOrderEvents([row({ state: 'CREATED' })]);
  assert.equal(events.length, 1);
  assert.equal(events[0]?.event, 'order.created');
});

test('every non-created state maps to a real order event', () => {
  const states = [
    'AWAITING_PAYMENT',
    'PAID_HELD',
    'SHIPPED',
    'DELIVERED_PENDING',
    'CONFIRMED',
    'RELEASED',
    'DISPUTED',
    'REFUNDED',
    'PARTIALLY_REFUNDED',
    'EXPIRED',
    'CANCELLED',
  ] as const;

  for (const state of states) {
    const events = moneyOrderEvents([row({ state })]);
    assert.equal(events.length, 2, `${state} needs one state event`);
    assert.equal(events[1]?.state, state);
  }
});
