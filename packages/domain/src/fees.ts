import { Money } from './money.js';
import { UnsupportedCurrencyError } from './errors.js';

/**
 * Wassla order fee (BR-FEE-01 to BR-FEE-04, BR-FEE-10).
 *
 * 4% of the amount, minimum €1.00, rounded half up once, capped at the amount.
 * The fee is charged to the seller in EUR. This is the pure function that
 * every preview, release posting and receipt must call.
 */
export const FEE_RATE_PERCENT = 4;
export const MIN_FEE_MINOR_EUR = 100;

export function computeFee(amount: Money): Money {
  if (amount.currency !== 'EUR') {
    throw new UnsupportedCurrencyError(
      `${amount.currency} (the order fee is defined in EUR only)`,
    );
  }
  if (amount.minor === 0) return Money.zero('EUR');

  const percentage = Math.floor((amount.minor * FEE_RATE_PERCENT + 50) / 100);
  const withMinimum = Math.max(percentage, MIN_FEE_MINOR_EUR);
  const capped = Math.min(withMinimum, amount.minor);
  return Money.of(capped, 'EUR');
}

export function computeNet(amount: Money): Money {
  return amount.subtract(computeFee(amount));
}

export interface FeeBreakdown {
  readonly gross: Money;
  readonly fee: Money;
  readonly net: Money;
}

export function computeFeeBreakdown(amount: Money): FeeBreakdown {
  return {
    gross: amount,
    fee: computeFee(amount),
    net: computeNet(amount),
  };
}
