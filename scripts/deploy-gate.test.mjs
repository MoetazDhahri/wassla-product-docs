import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deployDeadline,
  healthPayloadOk,
  shouldRollback,
  withinDeployWindow,
} from './lib/deploy-gate.mjs';

test('health requires ok and the simulation flag', () => {
  assert.equal(
    healthPayloadOk({ status: 'ok' }, { simulation: true, clock_mode: 'ACCELERATED' }),
    true,
  );
  assert.equal(healthPayloadOk({ status: 'ok' }, { simulation: false }), false);
  assert.equal(
    healthPayloadOk({ status: 'down' }, { simulation: true, clock_mode: 'REAL' }),
    false,
  );
});

test('rolls back only a deployed but unhealthy release', () => {
  assert.equal(shouldRollback({ deployed: true, healthOk: false }), true);
  assert.equal(shouldRollback({ deployed: false, healthOk: false }), false);
  assert.equal(shouldRollback({ deployed: true, healthOk: true }), false);
});

test('the deployment window is fifteen minutes', () => {
  const start = new Date('2026-12-06T10:00:00Z');
  assert.equal(deployDeadline(start).toISOString(), '2026-12-06T10:15:00.000Z');
  assert.equal(withinDeployWindow(start, new Date('2026-12-06T10:14:59Z')), true);
  assert.equal(withinDeployWindow(start, new Date('2026-12-06T10:15:01Z')), false);
});
