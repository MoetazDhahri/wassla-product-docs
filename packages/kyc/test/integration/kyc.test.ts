import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgKycDatabase } from '../../src/database.js';
import { KycService, REQUIRED_L1_DOCUMENTS, type DocumentKind } from '../../src/kyc.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('KYC integration', () => {
  let pool: Pool;
  let service: KycService;
  const reviewerId = randomUUID();

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    service = new KycService(new PgKycDatabase(pool));
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(level: 'L0' | 'L1' | 'L2' | 'L3' = 'L0'): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, kyc_level)
       VALUES ($1, $2, $3)`,
      [id, phone(), level],
    );
    return id;
  }

  async function createOrder(
    sellerId: string,
    totalMinor: number,
    state: 'RELEASED' | 'CANCELLED',
    createdAt: Date,
  ): Promise<void> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO money.orders
         (id, public_ref, seller_id, state, version, item_title, unit_price_minor,
          quantity, shipping_minor, total_minor, currency, refunded_minor,
          manual_review, risk_verdict, risk_reasons, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 1, 'Limit usage fixture', $5, 1, 0, $5, 'EUR', 0,
               'NONE', 'ALLOW', '[]'::jsonb, $6, $6)`,
      [id, `it-${id}`, sellerId, state, totalMinor, createdAt],
    );
  }

  async function createDocument(
    caseId: string,
    kind: DocumentKind,
    scanStatus = 'CLEAN',
  ): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO kyc.documents
         (id, case_id, kind, storage_key, content_type, byte_size, scan_status)
       VALUES ($1, $2, $3, $4, 'image/jpeg', 1024, $5)`,
      [id, caseId, kind, `test/${id}.jpg`, scanStatus],
    );
    return id;
  }

  it('grants L1 only when all four documents are approved', async () => {
    const sellerId = await createSeller();
    const { caseId } = await service.submitCase(sellerId);
    for (const kind of REQUIRED_L1_DOCUMENTS) {
      const documentId = await createDocument(caseId, kind);
      await service.reviewDocument({
        documentId,
        reviewerId: reviewerId,
        decision: 'APPROVED',
      });
    }

    const result = await service.approveL1({
      caseId,
      reviewerId: reviewerId,
      traceId: 'trace-kyc-1',
    });
    expect(result).toMatchObject({ previousLevel: 'L0', level: 'L1' });

    const status = await service.getStatus(sellerId);
    expect(status.level).toBe('L1');
    expect(status.caseStatus).toBe('APPROVED');
    expect(status.missingDocuments).toEqual([]);

    const history = await pool.query(
      `SELECT from_level, to_level, reviewer_id FROM kyc.level_history WHERE user_id = $1`,
      [sellerId],
    );
    expect(history.rows[0]).toMatchObject({
      from_level: 'L0',
      to_level: 'L1',
      reviewer_id: reviewerId,
    });
  });

  it('keeps the case open and the rejection reason readable', async () => {
    const sellerId = await createSeller();
    const { caseId } = await service.submitCase(sellerId);
    const documentId = await createDocument(caseId, 'SELFIE');
    await service.reviewDocument({
      documentId,
      reviewerId: reviewerId,
      decision: 'REJECTED',
      reasonCode: 'R03_SELFIE_MISMATCH',
    });

    const status = await service.getStatus(sellerId);
    expect(status.level).toBe('L0');
    expect(status.caseStatus).toBe('UNDER_REVIEW');
    expect(status.reasonCode).toBe('R03_SELFIE_MISMATCH');
    expect(status.documents[0]).toMatchObject({
      kind: 'SELFIE',
      reviewStatus: 'REJECTED',
      reasonCode: 'R03_SELFIE_MISMATCH',
    });
  });

  it('refuses approval while a document is missing', async () => {
    const sellerId = await createSeller();
    const { caseId } = await service.submitCase(sellerId);

    await expect(service.approveL1({ caseId, reviewerId: reviewerId })).rejects.toMatchObject({
      code: 'requirements_not_met',
      details: { missingDocuments: REQUIRED_L1_DOCUMENTS },
    });
    const status = await service.getStatus(sellerId);
    expect(status.level).toBe('L0');
  });

  it('refuses a document that is not scanned yet', async () => {
    const sellerId = await createSeller();
    const { caseId } = await service.submitCase(sellerId);
    const documentId = await createDocument(caseId, 'ID_FRONT', 'QUARANTINED');

    await expect(
      service.reviewDocument({
        documentId,
        reviewerId: reviewerId,
        decision: 'APPROVED',
      }),
    ).rejects.toMatchObject({ code: 'document_not_ready' });
  });

  it('reports usage for the Africa/Tunis month and excludes cancelled orders', async () => {
    const sellerId = await createSeller('L1');
    await createOrder(sellerId, 8_000, 'RELEASED', new Date('2026-12-15T10:00:00Z'));
    await createOrder(sellerId, 5_000, 'CANCELLED', new Date('2026-12-16T10:00:00Z'));
    await createOrder(sellerId, 1_000, 'RELEASED', new Date('2026-11-15T10:00:00Z'));

    const limits = await service.getLimits(sellerId, new Date('2026-12-20T12:00:00Z'));

    expect(limits).toMatchObject({
      level: 'L1',
      perOrderMinor: 30_000,
      monthlyMinor: 100_000,
      usedThisMonthMinor: 8_000,
      remainingThisMonthMinor: 92_000,
      currency: 'EUR',
    });
    expect(limits.resetsAt.toISOString()).toBe('2026-12-31T23:00:00.000Z');
  });

  it('upgrades to L2 after the proof is approved and three clean releases exist', async () => {
    const sellerId = await createSeller('L1');
    const { caseId } = await service.submitCase(sellerId);
    const proofId = await createDocument(caseId, 'ACTIVITY_PROOF');
    await service.reviewDocument({
      documentId: proofId,
      reviewerId,
      decision: 'APPROVED',
    });

    for (let index = 0; index < 3; index += 1) {
      await createOrder(sellerId, 8_000, 'RELEASED', new Date('2026-12-15T10:00:00Z'));
    }

    const result = await service.evaluateL2Upgrade({ userId: sellerId, reviewerId });
    expect(result).toEqual({ upgraded: true, level: 'L2', reasons: [] });
    expect(await service.getLevel(sellerId)).toBe('L2');

    const history = await pool.query(
      `SELECT from_level, to_level, reason_code
       FROM kyc.level_history
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [sellerId],
    );
    expect(history.rows[0]).toMatchObject({
      from_level: 'L1',
      to_level: 'L2',
      reason_code: 'activity_proof_and_three_released_orders',
    });
  });

  it('allows an Ops L3 approval and an audited downgrade', async () => {
    const sellerId = await createSeller('L2');
    const { caseId } = await service.submitCase(sellerId, 'L3');
    const companyId = await createDocument(caseId, 'COMPANY_DOCUMENT');
    await service.reviewDocument({
      documentId: companyId,
      reviewerId,
      decision: 'APPROVED',
    });

    await expect(service.approveL3({ userId: sellerId, reviewerId })).resolves.toEqual({
      previousLevel: 'L2',
      level: 'L3',
    });
    expect(await service.getLevel(sellerId)).toBe('L3');

    await expect(
      service.reduceLevel({
        userId: sellerId,
        reviewerId,
        toLevel: 'L2',
        reasonCode: 'risk_review',
      }),
    ).resolves.toEqual({ previousLevel: 'L3', level: 'L2' });
    expect(await service.getLevel(sellerId)).toBe('L2');
  });
});
