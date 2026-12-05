import { currencyExponent, currencyFactor } from '@wassla/domain';
import type { Currency } from './wallet-api';

export type AmountParse = { ok: true; minor: number } | { ok: false; reason: 'empty' | 'format' };

/**
 * Parses what a seller types into integer minor units for the given currency, without
 * floating point: EUR takes up to two decimals (cents), TND up to three (millimes).
 * Accepts "70", "70.5", "70,50" and ".5"; rejects signs, letters and extra decimals.
 */
export function parseAmount(text: string, currency: Currency): AmountParse {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: false, reason: 'empty' };
  const digits = currencyExponent(currency);
  const match = new RegExp(String.raw`^(\d{0,9})(?:[.,](\d{1,${digits}}))?$`).exec(trimmed);
  if (!match) return { ok: false, reason: 'format' };
  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  if (whole === '' && fraction === '') return { ok: false, reason: 'format' };
  const minor =
    Number(whole === '' ? '0' : whole) * currencyFactor(currency) +
    Number(fraction.padEnd(digits, '0'));
  return { ok: true, minor };
}

/** Plain text for an amount field, for example 20000 EUR cents becomes "200.00". */
export function minorToInput(minor: number, currency: Currency): string {
  const digits = currencyExponent(currency);
  return (minor / currencyFactor(currency)).toFixed(digits);
}

/** The smallest withdrawal: 5 EUR or 15 TND (BR-WAL-06). */
export function minimumPayoutMinor(currency: Currency): number {
  return currency === 'EUR' ? 500 : 15000;
}

/** A conversion rate from micro units (six decimals), for example 3400000 becomes "3.4000". */
export function formatRate(rateMicro: number): string {
  return (rateMicro / 1_000_000).toFixed(4);
}

export function currencyOfDirection(direction: 'EUR_TO_TND' | 'TND_TO_EUR'): {
  source: Currency;
  target: Currency;
} {
  return direction === 'EUR_TO_TND'
    ? { source: 'EUR', target: 'TND' }
    : { source: 'TND', target: 'EUR' };
}
