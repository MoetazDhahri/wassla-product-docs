import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { KycService } from '@wassla/kyc';
import {
  DocumentService,
  InMemoryObjectStore,
  PgStorageDatabase,
  SignatureVirusScanner,
} from '@wassla/storage';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemorySellerNotifier } from '../../src/kyc/notifier.js';
import { OpsKycService } from '../../src/kyc/service.js';
import { KycReviewError } from '../../src/kyc/types.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

const NOW = new Date('2026-12-05T10:00:00.000Z');
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const REVIEWER_ID = randomUUID();

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Ops KYC review integration', () => {
  let pool: Pool;
  let database: PgStorageDatabase;
  let kyc: KycService;
  let documents: DocumentService;
  let notifier: MemorySellerNotifier;
  let service: OpsKycService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    database = new PgStorageDatabase(pool);
    kyc = new KycService(database);
    const store = new InMemoryObjectStore('integration-storage-signing-secret', () => NOW);
    documents = new DocumentService(database, store, {
      scanner: new SignatureVirusScanner(),
      clock: () => NOW,
    });
    notifier = new MemorySellerNotifier();
    service = new OpsKycService({
      database,
      kyc,
      documents,
      audit: new AuditLog(database),
      notifier,
      clock: () => NOW,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(): Promise<string> {
    const id = randomUUID();
    await pool.query(`INSERT INTO auth.users (id, phone_e164, kyc_level) VALUES ($1, $2, 'L0')`, [
      id,
      phone(),
    ]);
    return id;
  }

  async function createCase(sellerId: string, hoursAgo = 25): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO kyc.cases (id, user_id, level, status, submitted_at)
       VALUES ($1, $2, 'L1', 'SUBMITTED', $3)`,
      [id, sellerId, new Date(NOW.getTime() - hoursAgo * 60 * 60 * 1_000).toISOString()],
    );
    return id;
  }

  async function uploadRequiredDocuments(sellerId: string, caseId: string) {
    const kinds = ['ID_FRONT', 'ID_BACK', 'SELFIE', 'RIB'] as const;
    for (const kind of kinds) {
      await documents.upload({
        sellerId,
        caseId,
        kind,
        contentType: 'image/jpeg',
        bytes: JPEG,
      });
    }
  }

  it('shows the case as overdue and serves documents through signed links', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);
    await uploadRequiredDocuments(sellerId, caseId);

    const queue = await service.list({ now: NOW });
    const row = queue.items.find((item) => item.caseId === caseId);
    expect(row).toMatchObject({ overdue: true, missingCount: 4, documentCount: 4 });

    const detail = await service.getDetail({
      caseId,
      staffId: REVIEWER_ID,
      role: 'ops_reviewer',
      traceId: 'trace-kyc-view-1',
      now: NOW,
    });
    expect(detail?.documents).toHaveLength(4);
    for (const document of detail?.documents ?? []) {
      expect(document.signedUrl?.url).toContain('signature=');
      expect(document.signedUrl?.expiresAt.toISOString()).toBe('2026-12-05T10:10:00.000Z');
    }

    const documentAudit = await pool.query(
      `SELECT count(*)::int AS count FROM audit.entries
       WHERE action = 'kyc.document.viewed' AND subject_id = ANY($1::text[])`,
      [(detail?.documents ?? []).map((document) => document.id)],
    );
    expect(documentAudit.rows[0]?.count).toBe(4);

    const caseAudit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE action = 'ops.kyc.case.viewed' AND subject_id = $1`,
      [caseId],
    );
    expect(caseAudit.rows[0]?.action).toBe('ops.kyc.case.viewed');
  });

  it('approves every document, grants L1, notifies the seller and audits the case', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId, 2);
    await uploadRequiredDocuments(sellerId, caseId);

    const detail = await service.getDetail({
      caseId,
      staffId: REVIEWER_ID,
      role: 'ops_reviewer',
      now: NOW,
    });
    for (const document of detail?.documents ?? []) {
      await service.reviewDocument({
        documentId: document.id,
        reviewerId: REVIEWER_ID,
        decision: 'APPROVED',
        reasonCode: 'A01_ALL_CHECKS_PASSED',
        traceId: 'trace-doc-approve',
      });
    }

    const reviewed = await service.getDetail({
      caseId,
      staffId: REVIEWER_ID,
      role: 'ops_reviewer',
      now: NOW,
    });
    expect(reviewed?.canApprove).toBe(true);
    expect(reviewed?.missingDocuments).toEqual([]);

    await expect(
      service.approveCase({
        caseId,
        reviewerId: REVIEWER_ID,
        reasonCode: 'A01_ALL_CHECKS_PASSED',
        traceId: 'trace-case-approve',
      }),
    ).resolves.toEqual({ level: 'L1' });

    const user = await pool.query(`SELECT kyc_level FROM auth.users WHERE id = $1`, [sellerId]);
    expect(user.rows[0]).toMatchObject({ kyc_level: 'L1' });
    expect(notifier.notifications.at(-1)).toMatchObject({
      sellerId,
      templateKey: 'kyc.approved.seller',
      params: { level: 'L1' },
    });

    const audit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action IN ('kyc.case.approved', 'ops.kyc.case.approved')`,
      [caseId],
    );
    expect(audit.rows.map((row) => row.action).sort()).toEqual([
      'kyc.case.approved',
      'ops.kyc.case.approved',
    ]);
  });

  it('records a readable rejection reason and requires a reason code', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId, 1);
    const uploaded = await documents.upload({
      sellerId,
      caseId,
      kind: 'SELFIE',
      contentType: 'image/jpeg',
      bytes: JPEG,
    });

    await expect(
      service.reviewDocument({
        documentId: uploaded.documentId,
        reviewerId: REVIEWER_ID,
        decision: 'REJECTED',
        reasonCode: '',
      }),
    ).rejects.toBeInstanceOf(KycReviewError);

    await service.reviewDocument({
      documentId: uploaded.documentId,
      reviewerId: REVIEWER_ID,
      decision: 'REJECTED',
      reasonCode: 'R01',
      traceId: 'trace-doc-reject',
    });

    const status = await kyc.getStatus(sellerId);
    expect(status.caseStatus).toBe('UNDER_REVIEW');
    expect(status.reasonCode).toBe('R01');
    expect(status.documents[0]).toMatchObject({
      reviewStatus: 'REJECTED',
      reasonCode: 'R01',
    });

    const audit = await pool.query(
      `SELECT summary FROM audit.entries
       WHERE action = 'ops.kyc.document.reviewed' AND subject_id = $1`,
      [uploaded.documentId],
    );
    expect(audit.rows[0]?.summary).toContain('R01');
  });
});
