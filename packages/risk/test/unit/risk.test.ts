import { describe, expect, it } from 'vitest';
import type { RiskAssessmentInput } from '@wassla/domain';
import {
  DEFAULT_RISK_CONFIG,
  RISK_RULES_VERSION,
  StubRiskAssessor,
  assessRisk,
} from '../../src/index.js';

const input: RiskAssessmentInput = {
  sellerId: 'seller-1',
  orderId: 'order-1',
  totalMinor: 25_000,
  currency: 'EUR',
  level: 'L1',
};

describe('assessRisk rules engine', () => {
  it('allows an order with no risk signals', async () => {
    await expect(assessRisk(input)).resolves.toEqual({
      verdict: 'ALLOW',
      reasons: [],
      rulesVersion: 1,
    });
    expect(RISK_RULES_VERSION).toBe(1);
  });

  it.each([
    ['RK-04', { accountsOnDevice: 3 }, 'REVIEW', 'shared_device'],
    [
      'RK-09',
      {
        unitPriceMinor: 31_000,
        averageReleasedOrderMinor: 10_000,
        releasedOrderCount: 5,
      },
      'REVIEW',
      'price_above_history',
    ],
    [
      'RK-16',
      { buyerEmail: 'same@example.com', sellerEmail: 'same@example.com' },
      'BLOCK',
      'buyer_matches_seller',
    ],
    ['RK-17', { failedPaymentAttempts15m: 4 }, 'BLOCK', 'failed_payment_attempts'],
    ['RK-18', { distinctSellers24h: 4 }, 'REVIEW', 'card_used_by_many_sellers'],
    ['RK-19', { destinationCountry: 'US' }, 'BLOCK', 'destination_country_not_served'],
    [
      'RK-20',
      { billingCountry: 'FR', shippingCountry: 'IT' },
      'REVIEW',
      'billing_shipping_country_mismatch',
    ],
    ['RK-21', { disposableEmail: true }, 'REVIEW', 'disposable_email'],
    ['RK-22', { buyerBlocked: true }, 'BLOCK', 'buyer_blocked'],
    ['RK-23', { previousLostChargeback: true }, 'BLOCK', 'previous_lost_chargeback'],
    ['RK-24', { buyerCountryMismatchLastHour: true }, 'REVIEW', 'buyer_country_changed'],
    ['RK-25', { ordersNearLimit24h: 3 }, 'REVIEW', 'structuring_near_limit'],
    ['RK-28', { cardPayments10m: 5 }, 'REVIEW', 'card_payment_burst'],
    ['RK-31', { watchlistMatch: true }, 'BLOCK', 'watchlist_match'],
    [
      'RK-32',
      { newDevice: true, withdrawalOrRibChangeWithinHour: true },
      'REVIEW',
      'new_device_then_money_move',
    ],
  ])('%s fires with its reason code', async (ruleId, signals, verdict, reason) => {
    const assessment = await assessRisk({ ...input, signals });
    expect(assessment.verdict).toBe(verdict);
    expect(assessment.reasons).toEqual([reason]);
    expect(assessment.rulesVersion).toBe(1);
    expect(ruleId).toMatch(/^RK-\d{2}$/);
  });

  it('returns the strongest verdict when several rules fire', async () => {
    const assessment = await assessRisk({
      ...input,
      signals: { disposableEmail: true, buyerBlocked: true, cardPayments10m: 5 },
    });

    expect(assessment.verdict).toBe('BLOCK');
    expect(assessment.reasons).toEqual(['disposable_email', 'buyer_blocked', 'card_payment_burst']);
  });

  it('uses configured thresholds without a deploy', async () => {
    const config = { ...DEFAULT_RISK_CONFIG, failedPaymentAttempts15m: 6 };
    const allowed = await assessRisk(
      { ...input, signals: { failedPaymentAttempts15m: 5 } },
      config,
    );
    expect(allowed.verdict).toBe('ALLOW');

    const blocked = await assessRisk(
      { ...input, signals: { failedPaymentAttempts15m: 6 } },
      config,
    );
    expect(blocked.verdict).toBe('BLOCK');
  });

  it('is available through the money RiskAssessor-shaped adapter', async () => {
    const assessor = new StubRiskAssessor();
    await expect(assessor.assess(input)).resolves.toMatchObject({ verdict: 'ALLOW' });
  });
});
