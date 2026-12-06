import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import type { KycDatabase, KycQueryable } from './database.js';
import { checkRibOwnership, type RibOwnershipDecision } from './rib.js';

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

export const REQUIRED_L2_DOCUMENTS = ['ACTIVITY_PROOF'] as const satisfies readonly DocumentKind[];
export const REQUIRED_L3_DOCUMENTS = [
  'COMPANY_DOCUMENT',
] as const satisfies readonly DocumentKind[];

/** BR-KYC-03: three released orders with no dispute. */
export const L2_MIN_RELEASED_ORDERS = 3;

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

/**
 * BR-KYC-03. The automatic L2 gate has exactly three conditions: the seller is
 * L1, Ops approved the proof of activity, and at least three released orders
 * have no dispute. The decision is pure so every missing condition is testable.
 */
export function evaluateL2Conditions(input: L2ConditionInput): L2ConditionResult {
  const reasons: L2BlockReason[] = [];
  if (input.level !== 'L1') reasons.push('level_not_l1');
  if (!input.activityProofApproved) reasons.push('activity_proof_missing');
  if (input.releasedOrdersWithoutDispute < L2_MIN_RELEASED_ORDERS) {
    reasons.push('released_orders_insufficient');
  }
  return { eligible: reasons.length === 0, reasons };
}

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

export interface RegisterPayoutAccountInput {
  sellerId: string;
  /** Encrypted before storage (P2-026); this service never sees the raw RIB. */
  ribCiphertext: string;
  holderName: string;
  traceId?: string | null;
}

export interface RegisterPayoutAccountResult {
  payoutAccountId: string;
  decision: RibOwnershipDecision;
  status: 'VERIFIED' | 'PENDING' | 'REJECTED';
  score: number;
}

export type L2BlockReason =
  'level_not_l1' | 'activity_proof_missing' | 'released_orders_insufficient';

export interface L2ConditionInput {
  level: KycLevel;
  activityProofApproved: boolean;
  releasedOrdersWithoutDispute: number;
}

export interface L2ConditionResult {
  eligible: boolean;
  reasons: readonly L2BlockReason[];
}

export interface EvaluateL2UpgradeInput {
  userId: string;
  reviewerId: string;
  traceId?: string | null;
}

export interface L2UpgradeResult {
  upgraded: boolean;
  level: KycLevel;
  reasons: readonly L2BlockReason[];
}

export interface ApproveL3Input {
  userId: string;
  reviewerId: string;
  traceId?: string | null;
}

export interface LevelChangeResult {
  previousLevel: KycLevel;
  level: KycLevel;
}

export interface ReduceLevelInput {
  userId: string;
  reviewerId: string;
  toLevel: KycLevel;
  reasonCode: string;
  traceId?: string | null;
}

interface CaseRow {
  id: string;
  user_id: string;
  level: KycLevel;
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
      `SELECT id, user_id, level, status, submitted_at, reason_code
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
    const missingDocuments = requiredDocumentsFor(row.level).filter((kind) => !approved.has(kind));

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
         AND state NOT IN ('CREATED', 'AWAITING_PAYMENT', 'CANCELLED', 'EXPIRED')`,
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

  async submitCase(
    userId: string,
    level: Exclude<KycLevel, 'L0'> = 'L1',
  ): Promise<SubmitCaseResult> {
    if (level !== 'L1' && level !== 'L2' && level !== 'L3') {
      throw new KycError('validation_failed', 'Unknown KYC level.', 400);
    }

    return this.database.transaction(async (tx) => {
      const user = await tx.query(`SELECT id FROM auth.users WHERE id = $1 FOR UPDATE`, [userId]);
      if (!user.rows[0]) {
        throw new KycError('not_found', 'Seller not found.', 404);
      }

      const open = await tx.query(
        `SELECT id FROM kyc.cases
         WHERE user_id = $1 AND level = $2
           AND status IN ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW')
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [userId, level],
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
         VALUES ($1, $2, $3, 'SUBMITTED', now())`,
        [caseId, userId, level],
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
        `SELECT d.id, d.case_id, d.kind, d.scan_status, d.review_status, c.user_id
         FROM kyc.documents d
         JOIN kyc.cases c ON c.id = d.case_id
         WHERE d.id = $1
         FOR UPDATE OF d`,
        [input.documentId],
      );
      const document = result.rows[0] as
        | {
            id: string;
            case_id: string;
            kind: DocumentKind;
            scan_status: string;
            review_status: ReviewStatus;
            user_id: string;
          }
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

      if (input.decision === 'APPROVED' && document.kind === 'ACTIVITY_PROOF') {
        await this.evaluateL2UpgradeInTransaction(tx, {
          userId: document.user_id,
          reviewerId: input.reviewerId,
          traceId: input.traceId ?? null,
        });
      }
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

  /**
   * P2-021: compare the RIB holder with the KYC-verified name before the
   * account can receive a payout (BR-KYC-02, BR-KYC-07). The score and the
   * decision are stored; the names and the RIB are never written to the audit
   * summary.
   */
  async registerPayoutAccount(
    input: RegisterPayoutAccountInput,
  ): Promise<RegisterPayoutAccountResult> {
    const user = await this.database.query(
      `SELECT kyc_verified_name FROM auth.users WHERE id = $1`,
      [input.sellerId],
    );
    const row = user.rows[0] as { kyc_verified_name: string | null } | undefined;
    if (!row) throw new KycError('not_found', 'Seller not found.', 404);
    if (!row.kyc_verified_name) {
      throw new KycError(
        'requirements_not_met',
        'Identity must be verified before a bank account can be added.',
        422,
      );
    }

    const check = checkRibOwnership({
      verifiedName: row.kyc_verified_name,
      ribHolderName: input.holderName,
    });
    const status =
      check.decision === 'MATCH'
        ? 'VERIFIED'
        : check.decision === 'REVIEW'
          ? 'PENDING'
          : 'REJECTED';
    const payoutAccountId = randomUUID();

    await this.database.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO kyc.payout_accounts
           (id, user_id, rib_ciphertext, holder_name, status, name_match_score,
            ownership_decision, checked_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
        [
          payoutAccountId,
          input.sellerId,
          input.ribCiphertext,
          input.holderName,
          status,
          check.score,
          check.decision,
        ],
      );

      await new AuditLog(tx).record({
        actor: { type: 'seller', id: input.sellerId },
        action: 'kyc.payout_account.checked',
        subject: { type: 'payout_account', id: payoutAccountId },
        outcome: check.decision === 'REJECT' ? 'failure' : 'success',
        summary: `RIB ownership ${check.decision} (${check.score})`,
        traceId: input.traceId ?? null,
      });
    });

    return { payoutAccountId, decision: check.decision, status, score: check.score };
  }

  /** A payout is allowed only when the latest RIB is VERIFIED. */
  async assertPayoutAllowed(sellerId: string): Promise<void> {
    const result = await this.database.query(
      `SELECT status FROM kyc.payout_accounts
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [sellerId],
    );
    const status = (result.rows[0] as { status: string } | undefined)?.status;
    if (status !== 'VERIFIED') {
      throw new KycError(
        'requirements_not_met',
        "The payout account must be verified in the seller's own name.",
        422,
        { status: status ?? 'MISSING' },
      );
    }
  }

  async getLevel(userId: string): Promise<KycLevel> {
    const user = await this.database.query(`SELECT kyc_level FROM auth.users WHERE id = $1`, [
      userId,
    ]);
    const level = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
    if (!level) throw new KycError('not_found', 'Seller not found.', 404);
    return level;
  }

  /** P2-025: suspension blocks new links but not open orders. */
  async getSellerStatus(sellerId: string): Promise<'active' | 'suspended' | 'closed'> {
    const result = await this.database.query(`SELECT status FROM auth.users WHERE id = $1`, [
      sellerId,
    ]);
    const status = (result.rows[0] as { status: string } | undefined)?.status;
    if (status !== 'active' && status !== 'suspended' && status !== 'closed') {
      throw new KycError('not_found', 'Seller not found.', 404);
    }
    return status;
  }

  /** Safe to call after every release; it upgrades only when all L2 rules hold. */
  async evaluateL2Upgrade(input: EvaluateL2UpgradeInput): Promise<L2UpgradeResult> {
    return this.database.transaction((tx) => this.evaluateL2UpgradeInTransaction(tx, input));
  }

  async approveL3(input: ApproveL3Input): Promise<LevelChangeResult> {
    return this.database.transaction(async (tx) => {
      const user = await tx.query(`SELECT kyc_level FROM auth.users WHERE id = $1 FOR UPDATE`, [
        input.userId,
      ]);
      const previousLevel = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
      if (!previousLevel) throw new KycError('not_found', 'Seller not found.', 404);
      if (previousLevel !== 'L2') {
        throw new KycError('requirements_not_met', 'L2 is required before L3.', 422, {
          currentLevel: previousLevel,
          requiredLevel: 'L2',
        });
      }

      const documents = await tx.query(
        `SELECT 1
         FROM kyc.documents d
         JOIN kyc.cases c ON c.id = d.case_id
         WHERE c.user_id = $1
           AND d.kind = 'COMPANY_DOCUMENT'
           AND d.review_status = 'APPROVED'
           AND d.scan_status = 'CLEAN'
         LIMIT 1`,
        [input.userId],
      );
      if (documents.rows.length === 0) {
        throw new KycError(
          'requirements_not_met',
          'A company or tax document must be approved.',
          422,
          { missingDocuments: REQUIRED_L3_DOCUMENTS },
        );
      }

      await this.changeLevel(tx, {
        userId: input.userId,
        reviewerId: input.reviewerId,
        previousLevel,
        level: 'L3',
        reasonCode: 'company_document_approved',
        traceId: input.traceId ?? null,
      });
      return { previousLevel, level: 'L3' };
    });
  }

  async reduceLevel(input: ReduceLevelInput): Promise<LevelChangeResult> {
    const reasonCode = input.reasonCode.trim();
    if (reasonCode.length === 0) {
      throw new KycError('validation_failed', 'A downgrade reason is required.', 400);
    }
    if (!KYC_LEVELS.includes(input.toLevel)) {
      throw new KycError('validation_failed', 'Unknown KYC level.', 400);
    }

    return this.database.transaction(async (tx) => {
      const user = await tx.query(`SELECT kyc_level FROM auth.users WHERE id = $1 FOR UPDATE`, [
        input.userId,
      ]);
      const previousLevel = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
      if (!previousLevel) throw new KycError('not_found', 'Seller not found.', 404);
      if (KYC_LEVELS.indexOf(input.toLevel) >= KYC_LEVELS.indexOf(previousLevel)) {
        throw new KycError('validation_failed', 'A downgrade must move to a lower KYC level.', 400);
      }

      await this.changeLevel(tx, {
        userId: input.userId,
        reviewerId: input.reviewerId,
        previousLevel,
        level: input.toLevel,
        reasonCode,
        traceId: input.traceId ?? null,
      });
      return { previousLevel, level: input.toLevel };
    });
  }

  private async evaluateL2UpgradeInTransaction(
    tx: KycQueryable,
    input: EvaluateL2UpgradeInput,
  ): Promise<L2UpgradeResult> {
    const user = await tx.query(`SELECT kyc_level FROM auth.users WHERE id = $1 FOR UPDATE`, [
      input.userId,
    ]);
    const level = (user.rows[0] as { kyc_level: KycLevel } | undefined)?.kyc_level;
    if (!level) throw new KycError('not_found', 'Seller not found.', 404);

    const proof = await tx.query(
      `SELECT 1
       FROM kyc.documents d
       JOIN kyc.cases c ON c.id = d.case_id
       WHERE c.user_id = $1
         AND d.kind = 'ACTIVITY_PROOF'
         AND d.review_status = 'APPROVED'
         AND d.scan_status = 'CLEAN'
       LIMIT 1`,
      [input.userId],
    );
    const orders = await tx.query(
      `SELECT COUNT(*)::int AS count
       FROM money.orders o
       WHERE o.seller_id = $1
         AND o.state = 'RELEASED'
         AND NOT EXISTS (SELECT 1 FROM disputes.disputes d WHERE d.order_id = o.id)`,
      [input.userId],
    );
    const releasedOrdersWithoutDispute = Number(
      (orders.rows[0] as { count?: unknown } | undefined)?.count ?? 0,
    );
    const verdict = evaluateL2Conditions({
      level,
      activityProofApproved: proof.rows.length > 0,
      releasedOrdersWithoutDispute,
    });
    if (!verdict.eligible) {
      return { upgraded: false, level, reasons: verdict.reasons };
    }

    await this.changeLevel(tx, {
      userId: input.userId,
      reviewerId: input.reviewerId,
      previousLevel: level,
      level: 'L2',
      reasonCode: 'activity_proof_and_three_released_orders',
      traceId: input.traceId ?? null,
    });
    return { upgraded: true, level: 'L2', reasons: [] };
  }

  private async changeLevel(
    tx: KycQueryable,
    input: {
      userId: string;
      reviewerId: string;
      previousLevel: KycLevel;
      level: KycLevel;
      reasonCode: string;
      traceId: string | null;
    },
  ): Promise<void> {
    await tx.query(`UPDATE auth.users SET kyc_level = $2, updated_at = now() WHERE id = $1`, [
      input.userId,
      input.level,
    ]);
    await tx.query(
      `INSERT INTO kyc.level_history
         (id, user_id, from_level, to_level, reviewer_id, reason_code)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        randomUUID(),
        input.userId,
        input.previousLevel,
        input.level,
        input.reviewerId,
        input.reasonCode,
      ],
    );
    await new AuditLog(tx).record({
      actor: { type: 'staff', id: input.reviewerId },
      action:
        KYC_LEVELS.indexOf(input.level) > KYC_LEVELS.indexOf(input.previousLevel)
          ? 'kyc.level.upgraded'
          : 'kyc.level.reduced',
      subject: { type: 'seller', id: input.userId },
      outcome: 'success',
      summary: `KYC level ${input.previousLevel} to ${input.level}: ${input.reasonCode}`,
      traceId: input.traceId,
    });
  }
}

function requiredDocumentsFor(level: KycLevel): readonly DocumentKind[] {
  if (level === 'L1') return REQUIRED_L1_DOCUMENTS;
  if (level === 'L2') return REQUIRED_L2_DOCUMENTS;
  if (level === 'L3') return REQUIRED_L3_DOCUMENTS;
  return [];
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
