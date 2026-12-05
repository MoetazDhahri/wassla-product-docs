/**
 * The Wassla fee engine, `P4-001`.
 *
 * One pure function decides every fee in the product (`BL03` §1.1). The link
 * preview, the order screen, the release posting and the receipts all call
 * `computeFee`; nothing else is allowed to multiply by 4%.
 *
 * Rules implemented here, in order (`BL03` §1.2):
 *   1. the amount is the order total at release, or the released part;
 *   2. a zero amount pays no fee (`BR-FEE-06`);
 *   3. the percentage fee is 4% of the amount;
 *   4. it is rounded half up to the cent, once (`BR-FEE-04`);
 *   5. it is never below €1.00 (`BR-FEE-03`);
 *   6. it never exceeds the amount it applies to (`BR-FEE-10`);
 *   7. net plus fee equals the amount, to the cent.
 */

import {
  assertNonNegativeMinor,
  roundHalfUpDiv,
  toMinor,
  MoneyError
} from "./money.ts";

/** Percentage of the order total charged as a fee, `BR-FEE-01`. */
export const FEE_RATE_PERCENT = 4;

/** Minimum fee per order, in EUR cents, `BR-FEE-03`. */
export const MIN_FEE_MINOR = 100;

/** Smallest order total a payment link may charge, in EUR cents, `BR-FEE-09`. */
export const MIN_ORDER_TOTAL_MINOR = 1_000;

/**
 * Upper bound used by the property tests: 3,000,000 cents (€30,000), the range
 * named in the computation-test table of `BL03` §4.
 */
export const MAX_PROPERTY_CENTS = 3_000_000;

export interface FeeBreakdown {
  /** Amount the fee applies to, in EUR cents. */
  amountMinor: number;
  /** Fee charged to the seller, in EUR cents. */
  feeMinor: number;
  /** Amount left for the seller, in EUR cents. */
  netMinor: number;
}

/**
 * Returns the fee for an amount, in EUR cents.
 *
 * ```ts
 * computeFee(8_000); // 320  -> €3.20 on an €80.00 order
 * computeFee(1_250); // 100  -> the €1.00 minimum applies
 * ```
 */
export function computeFee(amountMinor: number): number {
  return computeFeeBreakdown(amountMinor).feeMinor;
}

/** Returns the amount, the fee and the seller net for a released amount. */
export function computeFeeBreakdown(amountMinor: number): FeeBreakdown {
  assertNonNegativeMinor(amountMinor, "amount");

  if (amountMinor === 0) {
    return { amountMinor: 0, feeMinor: 0, netMinor: 0 };
  }

  const percentageFee = roundHalfUpDiv(
    BigInt(amountMinor) * BigInt(FEE_RATE_PERCENT),
    100n
  );
  const flooredFee =
    percentageFee < BigInt(MIN_FEE_MINOR) ? BigInt(MIN_FEE_MINOR) : percentageFee;
  const cappedFee = flooredFee > BigInt(amountMinor) ? BigInt(amountMinor) : flooredFee;

  const feeMinor = toMinor(cappedFee);
  const netMinor = amountMinor - feeMinor;

  if (netMinor + feeMinor !== amountMinor) {
    throw new MoneyError("fee invariant violated: net plus fee must equal the amount");
  }

  return { amountMinor, feeMinor, netMinor };
}

/**
 * Applies the fee to the amount actually kept after a refund (`BR-FEE-06`,
 * `BR-FEE-11`). A fully refunded order is the `0` case and returns a zero fee.
 */
export function computeFeeAfterRefund(
  orderTotalMinor: number,
  refundedMinor: number
): FeeBreakdown {
  assertNonNegativeMinor(orderTotalMinor, "orderTotal");
  assertNonNegativeMinor(refundedMinor, "refunded");

  if (refundedMinor > orderTotalMinor) {
    throw new MoneyError("refunded amount cannot exceed the order total");
  }

  return computeFeeBreakdown(orderTotalMinor - refundedMinor);
}
