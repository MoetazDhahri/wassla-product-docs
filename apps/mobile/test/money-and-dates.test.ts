import { describe, expect, it } from 'vitest';
import { isRealDate, validateDateRange } from '../src/features/transactions/date-range';
import { formatDate, formatMoney } from '../src/lib/money-input';

describe('formatMoney', () => {
  it('shows EUR with two decimals and TND with three, from integer minor units', () => {
    expect(formatMoney(7680, 'EUR', 'en')).toBe('€76.80');
    const tnd = formatMoney(26112, 'TND', 'en');
    expect(tnd).toContain('26.112');
    expect(tnd).toContain('TND');
  });

  it('never uses Arabic-Indic digits, even in Arabic', () => {
    expect(formatMoney(7680, 'EUR', 'ar-TN')).toMatch(/76[.,]80/);
    expect(formatMoney(7680, 'EUR', 'ar-TN')).not.toMatch(/[٠-٩]/);
    expect(formatMoney(26112, 'TND', 'ar-TN')).not.toMatch(/[٠-٩]/);
  });
});

describe('formatDate', () => {
  it('uses Tunisia time, so a date near midnight does not shift', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Tunisia (UTC+1).
    expect(formatDate('2026-12-31T23:30:00Z', 'en')).toBe('1 Jan 2027');
    expect(formatDate('2027-01-01T00:00:00+01:00', 'en')).toBe('1 Jan 2027');
  });

  it('returns nothing for a value that is not a date', () => {
    expect(formatDate('not a date', 'en')).toBe('');
  });
});

describe('validateDateRange', () => {
  it('accepts empty, one-sided and full ranges', () => {
    expect(validateDateRange('', '')).toEqual({ ok: true });
    expect(validateDateRange('2026-12-01', '')).toEqual({ ok: true, from: '2026-12-01' });
    expect(validateDateRange(' 2026-12-01 ', '2026-12-31')).toEqual({
      ok: true,
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('rejects a date that is not YYYY-MM-DD or not on the calendar', () => {
    expect(validateDateRange('01/12/2026', '')).toEqual({
      ok: false,
      field: 'from',
      error: 'format',
    });
    expect(validateDateRange('', '2026-02-30')).toEqual({
      ok: false,
      field: 'to',
      error: 'format',
    });
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2027-02-29')).toBe(false);
  });

  it('rejects a start date after the end date', () => {
    expect(validateDateRange('2026-12-31', '2026-12-01')).toEqual({
      ok: false,
      field: 'to',
      error: 'order',
    });
  });
});
