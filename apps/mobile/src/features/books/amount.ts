import { currencyExponent, currencyFactor, type CurrencyCode } from '@wassla/domain';

export type AmountParse =
  { ok: true; minor: number } | { ok: false; reason: 'empty' | 'format' | 'zero' };

/**
 * Parses an amount typed by the seller into integer minor units in the entry's own currency:
 * two decimals for EUR, three for TND. Accepts a dot or a comma. No floating point is used.
 */
export function parseAmount(text: string, currency: CurrencyCode): AmountParse {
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
    Number(fraction.padEnd(digits, '0') || '0');
  if (minor < 1) return { ok: false, reason: 'zero' };
  return { ok: true, minor };
}

/** Minor units back to the text a seller edits, for example 4500 EUR -> "45.00". */
export function amountToText(minor: number, currency: CurrencyCode): string {
  const digits = currencyExponent(currency);
  const factor = currencyFactor(currency);
  const whole = Math.floor(minor / factor);
  const fraction = String(minor % factor).padStart(digits, '0');
  return `${whole}.${fraction}`;
}

/** A whole number of at least `min` (default 0), as typed. Null when it is not one. */
export function parseCount(text: string, min = 0): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,9}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= min ? value : null;
}
