import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDashboard, buildTransactions, foldOrderEvents } from '../src/index.ts';
import { at, created, releasedOrder, shuffle, snapshot, step } from './helpers.ts';
import type { OrderEventRecord } from '../src/index.ts';

function modelFrom(events: readonly OrderEventRecord[]) {
  const projections = foldOrderEvents(events);
  return {
    dashboard: buildDashboard(projections.values()),
    rows: buildTransactions(projections.values()),
  };
}

test('replaying the log into an empty model gives identical figures (P4-026)', () => {
  const events = [...releasedOrder('a'), ...releasedOrder('b')];

  const first = modelFrom(events);
  const replay = modelFrom(events);

  assert.deepEqual(replay.dashboard, first.dashboard);
  assert.deepEqual(replay.rows, first.rows);
});

test('an out-of-order log does not corrupt the totals (P4-026)', () => {
  const events = [...releasedOrder('a'), ...releasedOrder('b')];

  const ordered = modelFrom(events);
  const shuffled = modelFrom(shuffle(events, 7));

  assert.deepEqual(shuffled.dashboard, ordered.dashboard);
  assert.deepEqual(shuffled.rows, ordered.rows);
});

test('duplicate delivery of the same event changes nothing (P4-026)', () => {
  const events = releasedOrder('a');
  const duplicated = [...events, ...events, ...events];

  assert.deepEqual(modelFrom(duplicated), modelFrom(events));
});

test('10,000 orders build a dashboard within the performance budget (P4-026)', () => {
  const budgetMs = process.env.CI ? 1_500 : 500;
  const events: OrderEventRecord[] = [];
  for (let index = 0; index < 10_000; index += 1) {
    const orderId = `bulk-${index}`;
    const order = snapshot({ orderId, totalMinor: 4_000 + index });
    events.push(created(order));
    events.push(step(orderId, 2, 'order.paid', 'PAID_HELD', at(1)));
    events.push(
      step(orderId, 3, 'order.released', 'RELEASED', at(2), {
        feeMinor: 160,
        netMinor: 3_840 + index,
      }),
    );
  }

  const started = Date.now();
  const projections = foldOrderEvents(events);
  const dashboard = buildDashboard(projections.values());
  const elapsed = Date.now() - started;

  assert.equal(projections.size, 10_000);
  assert.equal(dashboard.countsByState.RELEASED, 10_000);
  assert.ok(elapsed < budgetMs, `dashboard took ${elapsed} ms, budget is ${budgetMs} ms`);
});
