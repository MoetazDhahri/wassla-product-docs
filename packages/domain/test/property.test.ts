import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import {
  MAX_PROPERTY_CENTS,
  computeFee,
  computeFeeBreakdown,
  eurCentsToMillimes,
  millimesToEurCents,
} from '../src/index.ts';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

/**
 * A deterministic 32-bit LCG. Property tests must not use `Math.random`: a
 * failure has to be reproducible from the seed in the assertion message.
 */
function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function randomInt(random: () => number, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}

test('property: net plus fee equals the amount for every cent from 1 to 250,000', () => {
  for (let amount = 1; amount <= 250_000; amount += 1) {
    const { feeMinor, netMinor } = computeFeeBreakdown(amount);
    assert.equal(netMinor + feeMinor, amount, `amount ${amount} must balance`);
  }
});

test('property: net plus fee equals the amount on 5,000 random amounts', () => {
  const random = makeRandom(0x5eed_1234);
  for (let i = 0; i < 5_000; i += 1) {
    const amount = randomInt(random, 1, MAX_PROPERTY_CENTS);
    const { feeMinor, netMinor } = computeFeeBreakdown(amount);
    assert.equal(
      netMinor + feeMinor,
      amount,
      `seed 0x5eed1234, case ${i}, amount ${amount} must balance`,
    );
  }
});

test('property: the fee is never negative and never exceeds the amount', () => {
  const random = makeRandom(0xc0ff_ee01);
  for (let i = 0; i < 5_000; i += 1) {
    const amount = randomInt(random, 0, MAX_PROPERTY_CENTS);
    const fee = computeFee(amount);
    assert.equal(Number.isInteger(fee), true, `fee for ${amount} must be an integer`);
    assert.ok(fee >= 0, `fee for ${amount} must not be negative`);
    assert.ok(fee <= amount, `fee for ${amount} must not exceed the amount`);
  }
});

test('property: the fee never decreases as the amount grows', () => {
  let previous = 0;
  for (let amount = 0; amount <= 200_000; amount += 1) {
    const fee = computeFee(amount);
    assert.ok(fee >= previous, `fee must not drop at amount ${amount}`);
    previous = fee;
  }

  const random = makeRandom(0xbadc_0de1);
  for (let i = 0; i < 2_000; i += 1) {
    const amount = randomInt(random, 0, MAX_PROPERTY_CENTS - 1);
    assert.ok(
      computeFee(amount + 1) >= computeFee(amount),
      `fee must not drop between ${amount} and ${amount + 1}`,
    );
  }
});

test('property: at 4% a half-cent tie never occurs on whole cents', () => {
  // BL03 section 1.3: the fractional part is always a multiple of 0.04 of a
  // cent, so "half up" cannot change a result today.
  const check = (amount: number): void => {
    assert.notEqual((4 * amount) % 100, 50, `amount ${amount} produced an exact half-cent tie`);
  };

  for (let amount = 0; amount <= 100_000; amount += 1) check(amount);

  const random = makeRandom(0x1234_abcd);
  for (let i = 0; i < 2_000; i += 1) check(randomInt(random, 0, MAX_PROPERTY_CENTS));
});

test('property: converting EUR to TND and back never creates money (AT12)', () => {
  const random = makeRandom(0xfee1_dead);
  for (let i = 0; i < 2_000; i += 1) {
    const cents = randomInt(random, 0, 3_000_000);
    // Any rate between 2.5 and 4.5 TND per EUR, at six decimals.
    const rateMicro = randomInt(random, 2_500_000, 4_500_000);

    const millimes = eurCentsToMillimes(cents, rateMicro);
    const back = millimesToEurCents(millimes, rateMicro);

    assert.ok(
      back <= cents,
      `round trip of ${cents} at ${rateMicro} created ${back - cents} cents`,
    );
    assert.ok(
      cents - back <= 1,
      `round trip of ${cents} at ${rateMicro} lost ${cents - back} cents`,
    );
  }
});

test('property: the round trip is exact at any rate from 2.5 to 4.5', () => {
  // TND has one more decimal than EUR, so the millime step is ten times finer
  // than the cent and the second rounding always returns the starting cent.
  const random = makeRandom(0x0dd1_1234);
  for (let i = 0; i < 2_000; i += 1) {
    const cents = randomInt(random, 0, 3_000_000);
    const rateMicro = randomInt(random, 2_500_000, 4_500_000);
    assert.equal(
      millimesToEurCents(eurCentsToMillimes(cents, rateMicro), rateMicro),
      cents,
      `round trip of ${cents} at ${rateMicro} must be exact`,
    );
  }
});

test('static check: the money functions contain no floating-point arithmetic', () => {
  const stripComments = (source: string): string =>
    source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  const forbidden = [
    'parseFloat',
    'toFixed',
    'Math.round',
    'Math.ceil',
    'Math.floor',
    'Number.EPSILON',
  ];

  for (const file of ['money.ts', 'fee.ts', 'fx.ts']) {
    const code = stripComments(readFileSync(join(SRC, file), 'utf8'));

    for (const token of forbidden) {
      assert.equal(
        code.includes(token),
        false,
        `${file} must not contain "${token}": money stays on integers and bigint`,
      );
    }

    // No division of a number by a literal: every division goes through
    // roundHalfUpDiv on bigint.
    assert.equal(/[^/*]\/\s*\d/.test(code), false, `${file} must not divide a number by a literal`);
  }
});
