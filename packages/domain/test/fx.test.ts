import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MoneyError,
  PLANNING_RATE_MICRO,
  QUOTE_TTL_MS,
  RATE_SCALE,
  convert,
  eurCentsToMillimes,
  isExpired,
  isUsable,
  millimesToEurCents,
  quoteFx,
} from '../src/index.ts';

const issuedAt = new Date('2026-01-10T09:00:00Z');

/** FX worked examples F1–F6 of `BL03` §2.7. */
test('F2: €76.80 at the 3.400 planning rate is 261.120 TND (BR-FX-06)', () => {
  assert.equal(eurCentsToMillimes(7_680, PLANNING_RATE_MICRO), 261_120);
});

test('F3: €76.80 at 3.412 rounds half up to 262.042 TND', () => {
  // 7,680 × 3.412 = 26,204.16 TND = 262,041.6 millimes -> 262,042
  assert.equal(eurCentsToMillimes(7_680, 3_412_000), 262_042);
});

test('F4: €50.00 at 3.400 is 170.000 TND', () => {
  assert.equal(eurCentsToMillimes(5_000, PLANNING_RATE_MICRO), 170_000);
});

test('F6: €20.00 needs 68.000 TND at the planning rate', () => {
  assert.equal(millimesToEurCents(68_000, PLANNING_RATE_MICRO), 2_000);
});

test('the planning rate is stored as an integer with six decimals (BR-FX-07)', () => {
  assert.equal(PLANNING_RATE_MICRO, 3.4 * RATE_SCALE);
  assert.equal(Number.isInteger(PLANNING_RATE_MICRO), true);
});

test('EUR to TND rounds half up on the millime', () => {
  // 1 cent × 2.55 = 25.5 millimes -> 26, not 25
  assert.equal(eurCentsToMillimes(1, 2_550_000), 26);
});

test('TND to EUR rounds half up on the cent', () => {
  // 17 millimes ÷ 3.4 = 0.5 cents -> 1, not 0
  assert.equal(millimesToEurCents(17, PLANNING_RATE_MICRO), 1);
});

test('a quote expires 30 seconds after the server issue time (BR-FX-04)', () => {
  const quote = quoteFx({ direction: 'EUR_TO_TND', amountMinor: 7_680, issuedAt });

  assert.equal(quote.expiresAt.getTime() - quote.issuedAt.getTime(), QUOTE_TTL_MS);
  assert.equal(QUOTE_TTL_MS, 30_000);
  assert.equal(isExpired(quote, new Date(issuedAt.getTime() + 29_000)), false);
  assert.equal(isUsable(quote, new Date(issuedAt.getTime() + 29_999)), true);
  // F5: the confirm arrives after 31 seconds.
  assert.equal(isExpired(quote, new Date(issuedAt.getTime() + 31_000)), true);
  // The boundary itself is already expired: the quote is usable strictly before it.
  assert.equal(isExpired(quote, quote.expiresAt), true);
});

test('a quote without an explicit rate is an estimate at the planning rate (BR-FX-03, BR-FX-06)', () => {
  const quote = quoteFx({ direction: 'EUR_TO_TND', amountMinor: 7_680, issuedAt });

  assert.equal(quote.rateSource, 'planning');
  assert.equal(quote.isEstimate, true);
  assert.equal(quote.rateMicro, PLANNING_RATE_MICRO);
  assert.equal(quote.targetMinor, 261_120);
});

test('a quote with a partner rate is not labelled an estimate', () => {
  const quote = quoteFx({
    direction: 'EUR_TO_TND',
    amountMinor: 7_680,
    rateMicro: 3_412_000,
    issuedAt,
    quoteId: 'q-1',
  });

  assert.equal(quote.rateSource, 'partner');
  assert.equal(quote.isEstimate, false);
  assert.equal(quote.quoteId, 'q-1');
  assert.equal(quote.targetMinor, 262_042);
});

test('every quote states its direction', () => {
  const toTnd = quoteFx({ direction: 'EUR_TO_TND', amountMinor: 5_000, issuedAt });
  const toEur = quoteFx({ direction: 'TND_TO_EUR', amountMinor: 170_000, issuedAt });

  assert.equal(toTnd.direction, 'EUR_TO_TND');
  assert.equal(toTnd.targetMinor, 170_000);
  assert.equal(toEur.direction, 'TND_TO_EUR');
  assert.equal(toEur.targetMinor, 5_000);
});

test('convert follows the direction it is given', () => {
  assert.equal(convert('EUR_TO_TND', 5_000, PLANNING_RATE_MICRO), 170_000);
  assert.equal(convert('TND_TO_EUR', 170_000, PLANNING_RATE_MICRO), 5_000);
});

test('the quote does not read the system clock', () => {
  const quote = quoteFx({ direction: 'EUR_TO_TND', amountMinor: 100, issuedAt });
  assert.equal(quote.issuedAt.toISOString(), issuedAt.toISOString());
  assert.equal(quote.expiresAt.toISOString(), '2026-01-10T09:00:30.000Z');
});

test('FX rejects bad rates and bad amounts', () => {
  assert.throws(() => eurCentsToMillimes(100, 0), MoneyError);
  assert.throws(() => eurCentsToMillimes(100, -1), MoneyError);
  assert.throws(() => eurCentsToMillimes(100, 3.4), MoneyError);
  assert.throws(() => eurCentsToMillimes(-100, PLANNING_RATE_MICRO), MoneyError);
  assert.throws(() => millimesToEurCents(10.5, PLANNING_RATE_MICRO), MoneyError);
  assert.throws(
    () => quoteFx({ direction: 'EUR_TO_TND', amountMinor: 100, issuedAt: new Date('nope') }),
    MoneyError,
  );
});
