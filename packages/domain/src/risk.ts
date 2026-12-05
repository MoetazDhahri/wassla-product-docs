import type { LimitCurrency, LimitLevel } from './limits.ts';

export const RISK_VERDICTS = ['ALLOW', 'REVIEW', 'BLOCK'] as const;
export type RiskVerdict = (typeof RISK_VERDICTS)[number];

export interface RiskAssessmentInput {
  readonly sellerId: string;
  readonly orderId: string;
  readonly totalMinor: number;
  readonly currency?: LimitCurrency;
  readonly level?: LimitLevel;
}

export interface RiskAssessment {
  readonly verdict: RiskVerdict;
  readonly reasons: readonly string[];
  /** 0 for the v0 stub; bumped when the rules engine lands. */
  readonly rulesVersion: number;
}
