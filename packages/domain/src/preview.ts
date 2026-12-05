/**
 * The seller-side fee and FX preview, `P4-020`.
 *
 * This is the read-only calculator behind the link screen: total, fee, net and,
 * for a TND seller, the converted amount with the rate labelled as an estimate
 * (`BL03` §2.5). It calls `computeFeeBreakdown` and `quoteFx`, the same two
 * functions the release posting uses, so the preview and the release can never
 * disagree (`P4-020` acceptance).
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

export interface PreviewInput extends OrderAmountInput {
  /** The seller's receiving currency (`BR-FX-02`); defaults to EUR. */
  receiveCurrency?: SettlementCurrency;
  /** Required when `receiveCurrency` is TND; omit to use the planning rate. */
  rateMicro?: number;
  /** The caller's clock; required when `receiveCurrency` is TND. */
  issuedAt?: Date;
}

/**
 * The seller-facing preview.
 *
 * ```ts
 * previewSellerAmounts({ unitPriceMinor: 7_000, shippingMinor: 1_000 });
 * // total 8_000, fee 320, net 7_680, settlement EUR 7_680
 * ```
 */
export function previewSellerAmounts(input: PreviewInput): SellerPreview {
  const totalMinor = buyerTotalMinor(input);
  const { feeMinor, netMinor } = computeFeeBreakdown(totalMinor);
  const receiveCurrency = input.receiveCurrency ?? 'EUR';

  if (receiveCurrency === 'EUR') {
    return {
      totalMinor,
      currency: 'EUR',
      feeMinor,
      netMinor,
      settlement: {
        currency: 'EUR',
        amountMinor: netMinor,
      },
    };
  }

  if (input.issuedAt === undefined) {
    throw new MoneyError('issuedAt is required for a TND preview');
  }

  const quote: FxQuote = quoteFx({
    direction: 'EUR_TO_TND',
    amountMinor: netMinor,
    ...(input.rateMicro === undefined ? {} : { rateMicro: input.rateMicro }),
    issuedAt: assertValidDate(input.issuedAt, 'issuedAt'),
  });

  return {
    totalMinor,
    currency: 'EUR',
    feeMinor,
    netMinor,
    settlement: {
      currency: 'TND',
      amountMinor: quote.targetMinor,
      rateMicro: quote.rateMicro,
      rateSource: quote.rateSource,
      isEstimate: quote.isEstimate,
      issuedAt: quote.issuedAt,
      expiresAt: quote.expiresAt,
    },
  };
}
