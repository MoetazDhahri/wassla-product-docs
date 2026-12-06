import { describe, expect, it } from 'vitest';
import type { CheckLimitsInput } from '@wassla/domain';
import { amountInEurMinor, checkLimits } from '../../src/limits.js';

type Case = CheckLimitsInput & {
  readonly allowed: boolean;
  readonly reason: string | null;
};

const cases: Case[] = [
  {
    level: 'L0',
    amountMinor: 100,
    usedThisMonthMinor: 0,
    currency: 'EUR',
    allowed: false,
    reason: 'kyc_level_too_low',
  },
  {
    level: 'L1',
    amountMinor: 30_000,
    usedThisMonthMinor: 0,
    currency: 'EUR',
    allowed: true,
    reason: null,
  },
  {
    level: 'L1',
    amountMinor: 30_001,
    usedThisMonthMinor: 0,
    currency: 'EUR',
    allowed: false,
    reason: 'per_order_limit_exceeded',
  },
  {
    level: 'L1',
    amountMinor: 30_000,
    usedThisMonthMinor: 70_000,
    currency: 'EUR',
    allowed: true,
    reason: null,
  },
  {
    level: 'L1',
    amountMinor: 30_000,
    usedThisMonthMinor: 70_001,
    currency: 'EUR',
    allowed: false,
    reason: 'monthly_limit_exceeded',
  },
  {
    level: 'L2',
    amountMinor: 100_000,
    usedThisMonthMinor: 0,
    currency: 'EUR',
    allowed: true,
    reason: null,
  },
  {
    level: 'L2',
    amountMinor: 100_000,
    usedThisMonthMinor: 400_001,
    currency: 'EUR',
    allowed: false,
    reason: 'monthly_limit_exceeded',
  },
  {
    level: 'L3',
    amountMinor: 300_000,
    usedThisMonthMinor: 2_200_000,
    currency: 'EUR',
    allowed: true,
    reason: null,
  },
  {
    level: 'L1',
    amountMinor: 0,
    usedThisMonthMinor: 0,
    currency: 'EUR',
    allowed: false,
    reason: 'amount_not_positive',
  },
  {
    level: 'L1',
    amountMinor: 1_020_000,
    usedThisMonthMinor: 0,
    currency: 'TND',
    allowed: true,
    reason: null,
  },
  {
    level: 'L1',
    amountMinor: 1_020_001,
    usedThisMonthMinor: 0,
    currency: 'TND',
    allowed: false,
    reason: 'per_order_limit_exceeded',
  },
];

describe('checkLimits', () => {
  it.each(cases)(
    '$level $currency amount $amountMinor used $usedThisMonthMinor -> $reason',
    (testCase) => {
      const result = checkLimits(testCase);

      expect(result.allowed).toBe(testCase.allowed);
      expect(result.reasonCode).toBe(testCase.reason);
      expect(result.level).toBe(testCase.level);
      expect(result.currency).toBe(testCase.currency);
    },
  );

  it('reports the remaining per-order and monthly amounts', () => {
    const result = checkLimits({
      level: 'L1',
      amountMinor: 29_000,
      usedThisMonthMinor: 50_000,
      currency: 'EUR',
    });

    expect(result.perOrderLimitMinor).toBe(30_000);
    expect(result.monthlyLimitMinor).toBe(100_000);
    expect(result.remainingPerOrderMinor).toBe(1_000);
    expect(result.remainingThisMonthMinor).toBe(21_000);
  });

  it('expresses the catalog limits in TND at the planning rate', () => {
    const result = checkLimits({
      level: 'L1',
      amountMinor: 1_000_000,
      usedThisMonthMinor: 0,
      currency: 'TND',
    });

    expect(result.perOrderLimitMinor).toBe(1_020_000);
    expect(result.monthlyLimitMinor).toBe(3_400_000);
    expect(result.remainingPerOrderMinor).toBe(20_000);
  });

  it('never returns a negative remaining amount', () => {
    const result = checkLimits({
      level: 'L1',
      amountMinor: 31_000,
      usedThisMonthMinor: 100_000,
      currency: 'EUR',
    });

    expect(result.remainingPerOrderMinor).toBe(0);
    expect(result.remainingThisMonthMinor).toBe(0);
  });

  it('converts TND to EUR minor units for reporting', () => {
    expect(amountInEurMinor(1_020_000, 'TND')).toBe(30_000);
    expect(amountInEurMinor(30_000, 'EUR')).toBe(30_000);
  });

  it('rejects invalid usage instead of guessing', () => {
    expect(() =>
      checkLimits({
        level: 'L1',
        amountMinor: 100,
        usedThisMonthMinor: -1,
        currency: 'EUR',
      }),
    ).toThrowError(RangeError);
  });
});
