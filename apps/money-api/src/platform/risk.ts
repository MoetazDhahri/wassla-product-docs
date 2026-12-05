import type { Db } from '../db/database.js';
import type { KycLevel } from './limits.js';

export type RiskVerdict = 'ALLOW' | 'REVIEW' | 'BLOCK';

export interface RiskAssessment {
  readonly verdict: RiskVerdict;
  readonly reasons: readonly string[];
}

export interface RiskAssessor {
  assess(input: {
    sellerId: string;
    totalMinor: number;
    orderId: string;
  }): RiskAssessment;
}

/** Sandbox implementation of P2's `assessRisk`. */
export class SandboxRiskAssessor implements RiskAssessor {
  constructor(private readonly db: Db) {}

  assess(input: {
    sellerId: string;
    totalMinor: number;
    orderId: string;
  }): RiskAssessment {
    const level = this.level(input.sellerId);
    if (level === 'L0') {
      return { verdict: 'BLOCK', reasons: ['level_l0'] };
    }
    if (input.totalMinor >= 100_000) {
      return { verdict: 'REVIEW', reasons: ['amount_threshold'] };
    }
    return { verdict: 'ALLOW', reasons: [] };
  }

  private level(sellerId: string): KycLevel {
    const row = this.db
      .prepare('SELECT kyc_level FROM seller_settings WHERE seller_id = ?')
      .get(sellerId) as { kyc_level: KycLevel } | undefined;
    return row?.kyc_level ?? 'L1';
  }
}
