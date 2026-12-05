import { UnsupportedCurrencyError } from './errors.ts';

/**
 * Currency metadata. EUR uses cents (exponent 2) and TND uses millimes
 * (exponent 3). These values are the single source for every layer.
 */
export const CURRENCIES = {
  EUR: { code: 'EUR', exponent: 2, symbol: '€' },
  TND: { code: 'TND', exponent: 3, symbol: 'DT' },
} as const;

export type CurrencyCode = keyof typeof CURRENCIES;

export const CURRENCY_CODES: readonly CurrencyCode[] = ['EUR', 'TND'];

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return value === 'EUR' || value === 'TND';
}

export function assertCurrency(value: unknown): asserts value is CurrencyCode {
  if (!isCurrencyCode(value)) {
    throw new UnsupportedCurrencyError(String(value));
  }
}

export function currencyExponent(currency: CurrencyCode): number {
  return CURRENCIES[currency].exponent;
}

/** 10^exponent as an integer, e.g. EUR -> 100, TND -> 1000. */
export function currencyFactor(currency: CurrencyCode): number {
  return 10 ** currencyExponent(currency);
}
