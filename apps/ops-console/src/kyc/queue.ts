import { REQUIRED_L1_DOCUMENTS } from '@wassla/kyc';
import {
  KYC_SLA_MS,
  type KycCaseDetail,
  type KycDocumentView,
  type KycQueueItem,
} from './types.js';

export function ageMsAt(submittedAt: Date | null, now: Date): number {
  return submittedAt ? Math.max(0, now.getTime() - submittedAt.getTime()) : 0;
}

export function isOverdue(submittedAt: Date | null, now: Date): boolean {
  return submittedAt !== null && ageMsAt(submittedAt, now) >= KYC_SLA_MS;
}

export function remainingSlaMs(submittedAt: Date | null, now: Date): number | null {
  if (!submittedAt) return null;
  return Math.max(0, KYC_SLA_MS - ageMsAt(submittedAt, now));
}

/** Oldest submitted first; cases without a submission time go last. */
export function sortKycQueue(items: readonly KycQueueItem[]): KycQueueItem[] {
  return [...items].sort((left, right) => {
    if (!left.submittedAt && !right.submittedAt) return left.caseId.localeCompare(right.caseId);
    if (!left.submittedAt) return 1;
    if (!right.submittedAt) return -1;
    return (
      left.submittedAt.getTime() - right.submittedAt.getTime() ||
      left.caseId.localeCompare(right.caseId)
    );
  });
}

export function missingRequiredDocuments(
  documents: readonly KycDocumentView[],
): (typeof REQUIRED_L1_DOCUMENTS)[number][] {
  const approved = new Set(
    documents
      .filter((document) => document.reviewStatus === 'APPROVED')
      .map((document) => document.kind),
  );
  return REQUIRED_L1_DOCUMENTS.filter((kind) => !approved.has(kind));
}

export function canApproveL1(detail: Pick<KycCaseDetail, 'documents'>): boolean {
  return missingRequiredDocuments(detail.documents).length === 0;
}
