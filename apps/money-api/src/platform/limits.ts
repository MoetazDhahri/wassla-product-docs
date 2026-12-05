import type { Db } from '../db/database.js';
import type { Clock } from './clock.js';

export type KycLevel = 'L0' | 'L1' | 'L2' | 'L3';

export interface LimitDecision {
  readonly allowed: boolean;
  readonly reason: 'level' | 'per_order' | 'monthly';
  readonly message: string;
}

export interface LimitChecker {
  checkLink(sellerId: string, totalMinor: number): LimitDecision;
  checkCheckout(sellerId: string, totalMinor: number): LimitDecision;
}

/**
 * Sandbox implementation of P2's `checkLimits` (BR-KYC-04). P2 replaces this
 * class with the real KYC service; orders only see this interface.
 */
export const LEVEL_LIMITS: Record<
  KycLevel,
  { perOrderMinor: number; monthlyMinor: number }
> = {
  L0: { perOrderMinor: 0, monthlyMinor: 0 },
  L1: { perOrderMinor: 30_000, monthlyMinor: 100_000 },
  L2: { perOrderMinor: 100_000, monthlyMinor: 500_000 },
  L3: { perOrderMinor: 300_000, monthlyMinor: 2_500_000 },
};

const ACTIVE_STATES =
  "'AWAITING_PAYMENT','PAID_HELD','SHIPPED','DELIVERED_PENDING','DISPUTED','CONFIRMED','RELEASED'";

export class SandboxLimitService implements LimitChecker {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  checkLink(sellerId: string, totalMinor: number): LimitDecision {
    const level = this.level(sellerId);
    const limits = LEVEL_LIMITS[level];
    if (level === 'L0') {
      return {
        allowed: false,
        reason: 'level',
        message: 'The seller cannot receive payments yet.',
      };
    }
    if (totalMinor > limits.perOrderMinor) {
      return {
        allowed: false,
        reason: 'per_order',
        message: 'The total is above the seller per-order limit.',
      };
    }
    return { allowed: true, reason: 'level', message: '' };
  }

  checkCheckout(sellerId: string, totalMinor: number): LimitDecision {
    const link = this.checkLink(sellerId, totalMinor);
    if (!link.allowed) return link;
    const level = this.level(sellerId);
    const month = this.clock.now().toISOString().slice(0, 7);
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(total_minor), 0) AS total
           FROM orders
          WHERE seller_id = ? AND currency = 'EUR'
            AND created_at LIKE ?
            AND state IN (${ACTIVE_STATES})`,
      )
      .get(sellerId, `${month}%`) as { total: number };
    if (row.total + totalMinor > LEVEL_LIMITS[level].monthlyMinor) {
      return {
        allowed: false,
        reason: 'monthly',
        message: 'The seller monthly receiving limit would be exceeded.',
      };
    }
    return { allowed: true, reason: 'monthly', message: '' };
  }

  level(sellerId: string): KycLevel {
    const row = this.db
      .prepare('SELECT kyc_level FROM seller_settings WHERE seller_id = ?')
      .get(sellerId) as { kyc_level: KycLevel } | undefined;
    return row?.kyc_level ?? 'L1';
  }
}
