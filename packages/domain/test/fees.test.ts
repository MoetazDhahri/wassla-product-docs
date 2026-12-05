import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  Money,
  UnsupportedCurrencyError,
  computeMoneyFee,
  computeMoneyFeeBreakdown,
  computeMoneyNet,
} from '../src/index.ts';

/** Fixtures from 01-business-logic/03-fees-fx-and-limits.md section 1.4. */
const FEE_FIXTURES: ReadonlyArray<readonly [number, number, number]> = [
  // amount in cents, fee in cents, net in cents
  [8000, 320, 7680],
  [1250, 100, 1150],
  [2500, 100, 2400],
  [2499, 100, 2399],
  [4637, 185, 4452],
  [4638, 186, 4452],
  [7849, 314, 7535],
  [6000, 240, 5760],
  [1000, 100, 900],
  [50, 50, 0],
  [0, 0, 0],
  [300000, 12000, 288000],
  [9999, 400, 9599],
  [10001, 400, 9601],
];

test('fee fixtures match the rules catalog exactly', () => {
  for (const [amountMinor, feeMinor, netMinor] of FEE_FIXTURES) {
    const amount = Money.of(amountMinor, 'EUR');
    assert.equal(computeMoneyFee(amount).minor, feeMinor, `fee for ${amountMinor}`);
    assert.equal(computeMoneyNet(amount).minor, netMinor, `net for ${amountMinor}`);
  }
});

test('the €80 order pays €3.20 and nets €76.80', () => {
  const breakdown = computeMoneyFeeBreakdown(Money.of(8000, 'EUR'));
  assert.equal(breakdown.fee.minor, 320);
  assert.equal(breakdown.net.minor, 7680);
  assert.equal(breakdown.fee.add(breakdown.net).minor, breakdown.gross.minor);
});

test('fee is defined in EUR only', () => {
  assert.throws(() => computeMoneyFee(Money.of(1000, 'TND')), UnsupportedCurrencyError);
});

test('property: net plus fee always equals the amount', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 3_000_000 }), (amountMinor) => {
      const amount = Money.of(amountMinor, 'EUR');
      assert.equal(computeMoneyFee(amount).add(computeMoneyNet(amount)).minor, amountMinor);
    }),
    { numRuns: 1_000 },
  );
});

test('property: fee never decreases as the amount grows', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 3_000_000 }),
      fc.integer({ min: 0, max: 3_000_000 }),
      (a, b) => {
        const low = Math.min(a, b);
        const high = Math.max(a, b);
        assert.ok(
          computeMoneyFee(Money.of(low, 'EUR')).minor <=
            computeMoneyFee(Money.of(high, 'EUR')).minor,
        );
      },
    ),
    { numRuns: 500 },
  );
});

test('property: fee never exceeds the amount', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 3_000_000 }), (amountMinor) => {
      assert.ok(computeMoneyFee(Money.of(amountMinor, 'EUR')).minor <= amountMinor);
    }),
    { numRuns: 500 },
  );
});

test('property: no exact half-cent tie exists at 4%', () => {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 3_000_000 }), (amountMinor) => {
      assert.notEqual((amountMinor * 4) % 100, 50);
    }),
    { numRuns: 500 },
  );
});
