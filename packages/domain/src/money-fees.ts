import { Money } from './money-value.ts';
import { computeFee } from './fee.ts';
import { UnsupportedCurrencyError } from './errors.ts';

/**
 * Money-object wrapper around the P4 bigint fee engine.
 *
 * The P1 services and ledger work with `Money` values, while P4 owns the one
 * integer fee calculation. This adapter adds no arithmetic of its own.
 */
export function computeMoneyFee(amount: Money): Money {
  if (amount.currency !== 'EUR') {
    throw new UnsupportedCurrencyError(`${amount.currency} (the order fee is defined in EUR only)`);
  }
  return Money.of(computeFee(amount.minor), 'EUR');
}

export function computeMoneyNet(amount: Money): Money {
  return amount.subtract(computeMoneyFee(amount));
}

export interface MoneyFeeBreakdown {
  readonly gross: Money;
  readonly fee: Money;
  readonly net: Money;
}

export function computeMoneyFeeBreakdown(amount: Money): MoneyFeeBreakdown {
  return {
    gross: amount,
    fee: computeMoneyFee(amount),
    net: computeMoneyNet(amount),
  };
}
