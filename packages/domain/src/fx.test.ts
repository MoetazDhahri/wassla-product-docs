import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  Money,
  PLANNING_RATE_EUR_TND,
  eurToTnd,
  formatRate,
  tndToEur,
} from './index.js';

test('planning rate converts the €76.80 net to 261.120 TND', () => {
  const net = Money.of(7680, 'EUR');
  const converted = eurToTnd(net, PLANNING_RATE_EUR_TND);
  assert.equal(converted.minor, 261120);
  assert.equal(converted.toDecimalString(), '261.120');
  assert.deepEqual(tndToEur(converted, PLANNING_RATE_EUR_TND).toJSON(), net.toJSON());
});

test('rate 3.412 rounds half up to the millime', () => {
  assert.equal(eurToTnd(Money.of(7680, 'EUR'), 3_412_000).minor, 262042);
});

test('wallet conversion of €50 at 3.400 is 170.000 TND', () => {
  assert.equal(eurToTnd(Money.of(5000, 'EUR'), PLANNING_RATE_EUR_TND).minor, 170000);
});

test('rate display uses three decimals', () => {
  assert.equal(formatRate(PLANNING_RATE_EUR_TND), '3.400');
});

test('property: round trip differs by at most one cent', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 1_000_000 }),
      fc.integer({ min: 2_500_000, max: 4_500_000 }),
      (cents, rateMicro) => {
        const start = Money.of(cents, 'EUR');
        const back = tndToEur(eurToTnd(start, rateMicro), rateMicro);
        assert.ok(Math.abs(back.minor - start.minor) <= 1);
      },
    ),
    { numRuns: 1_000 },
  );
});
