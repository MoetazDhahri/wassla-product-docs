import { currencyExponent, currencyFactor, type CurrencyCode } from '@wassla/domain';

/**
 * Parses what a seller types into integer minor units (cents) without floating
 * point. Accepts "70", "70.5", "70,50" and ".5"; rejects more than two decimals,
 * signs, letters and anything over 9 digits before the separator.
 */
export type MoneyParse = { ok: true; minor: number } | { ok: false; reason: 'empty' | 'format' };

const PATTERN = /^(\d{0,9})(?:[.,](\d{1,2}))?$/;

export function parseMoneyInput(text: string): MoneyParse {
  const trimmed = text.trim();
  if (trimmed === '') {
    return { ok: false, reason: 'empty' };
  }

  const match = PATTERN.exec(trimmed);
  if (!match) {
    return { ok: false, reason: 'format' };
  }

  const whole = match[1] ?? '';
  const fraction = match[2] ?? '';
  if (whole === '' && fraction === '') {
    return { ok: false, reason: 'format' };
  }

  const minor = Number(whole === '' ? '0' : whole) * 100 + Number(fraction.padEnd(2, '0'));
  return { ok: true, minor };
}

/** Parses a whole number such as a quantity. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) {
    return null;
  }
  return Number(trimmed);
}

const FORMAT_LOCALE = {
  'ar-TN': 'ar-TN-u-nu-latn',
  fr: 'fr-FR',
  en: 'en-IE',
} as const;

/** Formats an ISO instant as a date in Tunisia, for example "12 Dec 2026". Digits are always Western. */
export function formatDate(iso: string, lang: keyof typeof FORMAT_LOCALE): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(FORMAT_LOCALE[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Tunis',
  }).format(date);
}

/** Formats an ISO instant as date and time in Tunisia, for example "5 Dec 2026, 19:10". */
export function formatDateTime(iso: string, lang: keyof typeof FORMAT_LOCALE): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(FORMAT_LOCALE[lang], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Africa/Tunis',
  }).format(date);
}

/**
 * Formats an amount in its own currency from integer minor units: EUR has two
 * decimals (cents), TND has three (millimes). Amounts of different currencies are
 * never added or mixed (BR-FX-02). Digits are always Western.
 */
export function formatMoney(
  minor: number,
  currency: CurrencyCode,
  lang: keyof typeof FORMAT_LOCALE,
): string {
  const digits = currencyExponent(currency);
  return new Intl.NumberFormat(FORMAT_LOCALE[lang], {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(minor / currencyFactor(currency));
}

/** Formats EUR cents for display. Digits are always Western, even in Arabic. */
export function formatEuro(minor: number, lang: keyof typeof FORMAT_LOCALE): string {
  return new Intl.NumberFormat(FORMAT_LOCALE[lang], { style: 'currency', currency: 'EUR' }).format(
    minor / 100,
  );
}
