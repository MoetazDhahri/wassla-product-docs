import type { RiskAssessment, RiskAssessmentInput } from '@wassla/domain';

/** v0 only. The rules engine (P2-033/P2-034) bumps this when it lands. */
export const RISK_RULES_VERSION = 0;

/**
 * P2-015 v0 stub. The signature is frozen so P1 integrates once; every input
 * returns `ALLOW` with no reasons until the rules engine is wired.
 */
export async function assessRisk(input: RiskAssessmentInput): Promise<RiskAssessment> {
  void input;
  return { verdict: 'ALLOW', reasons: [], rulesVersion: RISK_RULES_VERSION };
}

/** Adapter matching the `RiskAssessor` port already used by the money module. */
export class StubRiskAssessor {
  async assess(input: RiskAssessmentInput): Promise<RiskAssessment> {
    return assessRisk(input);
  }
}
