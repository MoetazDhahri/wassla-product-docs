import type { LimitCurrency, LimitLevel } from './limits.ts';

export const RISK_VERDICTS = ['ALLOW', 'REVIEW', 'BLOCK'] as const;
export type RiskVerdict = (typeof RISK_VERDICTS)[number];

export interface RiskSignals {
  readonly unitPriceMinor?: number;
  readonly averageReleasedOrderMinor?: number;
  readonly releasedOrderCount?: number;
  readonly buyerEmail?: string;
  readonly sellerEmail?: string;
  readonly buyerDeviceHash?: string;
  readonly sellerDeviceHash?: string;
  readonly buyerCardFingerprint?: string;
  readonly sellerCardFingerprint?: string;
  readonly accountsOnDevice?: number;
  readonly failedPaymentAttempts15m?: number;
  readonly cardPayments10m?: number;
  readonly distinctSellers24h?: number;
  readonly destinationCountry?: string;
  readonly billingCountry?: string;
  readonly shippingCountry?: string;
  readonly buyerCountryMismatchLastHour?: boolean;
  readonly disposableEmail?: boolean;
  readonly buyerBlocked?: boolean;
  readonly previousLostChargeback?: boolean;
  readonly ordersNearLimit24h?: number;
  readonly newDevice?: boolean;
  readonly withdrawalOrRibChangeWithinHour?: boolean;
  readonly watchlistMatch?: boolean;
}

export interface RiskAssessmentInput {
  readonly sellerId: string;
  readonly orderId: string;
  readonly totalMinor: number;
  readonly currency?: LimitCurrency;
  readonly level?: LimitLevel;
  readonly signals?: RiskSignals;
}

export interface RiskAssessment {
  readonly verdict: RiskVerdict;
  readonly reasons: readonly string[];
  /** 0 for the v0 stub; bumped when the rules engine lands. */
  readonly rulesVersion: number;
}
