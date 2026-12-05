import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FEE_RATE_PERCENT,
  MIN_FEE_MINOR,
  MoneyError,
  computeFee,
  computeFeeAfterRefund,
  computeFeeBreakdown,
} from '../src/index.ts';

/**
 * The 16 worked examples of `BL03` §1.4. They are the fixture table the
 * business-logic document calls "test cases", so they are asserted verbatim.
 */
const fixtures = [
  { id: 1, label: 'standard €80.00 order', amountMinor: 8_000, feeMinor: 320, netMinor: 7_680 },
  { id: 2, label: 'minimum fee on €12.50', amountMinor: 1_250, feeMinor: 100, netMinor: 1_150 },
  {
    id: 3,
    label: 'exactly at the break point €25.00',
    amountMinor: 2_500,
    feeMinor: 100,
    netMinor: 2_400,
  },
  {
    id: 4,
    label: 'just below the break point €24.99',
    amountMinor: 2_499,
    feeMinor: 100,
    netMinor: 2_399,
  },
  { id: 5, label: 'rounds down €46.37', amountMinor: 4_637, feeMinor: 185, netMinor: 4_452 },
  { id: 6, label: 'rounds up €46.38', amountMinor: 4_638, feeMinor: 186, netMinor: 4_452 },
  {
    id: 7,
    label: 'quantity 3 × €23.33 plus €8.50 shipping',
    amountMinor: 7_849,
    feeMinor: 314,
    netMinor: 7_535,
  },
  {
    id: 8,
    label: '€20 of an €80 order refunded before release',
    amountMinor: 6_000,
    feeMinor: 240,
    netMinor: 5_760,
  },
  {
    id: 9,
    label: '€70 of an €80 order refunded, minimum applies',
    amountMinor: 1_000,
    feeMinor: 100,
    netMinor: 900,
  },
  {
    id: 10,
    label: 'remainder smaller than the minimum, fee capped',
    amountMinor: 50,
    feeMinor: 50,
    netMinor: 0,
  },
  { id: 11, label: 'fully refunded order', amountMinor: 0, feeMinor: 0, netMinor: 0 },
  {
    id: 13,
    label: 'highest order at L3, €3,000.00',
    amountMinor: 300_000,
    feeMinor: 12_000,
    netMinor: 288_000,
  },
  {
    id: 14,
    label: 'smallest allowed order, €10.00',
    amountMinor: 1_000,
    feeMinor: 100,
    netMinor: 900,
  },
  {
    id: 15,
    label: 'rounds up near €100, €99.99',
    amountMinor: 9_999,
    feeMinor: 400,
    netMinor: 9_599,
  },
  {
    id: 16,
    label: 'rounds down near €100, €100.01',
    amountMinor: 10_001,
    feeMinor: 400,
    netMinor: 9_601,
  },
] as const;

test('the fee table of BL03 §1.4 is reproduced to the cent', () => {
  for (const fixture of fixtures) {
    const breakdown = computeFeeBreakdown(fixture.amountMinor);
    assert.deepEqual(
      breakdown,
      {
        amountMinor: fixture.amountMinor,
        feeMinor: fixture.feeMinor,
        netMinor: fixture.netMinor,
      },
      `example ${fixture.id}: ${fixture.label}`,
    );
  }
});

test('an €80.00 order pays €3.20 and leaves €76.80 (BR-FEE-08, AT4)', () => {
  assert.equal(computeFee(8_000), 320);
  assert.equal(computeFeeBreakdown(8_000).netMinor, 7_680);
});

test('the fee is never below the €1.00 minimum below €25.00 (BR-FEE-03)', () => {
  for (let total = 1; total < 2_500; total += 1) {
    assert.equal(
      computeFee(total),
      total < MIN_FEE_MINOR ? total : MIN_FEE_MINOR,
      `total ${total} should pay the minimum or be capped at the total`,
    );
  }
});

test('at exactly €25.00 the percentage fee equals the minimum', () => {
  assert.equal((2_500 * FEE_RATE_PERCENT) / 100, MIN_FEE_MINOR);
  assert.equal(computeFee(2_500), MIN_FEE_MINOR);
});

test('the fee is capped at the amount it applies to (BR-FEE-10)', () => {
  const breakdown = computeFeeBreakdown(50);
  assert.equal(breakdown.feeMinor, 50);
  assert.equal(breakdown.netMinor, 0);
});

test('net plus fee equals the amount for the fixture table', () => {
  for (const fixture of fixtures) {
    const { feeMinor, netMinor } = computeFeeBreakdown(fixture.amountMinor);
    assert.equal(netMinor + feeMinor, fixture.amountMinor, `example ${fixture.id} must balance`);
  }
});

test('a post-release refund recomputes the fee on the retained amount (BR-FEE-11)', () => {
  // €80 released with a €3.20 fee, then €20 refunded: the fee becomes €2.40.
  assert.deepEqual(computeFeeAfterRefund(8_000, 2_000), {
    amountMinor: 6_000,
    feeMinor: 240,
    netMinor: 5_760,
  });
  // A full refund returns the whole fee (BR-FEE-06).
  assert.deepEqual(computeFeeAfterRefund(8_000, 8_000), {
    amountMinor: 0,
    feeMinor: 0,
    netMinor: 0,
  });
});

test('the engine refuses fractions, negatives and over-refunds', () => {
  assert.throws(() => computeFee(80.5), MoneyError);
  assert.throws(() => computeFee(-1), MoneyError);
  assert.throws(() => computeFee(Number.NaN), MoneyError);
  assert.throws(() => computeFee(Number.POSITIVE_INFINITY), MoneyError);
  assert.throws(() => computeFee(2 ** 53), MoneyError);
  assert.throws(() => computeFeeAfterRefund(1_000, 1_001), MoneyError);
});
