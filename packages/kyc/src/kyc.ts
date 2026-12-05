import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import type { KycDatabase, KycQueryable } from './database.js';

export const KYC_LEVELS = ['L0', 'L1', 'L2', 'L3'] as const;
export type KycLevel = (typeof KYC_LEVELS)[number];

export const DOCUMENT_KINDS = [
  'ID_FRONT',
  'ID_BACK',
  'SELFIE',
  'RIB',
  'COMPANY_DOCUMENT',
  'ACTIVITY_PROOF',
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

export const REQUIRED_L1_DOCUMENTS = [
  'ID_FRONT',
  'ID_BACK',
  'SELFIE',
  'RIB',
] as const satisfies readonly DocumentKind[];

export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CaseStatus = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';

export interface KycLevelConfig {
  perOrderMinor: number;
  monthlyMinor: number;
  currency: 'EUR';
}

/** Mirrors BL00 section D; the catalog remains the source of truth. */
export const KYC_LEVEL_CONFIG: Record<KycLevel, KycLevelConfig> = {
  L0: { perOrderMinor: 0, monthlyMinor: 0, currency: 'EUR' },
  L1: { perOrderMinor: 30_000, monthlyMinor: 100_000, currency: 'EUR' },
  L2: { perOrderMinor: 100_000, monthlyMinor: 500_000, currency: 'EUR' },
  L3: { perOrderMinor: 300_000, monthlyMinor: 2_500_000, currency: 'EUR' },
};

export type KycErrorCode =
  | 'validation_failed'
  | 'not_found'
  | 'document_not_ready'
  | 'invalid_state'
  | 'requirements_not_met';

export class KycError extends Error {
  constructor(
    readonly code: KycErrorCode,
    message: string,
    readonly status: 400 | 404 | 409 | 422,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'KycError';
  }
}

export interface DocumentStatus {
  id: string;
  kind: DocumentKind;
  reviewStatus: ReviewStatus;
  reasonCode: string | null;
  reviewedAt: Date | null;
}

export interface KycStatus {
  level: KycLevel;
  caseId: string | null;
  caseStatus: CaseStatus | null;
  submittedAt: Date | null;
  reasonCode: string | null;
  documents: DocumentStatus[];
  missingDocuments: DocumentKind[];
}

export interface SellerLimits {
  level: KycLevel;
  perOrderMinor: number;
  monthlyMinor: number;
  usedThisMonthMinor: number;
  remainingThisMonthMinor: number;
  currency: 'EUR';
  resetsAt: Date;
}

export interface SubmitCaseResult {
  caseId: string;
  status: CaseStatus;
}

export interface ReviewDocumentInput {
  documentId: string;
  reviewerId: string;
  decision: 'APPROVED' | 'REJECTED';
  reasonCode?: string | null;
  traceId?: string | null;
}

export interface ApproveL1Input {
  caseId: string;
  reviewerId: string;
  traceId?: string | null;
}

export interface ApproveL1Result {
  caseId: string;
  previousLevel: KycLevel;
  level: 'L1';
}

interface CaseRow {
  id: string;
  user_id: string;
  status: CaseStatus;
  submitted_at: Date | null;
  reason_code: string | null;
}

interface DocumentRow {
  id: string;
  kind: DocumentKind;
  review_status: ReviewStatus;
  reason_code: string | null;
  reviewed_at: Date | null;
  scan_status: string;
}

/**
 * P2-013: L0/L1 model. Only an Ops reviewer can approve a document or the case.
 * L1 is granted only when ID front, ID back, selfie and RIB are all APPROVED.
 */
export class KycService {
  constructor(private readonly database: KycDatabase) {}

  async getStatus(userId: string): Promise<KycStatus> {
    const user = await this.database.query(`SELECT kyc_level FROM auth.users WHERE id = $1`, [
      userId,
    ]);
    const level = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
    if (!level) throw new KycError('not_found', 'Seller not found.', 404);

    const caseResult = await this.database.query(
      `SELECT id, status, submitted_at, reason_code
       FROM kyc.cases
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId],
    );
    const row = caseResult.rows[0] as CaseRow | undefined;
    if (!row) {
      return {
        level,
        caseId: null,
        caseStatus: null,
        submittedAt: null,
        reasonCode: null,
        documents: [],
        missingDocuments: [...REQUIRED_L1_DOCUMENTS],
      };
    }

    const documents = await this.database.query(
      `SELECT id, kind, review_status, reason_code, reviewed_at, scan_status
       FROM kyc.documents
       WHERE case_id = $1
       ORDER BY created_at`,
      [row.id],
    );
    const documentRows = documents.rows as DocumentRow[];
    const approved = new Set(
      documentRows
        .filter((document) => document.review_status === 'APPROVED')
        .map((document) => document.kind),
    );
    const missingDocuments = REQUIRED_L1_DOCUMENTS.filter((kind) => !approved.has(kind));

    return {
      level,
      caseId: row.id,
      caseStatus: row.status,
      submittedAt: row.submitted_at,
      reasonCode: row.reason_code,
      documents: documentRows.map((document) => ({
        id: document.id,
        kind: document.kind,
        reviewStatus: document.review_status,
        reasonCode: document.reason_code,
        reviewedAt: document.reviewed_at,
      })),
      missingDocuments,
    };
  }

  /**
   * P2-015/P2-022 read model. Usage is the seller's order volume in the
   * Africa/Tunis calendar month; cancelled and expired orders never counted as
   * received payments.
   */
  async getLimits(userId: string, now: Date = new Date()): Promise<SellerLimits> {
    const user = await this.database.query(`SELECT kyc_level FROM auth.users WHERE id = $1`, [
      userId,
    ]);
    const level = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
    if (!level) throw new KycError('not_found', 'Seller not found.', 404);

    const window = tunisMonthWindow(now);
    const usage = await this.database.query(
      `SELECT COALESCE(SUM(total_minor), 0)::text AS used_this_month_minor
       FROM money.orders
       WHERE seller_id = $1
         AND created_at >= $2
         AND created_at < $3
         AND state NOT IN ('CANCELLED', 'EXPIRED')`,
      [userId, window.start.toISOString(), window.resetsAt.toISOString()],
    );
    const usedThisMonthMinor = minorFromPg(
      (usage.rows[0] as { used_this_month_minor?: unknown } | undefined)?.used_this_month_minor,
    );
    const config = KYC_LEVEL_CONFIG[level];

    return {
      level,
      perOrderMinor: config.perOrderMinor,
      monthlyMinor: config.monthlyMinor,
      usedThisMonthMinor,
      remainingThisMonthMinor: Math.max(0, config.monthlyMinor - usedThisMonthMinor),
      currency: config.currency,
      resetsAt: window.resetsAt,
    };
  }

  async submitCase(userId: string): Promise<SubmitCaseResult> {
    return this.database.transaction(async (tx) => {
      const user = await tx.query(`SELECT id FROM auth.users WHERE id = $1 FOR UPDATE`, [userId]);
      if (!user.rows[0]) {
        throw new KycError('not_found', 'Seller not found.', 404);
      }

      const open = await tx.query(
        `SELECT id FROM kyc.cases
         WHERE user_id = $1 AND status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW')
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [userId],
      );
      const openCase = open.rows[0] as { id: string } | undefined;

      if (openCase) {
        await tx.query(
          `UPDATE kyc.cases
           SET status = 'SUBMITTED', submitted_at = now(), updated_at = now()
           WHERE id = $1`,
          [openCase.id],
        );
        return { caseId: openCase.id, status: 'SUBMITTED' };
      }

      const caseId = randomUUID();
      await tx.query(
        `INSERT INTO kyc.cases (id, user_id, level, status, submitted_at)
         VALUES ($1, $2, 'L1', 'SUBMITTED', now())`,
        [caseId, userId],
      );
      return { caseId, status: 'SUBMITTED' };
    });
  }

  async reviewDocument(input: ReviewDocumentInput): Promise<void> {
    if (input.decision !== 'APPROVED' && input.decision !== 'REJECTED') {
      throw new KycError('validation_failed', 'Unknown review decision.', 400);
    }
    if (input.decision === 'REJECTED' && !input.reasonCode) {
      throw new KycError('validation_failed', 'A rejection reason is required.', 400);
    }

    await this.database.transaction(async (tx) => {
      const result = await tx.query(
        `SELECT id, case_id, scan_status, review_status
         FROM kyc.documents
         WHERE id = $1
         FOR UPDATE`,
        [input.documentId],
      );
      const document = result.rows[0] as
        | { id: string; case_id: string; scan_status: string; review_status: ReviewStatus }
        | undefined;
      if (!document) {
        throw new KycError('not_found', 'Document not found.', 404);
      }
      if (document.scan_status !== 'CLEAN') {
        throw new KycError('document_not_ready', 'The document is still being scanned.', 409);
      }
      if (document.review_status !== 'PENDING') {
        throw new KycError('invalid_state', 'The document was already reviewed.', 409);
      }

      await tx.query(
        `UPDATE kyc.documents
         SET review_status = $2, reason_code = $3, reviewed_by = $4,
             reviewed_at = now()
         WHERE id = $1`,
        [input.documentId, input.decision, input.reasonCode ?? null, input.reviewerId],
      );

      if (input.decision === 'REJECTED') {
        // The case stays OPEN so the seller can read the reason and retry.
        await tx.query(
          `UPDATE kyc.cases
           SET status = 'UNDER_REVIEW', reason_code = $2, updated_at = now()
           WHERE id = $1`,
          [document.case_id, input.reasonCode],
        );
      } else {
        await tx.query(
          `UPDATE kyc.cases
           SET status = 'UNDER_REVIEW', updated_at = now()
           WHERE id = $1 AND status = 'SUBMITTED'`,
          [document.case_id],
        );
      }

      await new AuditLog(tx).record({
        actor: { type: 'staff', id: input.reviewerId },
        action: input.decision === 'APPROVED' ? 'kyc.document.approved' : 'kyc.document.rejected',
        subject: { type: 'kyc_document', id: input.documentId },
        outcome: 'success',
        summary: `Document review: ${input.decision}`,
        traceId: input.traceId ?? null,
      });
    });
  }

  async approveL1(input: ApproveL1Input): Promise<ApproveL1Result> {
    return this.database.transaction(async (tx) => {
      const caseResult = await tx.query(
        `SELECT id, user_id, status, submitted_at, reason_code
         FROM kyc.cases
         WHERE id = $1
         FOR UPDATE`,
        [input.caseId],
      );
      const row = caseResult.rows[0] as CaseRow | undefined;
      if (!row) throw new KycError('not_found', 'KYC case not found.', 404);
      if (row.status === 'APPROVED') {
        throw new KycError('invalid_state', 'The case is already approved.', 409);
      }

      const documents = await tx.query(
        `SELECT kind, review_status
         FROM kyc.documents
         WHERE case_id = $1`,
        [row.id],
      );
      const byKind = new Map(
        (documents.rows as Array<{ kind: DocumentKind; review_status: ReviewStatus }>).map(
          (document) => [document.kind, document.review_status],
        ),
      );
      const missing = REQUIRED_L1_DOCUMENTS.filter((kind) => byKind.get(kind) !== 'APPROVED');
      if (missing.length > 0) {
        throw new KycError(
          'requirements_not_met',
          'All required documents must be approved.',
          422,
          { missingDocuments: missing },
        );
      }

      const user = await tx.query(`SELECT kyc_level FROM auth.users WHERE id = $1 FOR UPDATE`, [
        row.user_id,
      ]);
      const previousLevel =
        (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level ?? 'L0';

      await tx.query(
        `UPDATE kyc.cases
         SET status = 'APPROVED', reviewer_id = $2, reviewed_at = now(),
             reason_code = NULL, updated_at = now()
         WHERE id = $1`,
        [row.id, input.reviewerId],
      );
      await tx.query(`UPDATE auth.users SET kyc_level = 'L1', updated_at = now() WHERE id = $1`, [
        row.user_id,
      ]);

      if (previousLevel !== 'L1') {
        await tx.query(
          `INSERT INTO kyc.level_history
             (id, user_id, from_level, to_level, reviewer_id, reason_code)
           VALUES ($1, $2, $3, 'L1', $4, 'approved')`,
          [randomUUID(), row.user_id, previousLevel, input.reviewerId],
        );
      }

      await new AuditLog(tx).record({
        actor: { type: 'staff', id: input.reviewerId },
        action: 'kyc.case.approved',
        subject: { type: 'kyc_case', id: row.id },
        outcome: 'success',
        summary: `KYC level ${previousLevel} to L1`,
        traceId: input.traceId ?? null,
      });

      return { caseId: row.id, previousLevel, level: 'L1' };
    });
  }
}

function tunisMonthWindow(now: Date): { start: Date; resetsAt: Date } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Tunis',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  if (!Number.isSafeInteger(year) || !Number.isSafeInteger(month)) {
    throw new RangeError('could not resolve the Africa/Tunis calendar month');
  }

  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const start = new Date(`${year}-${padMonth(month)}-01T00:00:00+01:00`);
  const resetsAt = new Date(`${nextYear}-${padMonth(nextMonth)}-01T00:00:00+01:00`);
  return { start, resetsAt };
}

function padMonth(month: number): string {
  return String(month).padStart(2, '0');
}

function minorFromPg(value: unknown): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  throw new RangeError('the monthly limit usage is not a safe integer');
}

export type { KycQueryable };
