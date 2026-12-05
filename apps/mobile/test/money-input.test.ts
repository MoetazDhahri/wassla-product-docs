import { describe, expect, it } from 'vitest';
import { formatEuro, parseMoneyInput, parseWholeNumber } from '../src/lib/money-input';

describe('parseMoneyInput', () => {
  it.each([
    ['70', 7000],
    ['70.5', 7050],
    ['70,50', 7050],
    ['0.05', 5],
    ['.5', 50],
    ['  12.34 ', 1234],
    ['0', 0],
  ])('parses %j as %i cents', (text, minor) => {
    expect(parseMoneyInput(text)).toEqual({ ok: true, minor });
  });

  it.each(['70.555', '-5', '1e3', 'abc', '7 0', '1.2.3', '.', ',', '1234567890'])(
    'rejects %j',
    (text) => {
      expect(parseMoneyInput(text)).toEqual({ ok: false, reason: 'format' });
    },
  );

  it('reports empty input separately', () => {
    expect(parseMoneyInput('   ')).toEqual({ ok: false, reason: 'empty' });
  });

  it('never goes through floating point for amounts such as 0.29', () => {
    expect(parseMoneyInput('0.29')).toEqual({ ok: true, minor: 29 });
    expect(parseMoneyInput('1.15')).toEqual({ ok: true, minor: 115 });
  });
});

describe('parseWholeNumber', () => {
  it('accepts up to three digits and rejects the rest', () => {
    expect(parseWholeNumber('12')).toBe(12);
    expect(parseWholeNumber(' 7 ')).toBe(7);
    expect(parseWholeNumber('1.5')).toBeNull();
    expect(parseWholeNumber('')).toBeNull();
    expect(parseWholeNumber('1000')).toBeNull();
  });
});

describe('formatEuro', () => {
  it('shows Western digits in every language, including Arabic', () => {
    for (const lang of ['en', 'fr', 'ar-TN'] as const) {
      expect(formatEuro(8000, lang)).toMatch(/80[.,]00/);
      expect(formatEuro(8000, lang)).not.toMatch(/[٠-٩]/);
    }
  });
});
