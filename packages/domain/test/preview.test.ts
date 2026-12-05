import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MoneyError,
  PLANNING_RATE_MICRO,
  QUOTE_TTL_MS,
  buyerTotal,
  buyerTotalMinor,
  computeFeeBreakdown,
  previewReleaseAmounts,
  previewSellerAmounts,
} from '../src/index.ts';
import { orderTotalMinor } from '../../links/src/index.ts';

const issuedAt = new Date('2026-01-10T09:00:00Z');

test('price €70 plus shipping €10 previews total €80, fee €3.20, net €76.80 (P4-020)', () => {
  const preview = previewSellerAmounts({ unitPriceMinor: 7_000, shippingMinor: 1_000 });

  assert.equal(preview.totalMinor, 8_000);
  assert.equal(preview.feeMinor, 320);
  assert.equal(preview.netMinor, 7_680);
  assert.deepEqual(preview.settlement, { currency: 'EUR', amountMinor: 7_680 });
});

test('the buyer sees the total and never a fee (BR-FEE-02)', () => {
  const view = buyerTotal({ unitPriceMinor: 7_000, shippingMinor: 1_000 });

  assert.deepEqual(view, { totalMinor: 8_000, currency: 'EUR' });
  assert.deepEqual(Object.keys(view).sort(), ['currency', 'totalMinor']);
  assert.equal('feeMinor' in view, false);
  assert.equal('netMinor' in view, false);
});

test('a TND seller sees the net converted with the planning rate marked as an estimate', () => {
  const preview = previewSellerAmounts({
    unitPriceMinor: 7_000,
    shippingMinor: 1_000,
    receiveCurrency: 'TND',
    issuedAt,
  });

  assert.equal(preview.feeMinor, 320, 'the fee stays in EUR (BL03 §1.5)');
  assert.equal(preview.settlement.currency, 'TND');
  assert.equal(preview.settlement.amountMinor, 261_120);
  assert.equal(preview.settlement.isEstimate, true);
  assert.equal(preview.settlement.rateSource, 'planning');
  assert.equal(preview.settlement.rateMicro, PLANNING_RATE_MICRO);
  assert.equal(preview.settlement.expiresAt.getTime() - issuedAt.getTime(), QUOTE_TTL_MS);
});

test('a partner rate is used when one is supplied', () => {
  const preview = previewSellerAmounts({
    unitPriceMinor: 7_000,
    shippingMinor: 1_000,
    receiveCurrency: 'TND',
    rateMicro: 3_412_000,
    issuedAt,
  });

  assert.equal(preview.settlement.currency, 'TND');
  assert.equal(preview.settlement.amountMinor, 262_042);
  assert.equal(preview.settlement.isEstimate, false);
  assert.equal(preview.settlement.rateSource, 'partner');
});

test('the preview uses the same functions as the release, so the numbers agree', () => {
  const preview = previewSellerAmounts({ unitPriceMinor: 7_000, shippingMinor: 1_000 });

  // The release posting computes the fee on the same total.
  const release = computeFeeBreakdown(preview.totalMinor);

  assert.equal(preview.feeMinor, release.feeMinor);
  assert.equal(preview.netMinor, release.netMinor);
});

test('quantity is part of the total, and rounding happens once on the total', () => {
  const preview = previewSellerAmounts({
    unitPriceMinor: 2_333,
    quantity: 3,
    shippingMinor: 850,
  });

  assert.equal(preview.totalMinor, 7_849);
  assert.equal(preview.feeMinor, 314);
  assert.equal(preview.netMinor, 7_535);
});

test('the preview and the link domain compute the same order total (BR-ORD-10)', () => {
  const inputs = [
    { unitPriceMinor: 7_000, quantity: 1, shippingMinor: 1_000 },
    { unitPriceMinor: 2_333, quantity: 3, shippingMinor: 850 },
    { unitPriceMinor: 100, quantity: 999, shippingMinor: 0 },
  ];

  const link = {
    unitPriceMinor: 0,
    shippingMinor: 0,
    quantityTotal: 1,
  } as unknown as Parameters<typeof orderTotalMinor>[0];

  for (const input of inputs) {
    const withLink = orderTotalMinor(
      {
        ...link,
        unitPriceMinor: input.unitPriceMinor,
        shippingMinor: input.shippingMinor,
        quantityTotal: input.quantity,
      },
      input.quantity,
    );
    assert.equal(buyerTotalMinor(input), withLink, JSON.stringify(input));
  }
});

test('a zero-price order is allowed at the amount layer but yields the minimum fee', () => {
  const preview = previewSellerAmounts({ unitPriceMinor: 0, shippingMinor: 50 });
  assert.equal(preview.totalMinor, 50);
  assert.equal(preview.feeMinor, 50, 'the fee is capped at the total (BR-FEE-10)');
  assert.equal(preview.netMinor, 0);
});

test("a TND preview needs the caller's clock", () => {
  assert.throws(
    () => previewSellerAmounts({ unitPriceMinor: 7_000, receiveCurrency: 'TND' }),
    MoneyError,
  );
});

test('the preview refuses a non-integer quantity or a negative amount', () => {
  assert.throws(() => buyerTotalMinor({ unitPriceMinor: 100, quantity: 0 }), MoneyError);
  assert.throws(() => buyerTotalMinor({ unitPriceMinor: 100, quantity: 1.5 }), MoneyError);
  assert.throws(() => buyerTotalMinor({ unitPriceMinor: -1 }), MoneyError);
  assert.throws(() => buyerTotalMinor({ unitPriceMinor: 100, shippingMinor: -1 }), MoneyError);
});

// P4-015: the release screen preview.

test('the release preview of an €80 order matches the posting exactly (P4-015)', () => {
  const preview = previewReleaseAmounts({ totalMinor: 8_000 });

  assert.equal(preview.feeMinor, 320);
  assert.equal(preview.netMinor, 7_680);
  assert.deepEqual(preview.settlement, { currency: 'EUR', amountMinor: 7_680 });

  // The same function the release posting calls.
  const posting = computeFeeBreakdown(8_000);
  assert.equal(preview.feeMinor, posting.feeMinor);
  assert.equal(preview.netMinor, posting.netMinor);
});

test('a partially refunded order previews the fee on the retained total (BR-FEE-11)', () => {
  // €80 with €20 refunded: fee €2.40, net €57.60.
  const preview = previewReleaseAmounts({ totalMinor: 6_000 });

  assert.equal(preview.feeMinor, 240);
  assert.equal(preview.netMinor, 5_760);
});

test('a TND seller sees the rate labelled as an estimate', () => {
  const preview = previewReleaseAmounts({
    totalMinor: 8_000,
    receiveCurrency: 'TND',
    issuedAt,
  });

  const settlement = preview.settlement;
  if (settlement.currency !== 'TND') throw new Error('expected a TND settlement');
  assert.equal(settlement.amountMinor, 261_120);
  assert.equal(settlement.isEstimate, true);
});

test('a partner rate at release is not an estimate', () => {
  const preview = previewReleaseAmounts({
    totalMinor: 8_000,
    receiveCurrency: 'TND',
    rateMicro: 3_412_000,
    issuedAt,
  });

  const settlement = preview.settlement;
  if (settlement.currency !== 'TND') throw new Error('expected a TND settlement');
  assert.equal(settlement.amountMinor, 262_042);
  assert.equal(settlement.isEstimate, false);
});

test('the release preview needs a clock for TND and refuses a negative total', () => {
  assert.throws(
    () => previewReleaseAmounts({ totalMinor: 8_000, receiveCurrency: 'TND' }),
    MoneyError,
  );
  assert.throws(() => previewReleaseAmounts({ totalMinor: -1 }), MoneyError);
});
