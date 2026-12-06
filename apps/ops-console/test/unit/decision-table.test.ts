import { describe, expect, it } from 'vitest';
import {
  DISPUTE_DECISION_TABLE,
  isValidDecisionReason,
  proposeDecision,
} from '../../src/disputes/decision-table.js';

describe('dispute decision table', () => {
  it('gives every reason a default outcome and required evidence', () => {
    for (const reason of [
      'NOT_RECEIVED',
      'NOT_AS_DESCRIBED',
      'BROKEN',
      'CHANGED_MIND',
      'OTHER',
    ] as const) {
      const row = DISPUTE_DECISION_TABLE[reason];
      expect(row.defaultOutcome).toBeTruthy();
      expect(row.note.length).toBeGreaterThan(0);
      expect(Array.isArray(row.requiredEvidence)).toBe(true);
    }
  });

  it('proposes the default and reports missing evidence', () => {
    const partial = proposeDecision('NOT_AS_DESCRIBED', ['buyer_photos']);
    expect(partial).toMatchObject({
      defaultOutcome: 'PARTIAL_REFUND',
      missingEvidence: ['listing_description'],
      ready: false,
    });

    expect(proposeDecision('NOT_RECEIVED', ['carrier_tracking', 'delivery_proof'])).toMatchObject({
      defaultOutcome: 'FULL_REFUND',
      ready: true,
      missingEvidence: [],
    });
  });

  it('recognises only the documented decision reason codes', () => {
    expect(isValidDecisionReason('D02_BUYER_EVIDENCE')).toBe(true);
    expect(isValidDecisionReason('D99')).toBe(false);
  });
});
