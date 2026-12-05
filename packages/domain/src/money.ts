import {
  assertCurrency,
  currencyFactor,
  type CurrencyCode,
} from './currency.js';
import {
  CurrencyMismatchError,
  InvalidAmountError,
  NegativeAmountError,
} from './errors.js';

/**
 * Money is an integer number of minor units in one currency.
 *
 * - EUR is stored in cents, TND in millimes.
 * - No floating-point arithmetic ever touches an amount.
 * - Negative Money values do not exist. A ledger line carries direction
 *   separately; a balance is computed from signed lines.
 */
export class Money {
  readonly minor: number;
  readonly currency: CurrencyCode;

  private constructor(minor: number, currency: CurrencyCode) {
    this.minor = minor;
    this.currency = currency;
  }

  static zero(currency: CurrencyCode): Money {
    return new Money(0, currency);
  }

  static of(minor: number, currency: CurrencyCode): Money {
    assertCurrency(currency);
    if (!Number.isSafeInteger(minor)) {
      throw new InvalidAmountError(
        `${String(minor)} is not a safe integer minor-unit amount`,
      );
    }
    if (minor < 0) {
      throw new NegativeAmountError();
    }
    return new Money(minor, currency);
  }

  /**
   * Parse a decimal string exactly, without floating point.
   * `Money.parse('80.00', 'EUR')` -> 8000 cents.
   */
  static parse(value: string, currency: CurrencyCode): Money {
    assertCurrency(currency);
    const trimmed = value.trim();
    if (!/^\d+(\.\d+)?$/.test(trimmed)) {
      throw new InvalidAmountError(`"${value}" is not a decimal amount`);
    }
    const [whole = '0', fraction = ''] = trimmed.split('.');
    const exponent = currencyFactor(currency).toString().length - 1;
    if (fraction.length > exponent) {
      throw new InvalidAmountError(
        `"${value}" has more than ${exponent} decimal places for ${currency}`,
      );
    }
    const minor =
      Number(whole) * currencyFactor(currency) +
      Number((fraction + '0'.repeat(exponent)).slice(0, exponent));
    return Money.of(minor, currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.minor + other.minor, this.currency);
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.minor - other.minor, this.currency);
  }

  /** Multiply by a non-negative integer quantity. */
  times(quantity: number): Money {
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new InvalidAmountError(
        `quantity must be a non-negative safe integer, got ${String(quantity)}`,
      );
    }
    return Money.of(this.minor * quantity, this.currency);
  }

  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    if (this.minor < other.minor) return -1;
    if (this.minor > other.minor) return 1;
    return 0;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.minor === other.minor;
  }

  isZero(): boolean {
    return this.minor === 0;
  }

  isPositive(): boolean {
    return this.minor > 0;
  }

  /** Exact decimal string, e.g. "80.00" or "261.120". */
  toDecimalString(): string {
    const exponent = currencyFactor(this.currency).toString().length - 1;
    const negative = this.minor < 0;
    const absolute = Math.abs(this.minor);
    const whole = Math.floor(absolute / currencyFactor(this.currency));
    const fraction = String(absolute % currencyFactor(this.currency)).padStart(
      exponent,
      '0',
    );
    return `${negative ? '-' : ''}${whole}.${fraction}`;
  }

  /** Display form, e.g. "€80.00" or "261.120 DT". */
  format(): string {
    const symbol = this.currency === 'EUR' ? '€' : 'DT';
    return this.currency === 'EUR'
      ? `${symbol}${this.toDecimalString()}`
      : `${this.toDecimalString()} ${symbol}`;
  }

  toJSON(): { minor: number; currency: CurrencyCode } {
    return { minor: this.minor, currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }
}

/** Sum a non-empty list of amounts that share one currency. */
export function sumMoney(amounts: readonly Money[]): Money {
  const first = amounts[0];
  if (first === undefined) {
    throw new InvalidAmountError('cannot sum an empty list without a currency');
  }
  return amounts.reduce((total, amount) => total.add(amount), Money.zero(first.currency));
}
