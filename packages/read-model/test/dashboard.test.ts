import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DASHBOARD_BUCKETS,
  buildDashboard,
  foldOrderEvents,
  toDashboardView,
} from '../src/index.ts';
import { at, created, releasedOrder, snapshot, step } from './helpers.ts';

function dashboardFor(events: Parameters<typeof foldOrderEvents>[0]) {
  return buildDashboard(foldOrderEvents(events).values());
}

function withState(orderId: string, state: Parameters<typeof step>[3], extra = {}) {
  const order = snapshot({ orderId });
  return [
    created(order),
    step(orderId, 2, 'order.paid', 'PAID_HELD', at(1)),
    step(orderId, 3, 'order.shipped', state, at(2), extra),
  ];
}

test('the three buckets are disjoint and cover the matching totals', () => {
  const events = [
    ...withState('held', 'PAID_HELD'),
    ...withState('transit', 'SHIPPED'),
    ...withState('delivered', 'DELIVERED_PENDING'),
    ...releasedOrder('released'),
  ];

  const dashboard = dashboardFor(events);

  assert.equal(dashboard.heldMinor + dashboard.inTransitMinor + dashboard.releasedMinor, 31_680);
  assert.equal(dashboard.heldMinor, 8_000);
  assert.equal(dashboard.inTransitMinor, 16_000);
  // Released is the net, not the gross: €80 paid out as €76.80.
  assert.equal(dashboard.releasedMinor, 7_680);
});

test('released uses the recorded net, and a partial refund uses the retained part', () => {
  const order = snapshot({ orderId: 'partial' });
  const events = [
    created(order),
    step('partial', 2, 'order.paid', 'PAID_HELD', at(1)),
    step('partial', 3, 'order.released', 'RELEASED', at(10), {
      releasedAmountMinor: 8_000,
      feeMinor: 320,
      netMinor: 7_680,
    }),
    // BR-FEE-11: after a €20 refund the fee becomes €2.40 and the seller keeps
    // €57.60. The writer computes that and records it on the event.
    step('partial', 4, 'order.partially_refunded', 'PARTIALLY_REFUNDED', at(20), {
      refundedTotalMinor: 2_000,
      netMinor: 5_760,
    }),
  ];

  const dashboard = dashboardFor(events);
  assert.equal(dashboard.releasedMinor, 5_760);
});

test('without a recorded net, a partial refund falls back to total minus refunded', () => {
  const order = snapshot({ orderId: 'partial-bare' });
  const events = [
    created(order),
    step('partial-bare', 2, 'order.paid', 'PAID_HELD', at(1)),
    step('partial-bare', 3, 'order.released', 'RELEASED', at(10)),
    step('partial-bare', 4, 'order.partially_refunded', 'PARTIALLY_REFUNDED', at(20), {
      refundedTotalMinor: 2_000,
    }),
  ];

  // Documented fallback: fee-ignorant, so release events should carry netMinor.
  assert.equal(dashboardFor(events).releasedMinor, 6_000);
});

test('counts by state include every state for the currency', () => {
  const dashboard = dashboardFor([
    ...withState('a', 'PAID_HELD'),
    ...withState('b', 'PAID_HELD'),
    ...releasedOrder('c'),
  ]);

  assert.equal(dashboard.countsByState.PAID_HELD, 2);
  assert.equal(dashboard.countsByState.RELEASED, 1);
  assert.equal(dashboard.countsByState.SHIPPED, undefined);
});

test('another currency is skipped, never converted', () => {
  const tnd = snapshot({ orderId: 'tnd', currency: 'TND' });
  const events = [
    created(tnd),
    step('tnd', 2, 'order.paid', 'PAID_HELD', at(1)),
    ...withState('eur', 'PAID_HELD'),
  ];

  const dashboard = dashboardFor(events);
  assert.equal(dashboard.currency, 'EUR');
  assert.equal(dashboard.heldMinor, 8_000);
  assert.equal(dashboard.countsByState.PAID_HELD, 1);
});

test('updatedAt is the latest event across the currency', () => {
  const dashboard = dashboardFor([...releasedOrder('a'), ...withState('b', 'PAID_HELD')]);
  assert.equal(dashboard.updatedAt.toISOString(), at(1_560).toISOString());
});

test('an empty model has zero buckets', () => {
  const dashboard = dashboardFor([]);
  assert.equal(dashboard.heldMinor, 0);
  assert.equal(dashboard.inTransitMinor, 0);
  assert.equal(dashboard.releasedMinor, 0);
  assert.deepEqual(dashboard.countsByState, {});
});

test('the buckets name the states a UI must label', () => {
  assert.deepEqual([...DASHBOARD_BUCKETS.held].sort(), ['CONFIRMED', 'DISPUTED', 'PAID_HELD']);
  assert.deepEqual([...DASHBOARD_BUCKETS.inTransit].sort(), ['DELIVERED_PENDING', 'SHIPPED']);
  assert.deepEqual([...DASHBOARD_BUCKETS.released].sort(), ['PARTIALLY_REFUNDED', 'RELEASED']);
});

test('the dashboard wire view matches the contract', () => {
  const view = toDashboardView(dashboardFor(releasedOrder('v')));

  assert.deepEqual(Object.keys(view).sort(), [
    'counts_by_state',
    'currency',
    'held_minor',
    'in_transit_minor',
    'released_minor',
    'updated_at',
  ]);
  assert.equal(view.released_minor, 7_680);
  assert.equal(view.updated_at, at(1_560).toISOString());
});
