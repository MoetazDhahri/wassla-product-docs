/**
 * The seller-side fee and FX preview, `P4-020`, and the release preview of
 * `P4-015`.
 *
 * Both call `computeFeeBreakdown` and `quoteFx`, the same two functions the
 * release posting uses, so a preview and its posting can never disagree except
 * for a new rate on release day (`BR-FX-03`).
 *
 * The buyer side is deliberately a separate, smaller object: `BR-FEE-02` says
 * the fee never appears in a buyer-facing response, so there is no shape here
 * that could carry one.
 */

import { assertNonNegativeMinor, MoneyError } from './money.ts';
import { computeFeeBreakdown } from './fee.ts';
import { quoteFx } from './fx.ts';
import type { FxQuote, RateSource } from './fx.ts';

export type SettlementCurrency = 'EUR' | 'TND';

export interface OrderAmountInput {
  /** Unit price in EUR cents. */
  unitPriceMinor: number;
  /** Quantity bought in this order; defaults to 1. */
  quantity?: number;
  /** Shipping in EUR cents; defaults to 0. */
  shippingMinor?: number;
}

export interface BuyerTotal {
  /** What the buyer pays: price × quantity + shipping (`BR-ORD-10`). */
  totalMinor: number;
  currency: 'EUR';
}

export interface EurSettlement {
  currency: 'EUR';
  /** The seller receives the net, in EUR cents. */
  amountMinor: number;
}

export interface TndSettlement {
  currency: 'TND';
  /** The seller receives the net converted, in TND millimes. */
  amountMinor: number;
  rateMicro: number;
  rateSource: RateSource;
  /** True while the rate is an estimate (`BR-FX-03`, `BR-FX-06`). */
  isEstimate: boolean;
  issuedAt: Date;
  /** The quote expiry; a later confirmation needs a new rate (`BR-FX-04`). */
  expiresAt: Date;
}

export type SellerSettlement = EurSettlement | TndSettlement;

export interface SellerPreview extends BuyerTotal {
  /** Seller-only. Never returned by a buyer-facing endpoint (`BR-FEE-02`). */
  feeMinor: number;
  /** Seller-only: `totalMinor - feeMinor`. */
  netMinor: number;
  settlement: SellerSettlement;
}

function assertPositiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new MoneyError(`${label} must be a positive integer, got ${value}`);
  }
  return value;
}

function assertValidDate(value: Date, label: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new MoneyError(`${label} must be a valid Date`);
  }
  return value;
}

/** Price × quantity + shipping, in EUR cents (`BR-ORD-10`). */
export function buyerTotalMinor(input: OrderAmountInput): number {
  const unitPriceMinor = assertNonNegativeMinor(input.unitPriceMinor, 'unitPrice');
  const quantity = assertPositiveInteger(input.quantity ?? 1, 'quantity');
  const shippingMinor = assertNonNegativeMinor(input.shippingMinor ?? 0, 'shipping');

  const total = unitPriceMinor * quantity + shippingMinor;
  if (!Number.isSafeInteger(total)) {
    throw new MoneyError('order total is outside the safe integer range');
  }
  return total;
}

/**
 * The buyer-facing shape: total and currency, and nothing else.
 *
 * It is built from an explicit allow-list rather than by deleting fields, so a
 * later change to the seller preview cannot leak the fee to the buyer.
 */
export function buyerTotal(input: OrderAmountInput): BuyerTotal {
  return { totalMinor: buyerTotalMinor(input), currency: 'EUR' };
}

/**
 * Where the net ends up. EUR pays out as-is; TND converts the net at a quote
 * that expires 30 seconds later (`BR-FX-03`, `BR-FX-04`, `BR-FX-06`).
 */
function settleNet(
  netMinor: number,
  receiveCurrency: SettlementCurrency,
  rateMicro: number | undefined,
  issuedAt: Date | undefined,
): SellerSettlement {
  if (receiveCurrency === 'EUR') {
    return { currency: 'EUR', amountMinor: netMinor };
  }

  if (issuedAt === undefined) {
    throw new MoneyError('issuedAt is required for a TND preview');
  }

  const quote: FxQuote = quoteFx({
    direction: 'EUR_TO_TND',
    amountMinor: netMinor,
    ...(rateMicro === undefined ? {} : { rateMicro }),
    issuedAt: assertValidDate(issuedAt, 'issuedAt'),
  });

  return {
    currency: 'TND',
    amountMinor: quote.targetMinor,
    rateMicro: quote.rateMicro,
    rateSource: quote.rateSource,
    isEstimate: quote.isEstimate,
    issuedAt: quote.issuedAt,
    expiresAt: quote.expiresAt,
  };
}

export interface PreviewInput extends OrderAmountInput {
  /** The seller's receiving currency (`BR-FX-02`); defaults to EUR. */
  receiveCurrency?: SettlementCurrency;
  /** Required when `receiveCurrency` is TND; omit to use the planning rate. */
  rateMicro?: number;
  /** The caller's clock; required when `receiveCurrency` is TND. */
  issuedAt?: Date;
}

/**
 * The seller-facing preview for a link that is being created.
 *
 * ```ts
 * previewSellerAmounts({ unitPriceMinor: 7_000, shippingMinor: 1_000 });
 * // total 8_000, fee 320, net 7_680, settlement EUR 7_680
 * ```
 */
export function previewSellerAmounts(input: PreviewInput): SellerPreview {
  const totalMinor = buyerTotalMinor(input);
  const { feeMinor, netMinor } = computeFeeBreakdown(totalMinor);

  return {
    totalMinor,
    currency: 'EUR',
    feeMinor,
    netMinor,
    settlement: settleNet(
      netMinor,
      input.receiveCurrency ?? 'EUR',
      input.rateMicro,
      input.issuedAt,
    ),
  };
}

export interface ReleasePreviewInput {
  /** The order total at release, in EUR cents. */
  totalMinor: number;
  /** The seller's receiving currency (`BR-FX-02`); defaults to EUR. */
  receiveCurrency?: SettlementCurrency;
  /** Omit to use the planning rate while it is the only rate available. */
  rateMicro?: number;
  /** Required when `receiveCurrency` is TND. */
  issuedAt?: Date;
}

export interface ReleasePreview extends BuyerTotal {
  feeMinor: number;
  netMinor: number;
  settlement: SellerSettlement;
}

/**
 * The release-screen preview of `P4-015`.
 *
 * It starts from the order total rather than a link price, because the order
 * may have been partially refunded between checkout and release. It calls the
 * same fee and FX functions as the release posting, so the only difference on
 * release day is a new rate (`BR-FX-03`).
 *
 * ```ts
 * previewReleaseAmounts({ totalMinor: 8_000 });
 * // fee 320, net 7_680 — identical to the posting
 * ```
 */
export function previewReleaseAmounts(input: ReleasePreviewInput): ReleasePreview {
  const totalMinor = assertNonNegativeMinor(input.totalMinor, 'total');
  const { feeMinor, netMinor } = computeFeeBreakdown(totalMinor);

  return {
    totalMinor,
    currency: 'EUR',
    feeMinor,
    netMinor,
    settlement: settleNet(
      netMinor,
      input.receiveCurrency ?? 'EUR',
      input.rateMicro,
      input.issuedAt,
    ),
  };
}
