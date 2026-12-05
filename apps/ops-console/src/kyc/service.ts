import type { AuditLog } from '@wassla/audit';
import type { StaffRole } from '@wassla/auth';
import {
  REQUIRED_L1_DOCUMENTS,
  type DocumentKind,
  type KycLevel,
  type KycService,
} from '@wassla/kyc';
import type { DocumentService } from '@wassla/storage';
import type { SellerNotifier } from './notifier.js';
import { isOverdue, missingRequiredDocuments } from './queue.js';
import {
  KYC_REASON_LABELS,
  KycReviewError,
  isReasonForDecision,
  type KycApprovalReason,
  type KycCaseDetail,
  type KycDecision,
  type KycDocumentView,
  type KycQueueItem,
  type KycRejectionReason,
} from './types.js';

export interface OpsKycQueryable {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }>;
}

interface QueueRow {
  readonly case_id: string;
  readonly seller_id: string;
  readonly level: KycLevel;
  readonly status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  readonly submitted_at: Date | null;
  readonly reason_code: string | null;
  readonly document_count: number;
  readonly approved_required_count: number;
}

interface CaseRow {
  readonly case_id: string;
  readonly seller_id: string;
  readonly level: KycLevel;
  readonly status: 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  readonly submitted_at: Date | null;
  readonly reason_code: string | null;
}

interface DocumentRow {
  readonly id: string;
  readonly kind: DocumentKind;
  readonly review_status: 'PENDING' | 'APPROVED' | 'REJECTED';
  readonly scan_status: 'QUARANTINED' | 'CLEAN' | 'REJECTED';
  readonly reason_code: string | null;
  readonly reviewed_at: Date | null;
}

const QUEUE_STATUSES = "('SUBMITTED', 'UNDER_REVIEW')";
const REQUIRED_SQL = REQUIRED_L1_DOCUMENTS.map((kind) => `'${kind}'`).join(', ');

export interface OpsKycServiceOptions {
  readonly database: OpsKycQueryable;
  readonly kyc: KycService;
  readonly documents: DocumentService;
  readonly audit: Pick<AuditLog, 'record'>;
  readonly notifier: SellerNotifier;
  readonly clock?: () => Date;
}

/**
 * P2-019 review flow. Every case/document read is audited, images are served
 * only through `@wassla/storage` signed links, both decisions require a reason
 * code, and an approved L1 notifies the seller.
 */
export class OpsKycService {
  private readonly clock: () => Date;

  constructor(private readonly options: OpsKycServiceOptions) {
    this.clock = options.clock ?? (() => new Date());
  }

  async list(
    input: {
      status?: 'SUBMITTED' | 'UNDER_REVIEW';
      limit?: number;
      offset?: number;
      now?: Date;
    } = {},
  ): Promise<{ items: KycQueueItem[]; total: number }> {
    const now = input.now ?? this.clock();
    const limit = Math.min(Math.max(input.limit ?? 25, 1), 100);
    const offset = Math.max(input.offset ?? 0, 0);
    const values: unknown[] = [];
    let where = `c.status IN ${QUEUE_STATUSES}`;
    if (input.status) {
      values.push(input.status);
      where = `c.status = $${values.length}`;
    }

    const count = await this.options.database.query(
      `SELECT count(*)::int AS count FROM kyc.cases c WHERE ${where}`,
      values,
    );
    const rows = await this.options.database.query(
      `SELECT c.id AS case_id, c.user_id AS seller_id, c.level, c.status,
              c.submitted_at, c.reason_code,
              count(d.id)::int AS document_count,
              count(d.id) FILTER (
                WHERE d.review_status = 'APPROVED' AND d.kind IN (${REQUIRED_SQL})
              )::int AS approved_required_count
       FROM kyc.cases c
       LEFT JOIN kyc.documents d ON d.case_id = c.id
       WHERE ${where}
       GROUP BY c.id, c.user_id, c.level, c.status, c.submitted_at, c.reason_code
       ORDER BY c.submitted_at ASC NULLS LAST, c.id
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset],
    );

    return {
      items: (rows.rows as QueueRow[]).map((row) => this.toQueueItem(row, now)),
      total: Number((count.rows[0] as { count: number }).count),
    };
  }

  async getDetail(input: {
    caseId: string;
    staffId: string;
    role?: StaffRole;
    traceId?: string | null;
    now?: Date;
  }): Promise<KycCaseDetail | null> {
    const now = input.now ?? this.clock();
    const caseResult = await this.options.database.query(
      `SELECT c.id AS case_id, c.user_id AS seller_id, c.level, c.status,
              c.submitted_at, c.reason_code
       FROM kyc.cases c
       WHERE c.id = $1`,
      [input.caseId],
    );
    const row = caseResult.rows[0] as CaseRow | undefined;
    if (!row) return null;

    const documentResult = await this.options.database.query(
      `SELECT id, kind, review_status, scan_status, reason_code, reviewed_at
       FROM kyc.documents
       WHERE case_id = $1
       ORDER BY created_at`,
      [input.caseId],
    );

    const documents: KycDocumentView[] = [];
    for (const document of documentResult.rows as DocumentRow[]) {
      let signedUrl: KycDocumentView['signedUrl'] = null;
      if (document.scan_status === 'CLEAN') {
        const link = await this.options.documents.createReadLink({
          documentId: document.id,
          actor: { type: 'staff', id: input.staffId, role: input.role ?? 'ops_reviewer' },
          traceId: input.traceId ?? null,
        });
        signedUrl = { url: link.url, expiresAt: link.expiresAt };
      }
      documents.push({
        id: document.id,
        kind: document.kind,
        reviewStatus: document.review_status,
        scanStatus: document.scan_status,
        reasonCode: document.reason_code,
        reviewedAt: document.reviewed_at,
        signedUrl,
      });
    }

    const missing = missingRequiredDocuments(documents);
    await this.options.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.kyc.case.viewed',
      subject: { type: 'kyc_case', id: row.case_id },
      outcome: 'success',
      summary: `Viewed KYC case at ${row.level}`,
      traceId: input.traceId ?? null,
    });

    return {
      ...this.toQueueItem(
        {
          case_id: row.case_id,
          seller_id: row.seller_id,
          level: row.level,
          status: row.status,
          submitted_at: row.submitted_at,
          reason_code: row.reason_code,
          document_count: documents.length,
          approved_required_count: REQUIRED_L1_DOCUMENTS.length - missing.length,
        },
        now,
      ),
      documents,
      missingDocuments: missing,
      canApprove: missing.length === 0,
    };
  }

  async reviewDocument(input: {
    documentId: string;
    reviewerId: string;
    decision: KycDecision;
    reasonCode: string;
    traceId?: string | null;
  }): Promise<void> {
    if (!isReasonForDecision(input.decision, input.reasonCode)) {
      throw new KycReviewError(
        'validation_failed',
        'A reason code for this decision is required.',
        400,
      );
    }

    await this.options.kyc.reviewDocument({
      documentId: input.documentId,
      reviewerId: input.reviewerId,
      decision: input.decision,
      reasonCode: input.reasonCode,
      traceId: input.traceId ?? null,
    });

    await this.options.audit.record({
      actor: { type: 'staff', id: input.reviewerId },
      action: 'ops.kyc.document.reviewed',
      subject: { type: 'kyc_document', id: input.documentId },
      outcome: 'success',
      summary: `${input.decision} (${input.reasonCode}: ${KYC_REASON_LABELS[input.reasonCode]})`,
      traceId: input.traceId ?? null,
    });
  }

  async approveCase(input: {
    caseId: string;
    reviewerId: string;
    reasonCode: KycApprovalReason;
    traceId?: string | null;
  }): Promise<{ level: 'L1' }> {
    if (!isReasonForDecision('APPROVED', input.reasonCode)) {
      throw new KycReviewError('validation_failed', 'An approval reason is required.', 400);
    }

    const caseResult = await this.options.database.query(
      `SELECT id AS case_id, user_id AS seller_id, status
       FROM kyc.cases WHERE id = $1`,
      [input.caseId],
    );
    const row = caseResult.rows[0] as
      { case_id: string; seller_id: string; status: string } | undefined;
    if (!row) throw new KycReviewError('not_found', 'The KYC case was not found.', 404);
    if (row.status === 'APPROVED') {
      throw new KycReviewError('invalid_state', 'The case is already approved.', 409);
    }

    await this.options.kyc.approveL1({
      caseId: input.caseId,
      reviewerId: input.reviewerId,
      traceId: input.traceId ?? null,
    });

    await this.options.notifier.notify({
      sellerId: row.seller_id,
      templateKey: 'kyc.approved.seller',
      params: { level: 'L1' },
    });
    await this.options.audit.record({
      actor: { type: 'staff', id: input.reviewerId },
      action: 'ops.kyc.case.approved',
      subject: { type: 'kyc_case', id: input.caseId },
      outcome: 'success',
      summary: `Approved L1 (${input.reasonCode})`,
      traceId: input.traceId ?? null,
    });

    return { level: 'L1' };
  }

  private toQueueItem(row: QueueRow, now: Date): KycQueueItem {
    const ageMs = row.submitted_at ? Math.max(0, now.getTime() - row.submitted_at.getTime()) : 0;
    return {
      caseId: row.case_id,
      sellerId: row.seller_id,
      level: row.level,
      status: row.status,
      submittedAt: row.submitted_at,
      ageMs,
      overdue: isOverdue(row.submitted_at, now),
      documentCount: row.document_count,
      missingCount: Math.max(0, REQUIRED_L1_DOCUMENTS.length - row.approved_required_count),
      reasonCode: row.reason_code,
    };
  }
}

export type { KycRejectionReason };
