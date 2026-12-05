export const DISPUTE_DECISIONS = ['RELEASE', 'FULL_REFUND', 'PARTIAL_REFUND'] as const;
export type DisputeDecision = (typeof DISPUTE_DECISIONS)[number];

export const DISPUTE_DECISION_REASONS = [
  'D01_SELLER_EVIDENCE',
  'D02_BUYER_EVIDENCE',
  'D03_INSUFFICIENT_EVIDENCE',
  'D04_PARTIAL_AGREEMENT',
  'D05_POLICY',
] as const;
export type DisputeDecisionReason = (typeof DISPUTE_DECISION_REASONS)[number];

export const DISPUTE_DECISION_LABELS: Record<DisputeDecisionReason, string> = {
  D01_SELLER_EVIDENCE: 'Seller evidence is sufficient',
  D02_BUYER_EVIDENCE: 'Buyer evidence is sufficient',
  D03_INSUFFICIENT_EVIDENCE: 'Evidence is insufficient',
  D04_PARTIAL_AGREEMENT: 'Partial agreement between the parties',
  D05_POLICY: 'Policy or legal requirement',
};

export type DisputeReason =
  'NOT_RECEIVED' | 'NOT_AS_DESCRIBED' | 'BROKEN' | 'CHANGED_MIND' | 'OTHER';

export interface OpsDisputeEvent {
  id: string;
  type: string;
  fromState: string | null;
  toState: string | null;
  actorType: string;
  occurredAt: Date;
}

export interface OpsDisputeItem {
  id: string;
  orderId: string;
  publicRef: string;
  sellerId: string;
  reason: DisputeReason;
  status: 'OPENED' | 'DECIDED';
  openedAt: Date;
  ageMs: number;
  decisionDeadline: Date;
  overdue: boolean;
  totalMinor: number;
  currency: 'EUR' | 'TND';
  refundAmountMinor: number | null;
}

export interface OpsDisputeDetail extends OpsDisputeItem {
  description: string | null;
  buyerContact: string | null;
  events: OpsDisputeEvent[];
}

export class DisputeOpsError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'invalid_state' | 'forbidden',
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = 'DisputeOpsError';
  }
}
