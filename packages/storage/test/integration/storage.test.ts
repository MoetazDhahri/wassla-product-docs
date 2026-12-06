import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DocumentService,
  InMemoryObjectStore,
  PgStorageDatabase,
  SignatureVirusScanner,
  StorageError,
} from '../../src/index.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const NOW = new Date('2026-12-05T10:00:00.000Z');

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('document storage integration', () => {
  let pool: Pool;
  let store: InMemoryObjectStore;
  let service: DocumentService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    store = new InMemoryObjectStore('integration-storage-signing-secret', () => NOW);
    service = new DocumentService(new PgStorageDatabase(pool), store, {
      scanner: new SignatureVirusScanner(),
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

  async function createCase(sellerId: string, status = 'DRAFT'): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO kyc.cases (id, user_id, level, status) VALUES ($1, $2, 'L1', $3)`,
      [id, sellerId, status],
    );
    return id;
  }

  async function storageKeyFor(documentId: string): Promise<string> {
    const result = await pool.query(`SELECT storage_key FROM kyc.documents WHERE id = $1`, [
      documentId,
    ]);
    return (result.rows[0] as { storage_key: string }).storage_key;
  }

  it('stores a private file and only serves it through an expiring signed link', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);
    const uploaded = await service.upload({
      sellerId,
      caseId,
      kind: 'ID_FRONT',
      contentType: 'image/jpeg',
      bytes: JPEG,
      traceId: 'trace-upload-1',
    });

    expect(uploaded).toMatchObject({ scanStatus: 'CLEAN', contentType: 'image/jpeg' });
    expect(uploaded.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect('storageKey' in uploaded).toBe(false);

    const key = await storageKeyFor(uploaded.documentId);
    expect(key).toBe(`kyc/${caseId}/${uploaded.documentId}.jpg`);
    expect(store.hasKey(key)).toBe(true);

    const link = await service.createReadLink({
      documentId: uploaded.documentId,
      actor: { type: 'seller', id: sellerId },
    });
    expect(link.expiresAt.toISOString()).toBe('2026-12-05T10:10:00.000Z');
    await expect(
      store.readSignedUrl(link.url, new Date('2026-12-05T10:09:59.000Z')),
    ).resolves.toMatchObject({ contentType: 'image/jpeg' });
    await expect(
      store.readSignedUrl(link.url, new Date('2026-12-05T10:10:00.000Z')),
    ).rejects.toThrowError(/expired/);
  });

  it('audits every Ops read and refuses another seller or a support role', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);
    const uploaded = await service.upload({
      sellerId,
      caseId,
      kind: 'RIB',
      contentType: 'image/jpeg',
      bytes: JPEG,
    });
    const reviewerId = randomUUID();

    const link = await service.createReadLink({
      documentId: uploaded.documentId,
      actor: { type: 'staff', id: reviewerId, role: 'ops_reviewer' },
      traceId: 'trace-ops-read-1',
    });
    expect(link.url).toContain('signature=');

    const audit = await pool.query(
      `SELECT actor_type, actor_id, action, subject_id, trace_id
       FROM audit.entries
       WHERE subject_id = $1 AND action = 'kyc.document.viewed'`,
      [uploaded.documentId],
    );
    expect(audit.rows[0]).toMatchObject({
      actor_type: 'staff',
      actor_id: reviewerId,
      subject_id: uploaded.documentId,
      trace_id: 'trace-ops-read-1',
    });

    const otherSeller = await createSeller();
    await expect(
      service.createReadLink({
        documentId: uploaded.documentId,
        actor: { type: 'seller', id: otherSeller },
      }),
    ).rejects.toMatchObject({ code: 'not_found', status: 404 });

    await expect(
      service.createReadLink({
        documentId: uploaded.documentId,
        actor: { type: 'staff', id: randomUUID(), role: 'support' },
      }),
    ).rejects.toMatchObject({ code: 'forbidden', status: 403 });
  });

  it('keeps an unscanned upload quarantined until the scanner clears it', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);
    const noScanner = new DocumentService(new PgStorageDatabase(pool), store, {
      clock: () => NOW,
    });

    const uploaded = await noScanner.upload({
      sellerId,
      caseId,
      kind: 'SELFIE',
      contentType: 'image/jpeg',
      bytes: JPEG,
    });
    expect(uploaded.scanStatus).toBe('QUARANTINED');
    expect(uploaded.scannedAt).toBeNull();

    await expect(
      noScanner.createReadLink({
        documentId: uploaded.documentId,
        actor: { type: 'seller', id: sellerId },
      }),
    ).rejects.toMatchObject({ code: 'document_not_clean', status: 409 });

    await noScanner.recordScan({ documentId: uploaded.documentId, verdict: 'CLEAN' });
    await expect(
      noScanner.createReadLink({
        documentId: uploaded.documentId,
        actor: { type: 'seller', id: sellerId },
      }),
    ).resolves.toMatchObject({ expiresInSeconds: 600 });

    await expect(
      noScanner.recordScan({ documentId: uploaded.documentId, verdict: 'CLEAN' }),
    ).rejects.toMatchObject({ code: 'invalid_state', status: 409 });
  });

  it('rejects an infected upload and never serves it', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);
    const infected = new Uint8Array([
      ...JPEG,
      ...new TextEncoder().encode('EICAR-STANDARD-ANTIVIRUS-TEST-FILE'),
    ]);

    const uploaded = await service.upload({
      sellerId,
      caseId,
      kind: 'ID_BACK',
      contentType: 'image/jpeg',
      bytes: infected,
    });
    expect(uploaded.scanStatus).toBe('REJECTED');

    await expect(
      service.createReadLink({
        documentId: uploaded.documentId,
        actor: { type: 'seller', id: sellerId },
      }),
    ).rejects.toMatchObject({ code: 'document_not_clean' });

    const audit = await pool.query(
      `SELECT outcome FROM audit.entries
       WHERE subject_id = $1 AND action = 'kyc.document.scanned'`,
      [uploaded.documentId],
    );
    expect(audit.rows[0]).toMatchObject({ outcome: 'failure' });
  });

  it('refuses a document for another seller, a wrong type or a closed case', async () => {
    const sellerId = await createSeller();
    const caseId = await createCase(sellerId);

    await expect(
      service.upload({
        sellerId: await createSeller(),
        caseId,
        kind: 'ID_FRONT',
        contentType: 'image/jpeg',
        bytes: JPEG,
      }),
    ).rejects.toMatchObject({ code: 'not_found', status: 404 });

    await expect(
      service.upload({
        sellerId,
        caseId,
        kind: 'SELFIE',
        contentType: 'application/pdf',
        bytes: new TextEncoder().encode('%PDF-1.7\n'),
      }),
    ).rejects.toBeInstanceOf(StorageError);

    const closedCaseId = await createCase(sellerId, 'APPROVED');
    await expect(
      service.upload({
        sellerId,
        caseId: closedCaseId,
        kind: 'ID_FRONT',
        contentType: 'image/jpeg',
        bytes: JPEG,
      }),
    ).rejects.toMatchObject({ code: 'invalid_state', status: 409 });
  });
});
