import { Money } from './money.js';
import { InvalidRateError } from './errors.js';

/**
 * Exchange rates are integers scaled by 1,000,000 (BR-FX-07).
 * The sandbox planning rate of 1 EUR = 3.4 TND is 3_400_000.
 */
export const RATE_SCALE = 1_000_000;
export const PLANNING_RATE_EUR_TND = 3_400_000;

export function assertRateMicro(rateMicro: number): void {
  if (!Number.isSafeInteger(rateMicro) || rateMicro <= 0) {
    throw new InvalidRateError(
      `rate must be a positive integer scaled by ${RATE_SCALE}`,
    );
  }
}

function divRoundHalfUp(numerator: number, denominator: number): number {
  const quotient = Math.floor(numerator / denominator);
  const remainder = numerator % denominator;
  return remainder * 2 >= denominator ? quotient + 1 : quotient;
}

/**
 * EUR cents -> TND millimes at a six-decimal rate.
 * 7,680 cents at 3.400 -> 261,120 millimes.
 */
export function eurToTnd(amount: Money, rateMicro: number): Money {
  if (amount.currency !== 'EUR') {
    throw new InvalidRateError('eurToTnd requires an EUR amount');
  }
  assertRateMicro(rateMicro);
  const millimes = divRoundHalfUp(amount.minor * rateMicro, 100_000);
  return Money.of(millimes, 'TND');
}

/**
 * TND millimes -> EUR cents at a six-decimal rate.
 * 261,120 millimes at 3.400 -> 7,680 cents.
 */
export function tndToEur(amount: Money, rateMicro: number): Money {
  if (amount.currency !== 'TND') {
    throw new InvalidRateError('tndToEur requires a TND amount');
  }
  assertRateMicro(rateMicro);
  const cents = divRoundHalfUp(amount.minor * 100_000, rateMicro);
  return Money.of(cents, 'EUR');
}

export function convert(
  amount: Money,
  target: 'EUR' | 'TND',
  rateMicro: number,
): Money {
  if (amount.currency === target) return amount;
  return target === 'TND'
    ? eurToTnd(amount, rateMicro)
    : tndToEur(amount, rateMicro);
}

/** 3_400_000 -> "3.400" (three decimals, as displayed). */
export function formatRate(rateMicro: number): string {
  assertRateMicro(rateMicro);
  return (rateMicro / RATE_SCALE).toFixed(3);
}
