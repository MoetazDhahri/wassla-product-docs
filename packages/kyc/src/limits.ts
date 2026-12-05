import {
  fromEurMinor,
  toEurMinor,
  type CheckLimitsInput,
  type LimitCheckResult,
} from '@wassla/domain';
import { KYC_LEVEL_CONFIG } from './kyc.js';

/**
 * P2-015 v0. Enforces the catalog table for L0 and L1 (L2/L3 use the same
 * shape). The catalog owns the EUR amounts; a TND order is compared at the
 * planning rate until the partner rate is wired.
 */
export function checkLimits(input: CheckLimitsInput): LimitCheckResult {
  if (!Number.isSafeInteger(input.usedThisMonthMinor) || input.usedThisMonthMinor < 0) {
    throw new RangeError('usedThisMonthMinor must be a non-negative safe integer');
  }

  const level = input.level;
  const config = KYC_LEVEL_CONFIG[level];
  const currency = input.currency;
  const amountMinor = input.amountMinor;
  const usedThisMonthMinor = input.usedThisMonthMinor;

  const perOrderLimitMinor = fromEurMinor(config.perOrderMinor, currency);
  const monthlyLimitMinor = fromEurMinor(config.monthlyMinor, currency);
  const remainingPerOrderMinor = Math.max(0, perOrderLimitMinor - amountMinor);
  const remainingThisMonthMinor = Math.max(0, monthlyLimitMinor - usedThisMonthMinor - amountMinor);

  const result = (
    allowed: boolean,
    reasonCode: LimitCheckResult['reasonCode'],
  ): LimitCheckResult => ({
    allowed,
    reasonCode,
    level,
    currency,
    amountMinor,
    perOrderLimitMinor,
    monthlyLimitMinor,
    usedThisMonthMinor,
    remainingPerOrderMinor,
    remainingThisMonthMinor,
  });

  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return result(false, 'amount_not_positive');
  }
  if (level === 'L0') {
    return result(false, 'kyc_level_too_low');
  }
  if (amountMinor > perOrderLimitMinor) {
    return result(false, 'per_order_limit_exceeded');
  }
  if (usedThisMonthMinor + amountMinor > monthlyLimitMinor) {
    return result(false, 'monthly_limit_exceeded');
  }
  return result(true, null);
}

/**
 * Converts an amount to EUR cents for reporting or comparisons. Re-exported so
 * callers do not need to know the planning rate when reading a verdict.
 */
export function amountInEurMinor(
  amountMinor: number,
  currency: CheckLimitsInput['currency'],
): number {
  return toEurMinor(amountMinor, currency);
}
