import type { DisputeDecision, DisputeDecisionReason, DisputeReason } from './types.js';

export interface DecisionTableRow {
  readonly defaultOutcome: DisputeDecision;
  readonly requiredEvidence: readonly string[];
  readonly note: string;
}

/**
 * BL06 section E: the default outcome and the evidence an Ops reviewer must
 * look at for each buyer reason. Ops can still choose a different outcome, but
 * the default and the missing evidence are shown on the decision screen.
 */
export const DISPUTE_DECISION_TABLE: Record<DisputeReason, DecisionTableRow> = {
  NOT_RECEIVED: {
    defaultOutcome: 'FULL_REFUND',
    requiredEvidence: ['carrier_tracking', 'delivery_proof'],
    note: 'Refund unless the carrier proof shows delivery to the buyer.',
  },
  NOT_AS_DESCRIBED: {
    defaultOutcome: 'PARTIAL_REFUND',
    requiredEvidence: ['buyer_photos', 'listing_description'],
    note: 'Compare the listing with the photos; release when the gap is minor.',
  },
  BROKEN: {
    defaultOutcome: 'FULL_REFUND',
    requiredEvidence: ['buyer_photos', 'packaging_photos'],
    note: 'Refund unless the packaging shows the item left intact.',
  },
  CHANGED_MIND: {
    defaultOutcome: 'RELEASE',
    requiredEvidence: ['return_condition'],
    note: 'Release by default; the seller may accept a return in writing.',
  },
  OTHER: {
    defaultOutcome: 'RELEASE',
    requiredEvidence: ['buyer_note', 'seller_note'],
    note: 'Read both notes before choosing an outcome.',
  },
};

export interface DecisionProposal {
  readonly defaultOutcome: DisputeDecision;
  readonly requiredEvidence: readonly string[];
  readonly missingEvidence: readonly string[];
  readonly ready: boolean;
  readonly note: string;
}

export function proposeDecision(
  reason: DisputeReason,
  providedEvidence: readonly string[] = [],
): DecisionProposal {
  const row = DISPUTE_DECISION_TABLE[reason];
  const provided = new Set(providedEvidence);
  const missingEvidence = row.requiredEvidence.filter((item) => !provided.has(item));
  return {
    defaultOutcome: row.defaultOutcome,
    requiredEvidence: row.requiredEvidence,
    missingEvidence,
    ready: missingEvidence.length === 0,
    note: row.note,
  };
}

export function isValidDecisionReason(code: string): code is DisputeDecisionReason {
  return [
    'D01_SELLER_EVIDENCE',
    'D02_BUYER_EVIDENCE',
    'D03_INSUFFICIENT_EVIDENCE',
    'D04_PARTIAL_AGREEMENT',
    'D05_POLICY',
  ].includes(code);
}
