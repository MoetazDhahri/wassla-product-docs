import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ReadModelError, foldOrderEvents } from '../src/index.ts';
import { at, created, releasedOrder, snapshot, step } from './helpers.ts';

test('the fold reaches the final state with its timestamps and amounts', () => {
  const projections = foldOrderEvents(releasedOrder('order-a'));
  const projection = projections.get('order-a');

  assert.equal(projection?.state, 'RELEASED');
  assert.equal(projection?.order.publicRef, 'WS-ORDERA');
  assert.equal(projection?.feeMinor, 320);
  assert.equal(projection?.netMinor, 7_680);
  assert.equal(projection?.refundedMinor, 0);
  assert.equal(projection?.releasedAt?.toISOString(), at(1_560).toISOString());
  assert.equal(projection?.updatedAt.toISOString(), at(1_560).toISOString());
  assert.equal(projection?.lastSequence, 6);
});

test('events are applied by sequence, not by arrival order', () => {
  const events = releasedOrder('order-b');
  const scrambled = [...events].reverse();

  const sorted = foldOrderEvents(events).get('order-b');
  const unsorted = foldOrderEvents(scrambled).get('order-b');

  assert.equal(unsorted?.state, sorted?.state);
  assert.equal(unsorted?.feeMinor, sorted?.feeMinor);
  assert.equal(unsorted?.lastSequence, sorted?.lastSequence);
  assert.equal(unsorted?.updatedAt.toISOString(), sorted?.updatedAt.toISOString());
});

test('a replayed sequence is applied once', () => {
  const events = releasedOrder('order-c');
  const withDuplicate = [...events, events[5] as (typeof events)[number]];

  const once = foldOrderEvents(events).get('order-c');
  const twice = foldOrderEvents(withDuplicate).get('order-c');

  assert.deepEqual(twice, once);
  assert.equal(twice?.lastSequence, 6);
});

test('folding the same log twice gives the same projection', () => {
  assert.deepEqual(
    foldOrderEvents(releasedOrder('order-d')),
    foldOrderEvents(releasedOrder('order-d')),
  );
});

test('the cumulative refund keeps the highest value, never the sum', () => {
  const order = snapshot({ orderId: 'order-e' });
  const events = [
    created(order),
    step('order-e', 2, 'order.paid', 'PAID_HELD', at(1)),
    step('order-e', 3, 'order.partially_refunded', 'PARTIALLY_REFUNDED', at(10), {
      refundedTotalMinor: 2_000,
    }),
    step('order-e', 4, 'order.partially_refunded', 'PARTIALLY_REFUNDED', at(20), {
      refundedTotalMinor: 3_000,
    }),
  ];

  assert.equal(foldOrderEvents(events).get('order-e')?.refundedMinor, 3_000);
});

test('an order with no creation event is skipped, not guessed', () => {
  const events = [
    step('order-f', 2, 'order.paid', 'PAID_HELD', at(1)),
    step('order-f', 3, 'order.released', 'RELEASED', at(2)),
  ];

  assert.equal(foldOrderEvents(events).has('order-f'), false);
});

test('a creation event that carries the wrong snapshot is refused', () => {
  const other = snapshot({ orderId: 'someone-else' });
  const events = [{ ...created(other), orderId: 'order-g' }];

  assert.throws(() => foldOrderEvents(events), ReadModelError);
});

test('a refund larger than the total is refused', () => {
  const order = snapshot({ orderId: 'order-h' });
  const events = [
    created(order),
    step('order-h', 2, 'order.refunded', 'REFUNDED', at(5), { refundedTotalMinor: 9_000 }),
  ];

  assert.throws(() => foldOrderEvents(events), ReadModelError);
});

test('a non-positive sequence is refused', () => {
  assert.throws(() => foldOrderEvents([{ ...created(), sequence: 0 }]), ReadModelError);
});

test('several orders are folded independently', () => {
  const events = [...releasedOrder('order-i'), ...releasedOrder('order-j')];
  const projections = foldOrderEvents(events);

  assert.equal(projections.size, 2);
  assert.equal(projections.get('order-i')?.state, 'RELEASED');
  assert.equal(projections.get('order-j')?.state, 'RELEASED');
});
