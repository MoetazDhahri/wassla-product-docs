export type RiskVerdict = 'ALLOW' | 'REVIEW' | 'BLOCK';

export interface RiskAssessment {
  readonly verdict: RiskVerdict;
  readonly reasons: readonly string[];
}

export interface RiskAssessor {
  assess(input: { sellerId: string; orderId: string; totalMinor: number }): Promise<RiskAssessment>;
}

/**
 * Fail-closed default: an order without a risk assessor is held for review.
 * The sandbox assessor below is the only one allowed to return ALLOW today.
 */
export class ReviewByDefaultRiskAssessor implements RiskAssessor {
  async assess(): Promise<RiskAssessment> {
    return { verdict: 'REVIEW', reasons: ['risk_assessor_missing'] };
  }
}

export class SandboxRiskAssessor implements RiskAssessor {
  constructor(private readonly reviewThresholdMinor = 100_000) {}

  async assess(input: {
    sellerId: string;
    orderId: string;
    totalMinor: number;
  }): Promise<RiskAssessment> {
    if (input.totalMinor > this.reviewThresholdMinor) {
      return { verdict: 'REVIEW', reasons: ['above_sandbox_threshold'] };
    }
    return { verdict: 'ALLOW', reasons: [] };
  }
}
