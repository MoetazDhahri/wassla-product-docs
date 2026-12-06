import { describe, expect, it } from 'vitest';
import {
  buyerBlockExplanation,
  evaluateBuyerMetrics,
  evaluateSellerMetrics,
  sellerReputationDelta,
  sellerReviewExplanation,
} from '../../src/money/disputes/review-service.js';

describe('seller review thresholds', () => {
  it('triggers at three lost disputes', () => {
    const metrics = evaluateSellerMetrics({
      sellerId: 'seller-1',
      totalOrders: 5,
      lostDisputes: 3,
    });
    expect(metrics.shouldReview).toBe(true);
    expect(metrics.reasons).toContain('lost_disputes:3');
  });

  it('triggers above 10% over more than 10 orders', () => {
    const metrics = evaluateSellerMetrics({
      sellerId: 'seller-1',
      totalOrders: 11,
      lostDisputes: 2,
    });
    expect(metrics.shouldReview).toBe(true);
    expect(metrics.disputeRate).toBeCloseTo(0.1818, 3);
  });

  it('does not trigger at 10% or at 10 orders', () => {
    expect(
      evaluateSellerMetrics({ sellerId: 's', totalOrders: 20, lostDisputes: 2 }).shouldReview,
    ).toBe(false);
    expect(
      evaluateSellerMetrics({ sellerId: 's', totalOrders: 10, lostDisputes: 2 }).shouldReview,
    ).toBe(false);
  });

  it('explains the review and reputation change in plain words', () => {
    const metrics = evaluateSellerMetrics({
      sellerId: 's',
      totalOrders: 5,
      lostDisputes: 3,
    });
    expect(sellerReviewExplanation(metrics)).toMatch(/under review/);
    expect(sellerReviewExplanation(metrics)).not.toMatch(/score|algorithm/i);
    expect(sellerReputationDelta(3)).toBe(-3);
  });
});

describe('buyer block threshold', () => {
  it('blocks at three contradicted not-received disputes', () => {
    expect(
      evaluateBuyerMetrics({ buyerKey: 'claire@example.com', contradictedNotReceived: 3 })
        .shouldBlock,
    ).toBe(true);
    expect(
      evaluateBuyerMetrics({ buyerKey: 'claire@example.com', contradictedNotReceived: 2 })
        .shouldBlock,
    ).toBe(false);
    expect(
      buyerBlockExplanation({
        buyerKey: 'claire@example.com',
        contradictedNotReceived: 3,
        shouldBlock: true,
      }),
    ).toMatch(/cannot accept further orders/);
  });
});
