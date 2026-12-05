import { Money } from './money-value.ts';
import { InvalidRateError } from './errors.ts';
import { PLANNING_RATE_MICRO, RATE_SCALE, eurCentsToMillimes, millimesToEurCents } from './fx.ts';

/**
 * Money-object FX adapter over the P4 bigint conversion functions.
 *
 * All rates are integers with six decimals; no conversion here uses floating
 * point.
 */
export const PLANNING_RATE_EUR_TND = PLANNING_RATE_MICRO;

export function eurToTnd(amount: Money, rateMicro: number): Money {
  if (amount.currency !== 'EUR') {
    throw new InvalidRateError('eurToTnd requires an EUR amount');
  }
  return Money.of(eurCentsToMillimes(amount.minor, rateMicro), 'TND');
}

export function tndToEur(amount: Money, rateMicro: number): Money {
  if (amount.currency !== 'TND') {
    throw new InvalidRateError('tndToEur requires a TND amount');
  }
  return Money.of(millimesToEurCents(amount.minor, rateMicro), 'EUR');
}

export function convertMoney(amount: Money, target: 'EUR' | 'TND', rateMicro: number): Money {
  if (amount.currency === target) return amount;
  return target === 'TND' ? eurToTnd(amount, rateMicro) : tndToEur(amount, rateMicro);
}

/** 3_400_000 -> "3.400" (three decimals, as displayed). */
export function formatRate(rateMicro: number): string {
  if (!Number.isSafeInteger(rateMicro) || rateMicro <= 0) {
    throw new InvalidRateError(`rate must be a positive integer scaled by ${RATE_SCALE}`);
  }
  const scale = BigInt(RATE_SCALE);
  const value = BigInt(rateMicro);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(6, '0').slice(0, 3);
  return `${whole}.${fraction}`;
}
