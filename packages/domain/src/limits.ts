import { PLANNING_RATE_EUR_TND } from './money-fx.ts';

export const LIMIT_LEVELS = ['L0', 'L1', 'L2', 'L3'] as const;
export type LimitLevel = (typeof LIMIT_LEVELS)[number];

export const LIMIT_CURRENCIES = ['EUR', 'TND'] as const;
export type LimitCurrency = (typeof LIMIT_CURRENCIES)[number];

export const LIMIT_REASON_CODES = [
  'kyc_level_too_low',
  'amount_not_positive',
  'unsupported_currency',
  'per_order_limit_exceeded',
  'monthly_limit_exceeded',
] as const;
export type LimitReasonCode = (typeof LIMIT_REASON_CODES)[number];

/**
 * `checkLimits` input. Amounts are integer minor units in `currency`; the
 * catalog limits are EUR amounts, so TND is compared at the planning rate
 * (`BR-FX-06`) until the partner rate is available.
 */
export interface CheckLimitsInput {
  readonly level: LimitLevel;
  readonly amountMinor: number;
  readonly usedThisMonthMinor: number;
  readonly currency: LimitCurrency;
}

export interface LimitCheckResult {
  readonly allowed: boolean;
  readonly reasonCode: LimitReasonCode | null;
  readonly level: LimitLevel;
  readonly currency: LimitCurrency;
  readonly amountMinor: number;
  readonly perOrderLimitMinor: number;
  readonly monthlyLimitMinor: number;
  readonly usedThisMonthMinor: number;
  readonly remainingPerOrderMinor: number;
  readonly remainingThisMonthMinor: number;
}

const SCALE = 100_000;

/** EUR cents -> TND millimes at the shared planning rate. */
export function toEurMinor(amountMinor: number, currency: LimitCurrency): number {
  if (currency === 'EUR') return amountMinor;
  return Math.round((amountMinor * SCALE) / PLANNING_RATE_EUR_TND);
}

/** EUR cents -> the seller's currency minor units. */
export function fromEurMinor(amountEurMinor: number, currency: LimitCurrency): number {
  if (currency === 'EUR') return amountEurMinor;
  return Math.round((amountEurMinor * PLANNING_RATE_EUR_TND) / SCALE);
}
