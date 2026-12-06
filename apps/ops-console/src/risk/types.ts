export const RISK_DECISIONS = ['CLEAR', 'BLOCK'] as const;
export type RiskDecision = (typeof RISK_DECISIONS)[number];

export const RISK_DECISION_REASONS = [
  'K01_FALSE_POSITIVE',
  'K02_CONFIRMED_FRAUD',
  'K03_POLICY',
  'K04_EVIDENCE_MISSING',
] as const;
export type RiskDecisionReason = (typeof RISK_DECISION_REASONS)[number];

export const RISK_DECISION_LABELS: Record<RiskDecisionReason, string> = {
  K01_FALSE_POSITIVE: 'Checked and cleared: false positive',
  K02_CONFIRMED_FRAUD: 'Confirmed fraud or abuse',
  K03_POLICY: 'Policy or legal requirement',
  K04_EVIDENCE_MISSING: 'Evidence is missing',
};

export interface RiskAlert {
  orderId: string;
  publicRef: string;
  sellerId: string;
  totalMinor: number;
  currency: 'EUR' | 'TND';
  reasons: readonly string[];
  updatedAt: Date;
  ageMs: number;
}

export interface RiskEvent {
  type: string;
  actorType: string;
  occurredAt: Date;
}

export interface RiskDetail extends RiskAlert {
  events: readonly RiskEvent[];
}

export class RiskOpsError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'invalid_state' | 'forbidden',
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = 'RiskOpsError';
  }
}
