import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  CurrencyMismatchError,
  InvalidAmountError,
  Money,
  NegativeAmountError,
  sumMoney,
} from './index.js';

test('Money stores integer minor units only', () => {
  const amount = Money.of(8000, 'EUR');
  assert.equal(amount.minor, 8000);
  assert.equal(amount.currency, 'EUR');
  assert.equal(amount.toDecimalString(), '80.00');
  assert.equal(amount.format(), '€80.00');
});

test('mixed currencies are rejected with a typed error', () => {
  const eur = Money.of(100, 'EUR');
  const tnd = Money.of(1000, 'TND');
  assert.throws(() => eur.add(tnd), CurrencyMismatchError);
  assert.throws(() => eur.subtract(tnd), CurrencyMismatchError);
  assert.throws(() => eur.compare(tnd), CurrencyMismatchError);
});

test('negative, fractional and unsafe amounts are rejected', () => {
  assert.throws(() => Money.of(-1, 'EUR'), NegativeAmountError);
  assert.throws(() => Money.of(10.5, 'EUR'), InvalidAmountError);
  assert.throws(() => Money.of(Number.MAX_SAFE_INTEGER + 1, 'EUR'), InvalidAmountError);
});

test('parse is exact and never uses floating point', () => {
  assert.equal(Money.parse('80', 'EUR').minor, 8000);
  assert.equal(Money.parse('80.5', 'EUR').minor, 8050);
  assert.equal(Money.parse('261.120', 'TND').minor, 261120);
  assert.throws(() => Money.parse('80.001', 'EUR'), InvalidAmountError);
  assert.throws(() => Money.parse('8e3', 'EUR'), InvalidAmountError);
});

test('property: add then subtract returns the original amount', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 10_000_000 }),
      fc.integer({ min: 0, max: 10_000_000 }),
      (a, b) => {
        const left = Money.of(a, 'EUR');
        const right = Money.of(b, 'EUR');
        assert.equal(left.add(right).subtract(right).minor, left.minor);
      },
    ),
    { numRuns: 500 },
  );
});

test('subtract cannot create a negative amount', () => {
  assert.throws(() => Money.of(10, 'EUR').subtract(Money.of(11, 'EUR')), NegativeAmountError);
  assert.equal(Money.of(10, 'EUR').subtract(Money.of(10, 'EUR')).minor, 0);
});

test('multiply by quantity stays exact', () => {
  assert.equal(Money.of(2333, 'EUR').times(3).minor, 6999);
});

test('sumMoney totals a list in one currency', () => {
  const total = sumMoney([
    Money.of(7000, 'EUR'),
    Money.of(1000, 'EUR'),
  ]);
  assert.equal(total.minor, 8000);
  assert.throws(() => sumMoney([Money.of(1, 'EUR'), Money.of(1, 'TND')]));
});
