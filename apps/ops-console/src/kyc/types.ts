import type { DocumentKind, KycLevel } from '@wassla/kyc';

export const KYC_SLA_MS = 24 * 60 * 60 * 1_000;

export const KYC_APPROVAL_REASONS = [
  'A01_ALL_CHECKS_PASSED',
  'A02_MANUAL_NAME_MATCH',
  'A03_ADDITIONAL_EVIDENCE_ACCEPTED',
] as const;

export const KYC_REJECTION_REASONS = [
  'R01',
  'R02',
  'R03',
  'R04',
  'R05',
  'R06',
  'R07',
  'R08',
  'R09',
  'R10',
] as const;

export type KycApprovalReason = (typeof KYC_APPROVAL_REASONS)[number];
export type KycRejectionReason = (typeof KYC_REJECTION_REASONS)[number];
export type KycReasonCode = KycApprovalReason | KycRejectionReason;
export type KycDecision = 'APPROVED' | 'REJECTED';

export const KYC_REASON_LABELS: Record<KycReasonCode, string> = {
  A01_ALL_CHECKS_PASSED: 'All checks passed',
  A02_MANUAL_NAME_MATCH: 'Manual name match accepted',
  A03_ADDITIONAL_EVIDENCE_ACCEPTED: 'Additional evidence accepted',
  R01: 'Image unreadable',
  R02: 'ID expired or expiring',
  R03: 'Selfie does not match',
  R04: 'RIB name differs',
  R05: 'Document type not accepted',
  R06: 'Incomplete',
  R07: 'Suspected tampering',
  R08: 'Under age',
  R09: 'Account already exists',
  R10: 'Compliance check',
};

export function reasonCodesFor(decision: KycDecision): readonly KycReasonCode[] {
  return decision === 'APPROVED' ? KYC_APPROVAL_REASONS : KYC_REJECTION_REASONS;
}

export function isReasonForDecision(decision: KycDecision, code: string): code is KycReasonCode {
  return (reasonCodesFor(decision) as readonly string[]).includes(code);
}

export function isApprovalReason(code: string): code is KycApprovalReason {
  return (KYC_APPROVAL_REASONS as readonly string[]).includes(code);
}

export interface KycDocumentView {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  readonly scanStatus: 'QUARANTINED' | 'CLEAN' | 'REJECTED';
  readonly reasonCode: string | null;
  readonly reviewedAt: Date | null;
  /** `null` while quarantined; the URL is a 10-minute signed link (P2-014). */
  readonly signedUrl: { readonly url: string; readonly expiresAt: Date } | null;
}

export type KycCaseStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';

export interface KycQueueItem {
  readonly caseId: string;
  readonly sellerId: string;
  readonly level: KycLevel;
  readonly status: KycCaseStatus;
  readonly submittedAt: Date | null;
  readonly ageMs: number;
  /** Older than the 24-hour Ops target (`BR-KYC-01`). */
  readonly overdue: boolean;
  readonly documentCount: number;
  readonly missingCount: number;
  readonly reasonCode: string | null;
}

export interface KycCaseDetail extends KycQueueItem {
  readonly documents: readonly KycDocumentView[];
  readonly missingDocuments: readonly DocumentKind[];
  readonly canApprove: boolean;
}

export class KycReviewError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'invalid_state' | 'requirements_not_met',
    message: string,
    readonly status: 400 | 404 | 409 | 422,
  ) {
    super(message);
    this.name = 'KycReviewError';
  }
}
