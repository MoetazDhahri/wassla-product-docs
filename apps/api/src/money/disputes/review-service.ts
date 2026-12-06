import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import type { Pool } from 'pg';

export const SELLER_LOST_DISPUTE_THRESHOLD = 3;
export const SELLER_DISPUTE_RATE_THRESHOLD = 0.1;
export const SELLER_MIN_ORDERS_FOR_RATE = 10;
export const BUYER_CONTRADICTED_DISPUTE_THRESHOLD = 3;

export interface SellerDisputeMetrics {
  sellerId: string;
  totalOrders: number;
  lostDisputes: number;
  disputeRate: number;
  shouldReview: boolean;
  reasons: readonly string[];
}

export interface BuyerDisputeMetrics {
  buyerKey: string;
  contradictedNotReceived: number;
  shouldBlock: boolean;
}

export class ReviewError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'requirements_not_met',
    message: string,
    readonly status: 400 | 404 | 422,
  ) {
    super(message);
    this.name = 'ReviewError';
  }
}

/** BR-DSP-05: 3 lost disputes, or >10% over more than 10 orders. */
export function evaluateSellerMetrics(input: {
  sellerId: string;
  totalOrders: number;
  lostDisputes: number;
}): SellerDisputeMetrics {
  const disputeRate = input.totalOrders === 0 ? 0 : input.lostDisputes / input.totalOrders;
  const reasons: string[] = [];
  if (input.lostDisputes >= SELLER_LOST_DISPUTE_THRESHOLD) {
    reasons.push(`lost_disputes:${input.lostDisputes}`);
  }
  if (
    input.totalOrders > SELLER_MIN_ORDERS_FOR_RATE &&
    disputeRate > SELLER_DISPUTE_RATE_THRESHOLD
  ) {
    reasons.push(`dispute_rate:${Math.round(disputeRate * 10_000) / 10_000}`);
  }
  return {
    sellerId: input.sellerId,
    totalOrders: input.totalOrders,
    lostDisputes: input.lostDisputes,
    disputeRate: Math.round(disputeRate * 10_000) / 10_000,
    shouldReview: reasons.length > 0,
    reasons,
  };
}

/** BR-DSP-06: 3 "not received" disputes contradicted by delivery evidence. */
export function evaluateBuyerMetrics(input: {
  buyerKey: string;
  contradictedNotReceived: number;
}): BuyerDisputeMetrics {
  return {
    buyerKey: input.buyerKey,
    contradictedNotReceived: input.contradictedNotReceived,
    shouldBlock: input.contradictedNotReceived >= BUYER_CONTRADICTED_DISPUTE_THRESHOLD,
  };
}

/** BR-REP-02: one reputation point per lost dispute, never a KYC limit. */
export function sellerReputationDelta(lostDisputes: number): number {
  return -Math.max(0, lostDisputes);
}

export function sellerReviewExplanation(metrics: SellerDisputeMetrics): string {
  if (!metrics.shouldReview) return 'The seller is within the dispute thresholds.';
  return `Your shop is under review because ${metrics.lostDisputes} dispute(s) were lost and the dispute rate is ${Math.round(
    metrics.disputeRate * 100,
  )}%. Ops will contact you before any restriction.`;
}

export function buyerBlockExplanation(metrics: BuyerDisputeMetrics): string {
  return metrics.shouldBlock
    ? 'We cannot accept further orders from this contact because delivery evidence contradicts repeated "not received" reports.'
    : 'This contact is not blocked.';
}

/**
 * P2-038: turns dispute outcomes into seller review and buyer block decisions.
 * The state lives in `risk.cases`, so Ops sees it in the existing risk queue.
 */
export class DisputeReviewService {
  constructor(
    private readonly pool: Pool,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async sellerMetrics(sellerId: string): Promise<SellerDisputeMetrics> {
    const orders = await this.pool.query(
      `SELECT count(*)::int AS count FROM money.orders WHERE seller_id = $1`,
      [sellerId],
    );
    const lost = await this.pool.query(
      `SELECT count(*)::int AS count
       FROM money.disputes d
       JOIN money.orders o ON o.id = d.order_id
       WHERE o.seller_id = $1
         AND d.status = 'DECIDED'
         AND d.outcome IN ('FULL_REFUND', 'PARTIAL_REFUND')`,
      [sellerId],
    );
    return evaluateSellerMetrics({
      sellerId,
      totalOrders: Number((orders.rows[0] as { count: number }).count),
      lostDisputes: Number((lost.rows[0] as { count: number }).count),
    });
  }

  async startSellerReview(input: {
    sellerId: string;
    traceId?: string | null;
  }): Promise<{ caseId: string; metrics: SellerDisputeMetrics }> {
    const metrics = await this.sellerMetrics(input.sellerId);
    if (!metrics.shouldReview) {
      throw new ReviewError(
        'requirements_not_met',
        'The seller has not reached the review thresholds.',
        422,
      );
    }
    const caseId = randomUUID();
    await this.pool.query(
      `INSERT INTO risk.cases (id, subject_type, subject_id, status, reasons, created_at, updated_at)
       VALUES ($1, 'user', $2, 'OPEN', $3::jsonb, $4, $4)`,
      [caseId, input.sellerId, JSON.stringify(metrics.reasons), this.clock().toISOString()],
    );
    await new AuditLog({
      query: (text, values) => this.pool.query(text, values ? [...values] : undefined),
    }).record({
      actor: { type: 'system' },
      action: 'seller.review.started',
      subject: { type: 'seller', id: input.sellerId },
      outcome: 'success',
      summary: `Seller review: ${metrics.lostDisputes} lost, rate ${metrics.disputeRate}`,
      traceId: input.traceId ?? null,
    });
    return { caseId, metrics };
  }

  async buyerMetrics(buyerKey: string): Promise<BuyerDisputeMetrics> {
    const contradicted = await this.pool.query(
      `SELECT count(*)::int AS count
       FROM money.disputes
       WHERE lower(trim(buyer_contact)) = lower(trim($1))
         AND reason = 'NOT_RECEIVED'
         AND status = 'DECIDED'
         AND outcome = 'RELEASE'`,
      [buyerKey],
    );
    return evaluateBuyerMetrics({
      buyerKey,
      contradictedNotReceived: Number((contradicted.rows[0] as { count: number }).count),
    });
  }

  async blockBuyer(input: {
    buyerKey: string;
    traceId?: string | null;
  }): Promise<{ caseId: string; metrics: BuyerDisputeMetrics }> {
    const key = input.buyerKey.trim();
    if (key.length === 0) {
      throw new ReviewError('validation_failed', 'A buyer contact is required.', 400);
    }
    const metrics = await this.buyerMetrics(key);
    if (!metrics.shouldBlock) {
      throw new ReviewError(
        'requirements_not_met',
        'The buyer has not reached the block threshold.',
        422,
      );
    }
    const caseId = randomUUID();
    await this.pool.query(
      `INSERT INTO risk.cases (id, subject_type, subject_id, status, reasons, created_at, updated_at)
       VALUES ($1, 'user', $2, 'BLOCKED', $3::jsonb, $4, $4)`,
      [
        caseId,
        key,
        JSON.stringify([
          'BR-DSP-06',
          `contradicted_not_received:${metrics.contradictedNotReceived}`,
        ]),
        this.clock().toISOString(),
      ],
    );
    await new AuditLog({
      query: (text, values) => this.pool.query(text, values ? [...values] : undefined),
    }).record({
      actor: { type: 'system' },
      action: 'buyer.blocked',
      subject: { type: 'buyer', id: key },
      outcome: 'success',
      summary: 'Buyer blocked after contradicted not-received disputes',
      traceId: input.traceId ?? null,
    });
    return { caseId, metrics };
  }

  async isBuyerBlocked(buyerKey: string): Promise<boolean> {
    const result = await this.pool.query(
      `SELECT id FROM risk.cases
       WHERE subject_type = 'user' AND subject_id = $1 AND status = 'BLOCKED'
       LIMIT 1`,
      [buyerKey.trim()],
    );
    return Boolean(result.rows[0]);
  }

  async listCases(status?: 'OPEN' | 'BLOCKED'): Promise<
    Array<{
      id: string;
      subjectType: string;
      subjectId: string;
      status: string;
      reasons: readonly string[];
      createdAt: Date;
    }>
  > {
    const result = await this.pool.query(
      `SELECT id, subject_type, subject_id, status, reasons, created_at
       FROM risk.cases
       ${status ? 'WHERE status = $1' : ''}
       ORDER BY created_at DESC
       LIMIT 100`,
      status ? [status] : [],
    );
    return (
      result.rows as Array<{
        id: string;
        subject_type: string;
        subject_id: string;
        status: string;
        reasons: readonly string[];
        created_at: Date;
      }>
    ).map((row) => ({
      id: row.id,
      subjectType: row.subject_type,
      subjectId: row.subject_id,
      status: row.status,
      reasons: row.reasons ?? [],
      createdAt: row.created_at,
    }));
  }
}
