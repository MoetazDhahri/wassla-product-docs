import type { RiskAssessment, RiskAssessmentInput, RiskSignals, RiskVerdict } from '@wassla/domain';

/** P2-033 bumped the explainable rules engine from the v0 stub. */
export const RISK_RULES_VERSION = 1;

export const RISK_RULE_IDS = [
  'RK-04',
  'RK-09',
  'RK-16',
  'RK-17',
  'RK-18',
  'RK-19',
  'RK-20',
  'RK-21',
  'RK-22',
  'RK-23',
  'RK-24',
  'RK-25',
  'RK-28',
  'RK-31',
  'RK-32',
] as const;

export type RiskRuleId = (typeof RISK_RULE_IDS)[number];

export interface RiskRuleConfig {
  readonly priceHistoryMultiplier: number;
  readonly priceHistoryMinOrders: number;
  readonly failedPaymentAttempts15m: number;
  readonly cardPayments10m: number;
  readonly distinctSellers24h: number;
  readonly accountsOnDevice: number;
  readonly highValueMinor: number;
  readonly ordersNearLimit24h: number;
  readonly serviceCountries: readonly string[];
}

/** BR-RSK-01 thresholds. Ops can replace the object without a code change. */
export const DEFAULT_RISK_CONFIG: RiskRuleConfig = {
  priceHistoryMultiplier: 3,
  priceHistoryMinOrders: 5,
  failedPaymentAttempts15m: 4,
  cardPayments10m: 5,
  distinctSellers24h: 3,
  accountsOnDevice: 3,
  highValueMinor: 20_000,
  ordersNearLimit24h: 3,
  serviceCountries: ['FR', 'IT', 'DE'],
};

export interface RiskRuleResult {
  readonly id: RiskRuleId;
  readonly verdict: Exclude<RiskVerdict, 'ALLOW'>;
  readonly reason: string;
}

type Rule = (
  input: RiskAssessmentInput,
  signals: RiskSignals,
  config: RiskRuleConfig,
) => RiskRuleResult | null;

const rules: readonly Rule[] = [
  (_input, signals, config) =>
    hit(
      'RK-04',
      'REVIEW',
      'shared_device',
      signals.accountsOnDevice !== undefined && signals.accountsOnDevice >= config.accountsOnDevice,
    ),
  (_input, signals, config) =>
    hit(
      'RK-09',
      'REVIEW',
      'price_above_history',
      signals.unitPriceMinor !== undefined &&
        signals.averageReleasedOrderMinor !== undefined &&
        signals.releasedOrderCount !== undefined &&
        signals.releasedOrderCount >= config.priceHistoryMinOrders &&
        signals.averageReleasedOrderMinor > 0 &&
        signals.unitPriceMinor > signals.averageReleasedOrderMinor * config.priceHistoryMultiplier,
    ),
  (_input, signals) =>
    hit(
      'RK-16',
      'BLOCK',
      'buyer_matches_seller',
      same(signals.buyerEmail, signals.sellerEmail) ||
        same(signals.buyerDeviceHash, signals.sellerDeviceHash) ||
        same(signals.buyerCardFingerprint, signals.sellerCardFingerprint),
    ),
  (_input, signals, config) =>
    hit(
      'RK-17',
      'BLOCK',
      'failed_payment_attempts',
      (signals.failedPaymentAttempts15m ?? 0) >= config.failedPaymentAttempts15m,
    ),
  (_input, signals, config) =>
    hit(
      'RK-18',
      'REVIEW',
      'card_used_by_many_sellers',
      (signals.distinctSellers24h ?? 0) > config.distinctSellers24h,
    ),
  (_input, signals, config) =>
    hit(
      'RK-19',
      'BLOCK',
      'destination_country_not_served',
      signals.destinationCountry !== undefined &&
        !config.serviceCountries.includes(signals.destinationCountry),
    ),
  (input, signals, config) =>
    hit(
      'RK-20',
      'REVIEW',
      'billing_shipping_country_mismatch',
      signals.billingCountry !== undefined &&
        signals.shippingCountry !== undefined &&
        signals.billingCountry !== signals.shippingCountry &&
        input.totalMinor > config.highValueMinor,
    ),
  (_input, signals) => hit('RK-21', 'REVIEW', 'disposable_email', signals.disposableEmail === true),
  (_input, signals) => hit('RK-22', 'BLOCK', 'buyer_blocked', signals.buyerBlocked === true),
  (_input, signals) =>
    hit('RK-23', 'BLOCK', 'previous_lost_chargeback', signals.previousLostChargeback === true),
  (_input, signals) =>
    hit('RK-24', 'REVIEW', 'buyer_country_changed', signals.buyerCountryMismatchLastHour === true),
  (_input, signals, config) =>
    hit(
      'RK-25',
      'REVIEW',
      'structuring_near_limit',
      (signals.ordersNearLimit24h ?? 0) >= config.ordersNearLimit24h,
    ),
  (_input, signals, config) =>
    hit(
      'RK-28',
      'REVIEW',
      'card_payment_burst',
      (signals.cardPayments10m ?? 0) >= config.cardPayments10m,
    ),
  (_input, signals) => hit('RK-31', 'BLOCK', 'watchlist_match', signals.watchlistMatch === true),
  (_input, signals) =>
    hit(
      'RK-32',
      'REVIEW',
      'new_device_then_money_move',
      signals.newDevice === true && signals.withdrawalOrRibChangeWithinHour === true,
    ),
];

/**
 * P2-033: runs the explainable rules and returns the strongest verdict.
 * Rules are data-driven through RiskRuleConfig; an empty signal set allows.
 */
export async function assessRisk(
  input: RiskAssessmentInput,
  config: RiskRuleConfig = DEFAULT_RISK_CONFIG,
): Promise<RiskAssessment> {
  const signals = input.signals ?? {};
  const fired = rules
    .map((rule) => rule(input, signals, config))
    .filter((result): result is RiskRuleResult => result !== null);

  return {
    verdict: strongest(fired),
    reasons: fired.map((result) => result.reason),
    rulesVersion: RISK_RULES_VERSION,
  };
}

/** Adapter matching the `RiskAssessor` port already used by the money module. */
export class StubRiskAssessor {
  constructor(private readonly config: RiskRuleConfig = DEFAULT_RISK_CONFIG) {}

  async assess(input: RiskAssessmentInput): Promise<RiskAssessment> {
    return assessRisk(input, this.config);
  }
}

function hit(
  id: RiskRuleId,
  verdict: Exclude<RiskVerdict, 'ALLOW'>,
  reason: string,
  condition: boolean,
): RiskRuleResult | null {
  return condition ? { id, verdict, reason } : null;
}

function same(left: string | undefined, right: string | undefined): boolean {
  if (left === undefined || right === undefined) return false;
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function strongest(results: readonly RiskRuleResult[]): RiskVerdict {
  if (results.some((result) => result.verdict === 'BLOCK')) return 'BLOCK';
  if (results.length > 0) return 'REVIEW';
  return 'ALLOW';
}
