/**
 * FX quoting, `P4-002`.
 *
 * The buyer always pays EUR (`BR-FX-01`). The seller may choose EUR or TND as
 * the receiving currency (`BR-FX-02`), so only the seller-side amount is ever
 * converted.
 *
 * Rates are integers with six decimal places (`BR-FX-07`): 3.4 TND per EUR is
 * `3_400_000`, never `3.4`. Every conversion is one `bigint` division rounded
 * half up, on the millime when converting to TND and on the cent when
 * converting back (`BL03` §2.2).
 *
 * A quote carries the server issue time and expires 30 seconds later
 * (`BR-FX-04`). Nothing here reads the system clock: callers pass `issuedAt`
 * in and `now` to `isExpired`, so the accelerated clock of `P1-004` works and
 * tests are deterministic.
 */

import { assertNonNegativeMinor, roundHalfUpDiv, toMinor, MoneyError } from './money.ts';

/** Six decimals of rate precision (`BR-FX-07`). */
export const RATE_SCALE = 1_000_000;

/** 1 cent is 10 millimes, so cents × rate needs one extra factor of 10. */
export const EUR_CENT_TO_MILLIME_FACTOR = 10n;

/** Sandbox and estimate rate: 1 EUR = 3.4 TND (`BR-FX-06`). */
export const PLANNING_RATE_MICRO = 3_400_000;

/** A quote may be confirmed for 30 seconds (`BR-FX-04`). */
export const QUOTE_TTL_MS = 30_000;

export type FxDirection = 'EUR_TO_TND' | 'TND_TO_EUR';

/**
 * `planning` is the sandbox estimate of `BR-FX-06`; `partner` is a rate the
 * partner actually gave and may be executed (`BR-FX-03`).
 */
export type RateSource = 'planning' | 'partner';

export interface FxQuote {
  /** Server-side identifier the confirm request carries back. */
  quoteId?: string;
  direction: FxDirection;
  /** Amount sent, in the minor unit of the source currency. */
  sourceMinor: number;
  /** Amount received, in the minor unit of the target currency. */
  targetMinor: number;
  /** Rate with six decimals (`BR-FX-07`). */
  rateMicro: number;
  rateSource: RateSource;
  /** True while the rate is an estimate and not the executed rate (`BR-FX-03`). */
  isEstimate: boolean;
  issuedAt: Date;
  /** Exactly 30 seconds after `issuedAt` (`BR-FX-04`). */
  expiresAt: Date;
}

export interface QuoteFxInput {
  direction: FxDirection;
  amountMinor: number;
  /** Omit to use the planning rate, which marks the quote as an estimate. */
  rateMicro?: number;
  issuedAt: Date;
  quoteId?: string;
}

/** Rejects a rate that is not a positive integer with six decimals. */
export function assertRateMicro(rateMicro: number): number {
  if (!Number.isSafeInteger(rateMicro) || rateMicro <= 0) {
    throw new MoneyError(`rate must be a positive integer with six decimals, got ${rateMicro}`);
  }
  return rateMicro;
}

/** Converts EUR cents to TND millimes, rounded half up (`BL03` §2.2). */
export function eurCentsToMillimes(amountCents: number, rateMicro: number): number {
  assertNonNegativeMinor(amountCents, 'amount');
  assertRateMicro(rateMicro);
  const product = BigInt(amountCents) * BigInt(rateMicro) * EUR_CENT_TO_MILLIME_FACTOR;
  return toMinor(roundHalfUpDiv(product, BigInt(RATE_SCALE)));
}

/** Converts TND millimes to EUR cents, rounded half up (`BL03` §2.2). */
export function millimesToEurCents(amountMillimes: number, rateMicro: number): number {
  assertNonNegativeMinor(amountMillimes, 'amount');
  assertRateMicro(rateMicro);
  const product = BigInt(amountMillimes) * BigInt(RATE_SCALE);
  return toMinor(roundHalfUpDiv(product, BigInt(rateMicro) * EUR_CENT_TO_MILLIME_FACTOR));
}

/** Converts an amount in the direction the quote states. */
export function convert(direction: FxDirection, amountMinor: number, rateMicro: number): number {
  return direction === 'EUR_TO_TND'
    ? eurCentsToMillimes(amountMinor, rateMicro)
    : millimesToEurCents(amountMinor, rateMicro);
}

/**
 * Builds a quote that expires 30 seconds after `issuedAt`.
 *
 * ```ts
 * const quote = quoteFx({ direction: "EUR_TO_TND", amountMinor: 7_680, issuedAt: new Date() });
 * quote.targetMinor; // 261_120
 * ```
 */
export function quoteFx(input: QuoteFxInput): FxQuote {
  if (!(input.issuedAt instanceof Date) || Number.isNaN(input.issuedAt.getTime())) {
    throw new MoneyError('issuedAt must be a valid Date');
  }

  const rateMicro = input.rateMicro ?? PLANNING_RATE_MICRO;
  assertRateMicro(rateMicro);
  const rateSource: RateSource = input.rateMicro === undefined ? 'planning' : 'partner';
  const targetMinor = convert(input.direction, input.amountMinor, rateMicro);

  return {
    ...(input.quoteId === undefined ? {} : { quoteId: input.quoteId }),
    direction: input.direction,
    sourceMinor: assertNonNegativeMinor(input.amountMinor, 'amount'),
    targetMinor,
    rateMicro,
    rateSource,
    isEstimate: rateSource === 'planning',
    issuedAt: new Date(input.issuedAt.getTime()),
    expiresAt: new Date(input.issuedAt.getTime() + QUOTE_TTL_MS),
  };
}

/**
 * A pure expiry check (`BR-FX-04`). The phone clock is never trusted; the
 * caller passes the server time in.
 */
export function isExpired(quote: FxQuote, now: Date): boolean {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new MoneyError('now must be a valid Date');
  }
  return now.getTime() >= quote.expiresAt.getTime();
}

/** True while the quote may still be confirmed. */
export function isUsable(quote: FxQuote, now: Date): boolean {
  return !isExpired(quote, now);
}
