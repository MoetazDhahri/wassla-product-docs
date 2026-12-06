import { describe, expect, it } from 'vitest';
import {
  KYC_SLA_MS,
  ageMsAt,
  canApproveL1,
  isOverdue,
  missingRequiredDocuments,
  sortKycQueue,
  type KycDocumentView,
  type KycQueueItem,
} from '../../src/index.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');

function item(caseId: string, submittedAt: Date | null): KycQueueItem {
  return {
    caseId,
    sellerId: `seller-${caseId}`,
    level: 'L1',
    status: 'SUBMITTED',
    submittedAt,
    ageMs: ageMsAt(submittedAt, NOW),
    overdue: isOverdue(submittedAt, NOW),
    documentCount: 4,
    missingCount: 4,
    reasonCode: null,
  };
}

function document(kind: KycDocumentView['kind'], approved: boolean): KycDocumentView {
  return {
    id: `doc-${kind}`,
    kind,
    reviewStatus: approved ? 'APPROVED' : 'PENDING',
    scanStatus: 'CLEAN',
    reasonCode: null,
    reviewedAt: null,
    signedUrl: null,
  };
}

describe('KYC queue age and SLA', () => {
  it('marks a case overdue at exactly 24 hours', () => {
    const submittedAt = new Date(NOW.getTime() - KYC_SLA_MS);
    expect(isOverdue(submittedAt, NOW)).toBe(true);
    expect(isOverdue(new Date(NOW.getTime() - KYC_SLA_MS + 1), NOW)).toBe(false);
    expect(isOverdue(null, NOW)).toBe(false);
  });

  it('sorts the oldest submitted case first and nulls last', () => {
    const queue = [
      item('new', new Date(NOW.getTime() - 60_000)),
      item('none', null),
      item('old', new Date(NOW.getTime() - 25 * 60 * 60_000)),
    ];
    expect(sortKycQueue(queue).map((row) => row.caseId)).toEqual(['old', 'new', 'none']);
  });

  it('computes the missing required documents and the approval gate', () => {
    const docs = [document('ID_FRONT', true), document('ID_BACK', true), document('SELFIE', true)];
    expect(missingRequiredDocuments(docs)).toEqual(['RIB']);
    expect(canApproveL1({ documents: docs })).toBe(false);
    expect(canApproveL1({ documents: [...docs, document('RIB', true)] })).toBe(true);
  });
});
