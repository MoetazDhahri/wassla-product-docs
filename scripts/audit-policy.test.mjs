import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateAudit } from './lib/audit-policy.mjs';

const now = new Date('2026-12-06T00:00:00Z');
const report = {
  advisories: {
    1: { module_name: 'lodash', severity: 'high', github_advisory_id: 'GHSA-high' },
    2: { module_name: 'yaml', severity: 'moderate', github_advisory_id: 'GHSA-mod' },
  },
};

test('a high advisory without an exception blocks', () => {
  const result = evaluateAudit(report, [], now);
  assert.equal(result.blocking, true);
  assert.equal(result.failures[0].id, 'GHSA-high');
});

test('a high advisory with an active exception is accepted', () => {
  const result = evaluateAudit(
    report,
    [
      {
        id: 'GHSA-high',
        module: 'lodash',
        owner: 'P2',
        reason: 'dev-only',
        expires_at: '2027-01-01',
      },
    ],
    now,
  );
  assert.equal(result.blocking, false);
  assert.equal(result.accepted.length, 1);
});

test('an expired exception blocks even when the advisory is gone', () => {
  const result = evaluateAudit(
    { advisories: {} },
    [
      {
        id: 'GHSA-old',
        module: 'old',
        owner: 'P2',
        reason: 'dev-only',
        expires_at: '2026-01-01',
      },
    ],
    now,
  );
  assert.equal(result.blocking, true);
  assert.match(result.failures[0].reason, /expired/);
});

test('moderate advisories do not block', () => {
  const result = evaluateAudit({ advisories: { 2: report.advisories[2] } }, [], now);
  assert.equal(result.blocking, false);
});
