import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OpsSellerService, PgOpsSellerDatabase } from '../../src/index.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Ops seller management integration', () => {
  let pool: Pool;
  let service: OpsSellerService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    const database = new PgOpsSellerDatabase(pool);
    service = new OpsSellerService(database, new AuditLog(database));
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, display_name, kyc_level)
       VALUES ($1, $2, 'Amel Ben Salah', 'L1')`,
      [id, phone()],
    );
    return id;
  }

  async function createStaff(): Promise<string> {
    const id = randomUUID();
    await pool.query(`INSERT INTO ops.staff (id, phone_e164, role) VALUES ($1, $2, 'ops_agent')`, [
      id,
      phone(),
    ]);
    return id;
  }

  it('adds a note, suspends with a reason, restores, and audits every action', async () => {
    const sellerId = await createSeller();
    const staffId = await createStaff();

    await service.addNote({
      sellerId,
      authorId: staffId,
      body: 'Called about the RIB',
      traceId: 'trace-note',
    });
    const withNote = await service.getSeller(sellerId);
    expect(withNote?.notes[0]?.body).toBe('Called about the RIB');
    expect(withNote?.phoneMasked).toContain('••••');

    const suspended = await service.suspend({
      sellerId,
      reviewerId: staffId,
      reason: 'Chargeback investigation',
      traceId: 'trace-suspend',
    });
    expect(suspended.status).toBe('suspended');

    const restored = await service.restore({
      sellerId,
      reviewerId: staffId,
      reason: 'Investigation cleared',
    });
    expect(restored.status).toBe('active');

    const audit = await pool.query(
      `SELECT action, summary FROM audit.entries
       WHERE subject_id = $1 ORDER BY occurred_at`,
      [sellerId],
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      'ops.seller.note.added',
      'ops.seller.suspended',
      'ops.seller.restored',
    ]);
    expect(audit.rows[1]?.summary).toContain('Chargeback investigation');
  });

  it('refuses a blank suspension reason and a redundant state change', async () => {
    const sellerId = await createSeller();
    const staffId = await createStaff();

    await expect(
      service.suspend({ sellerId, reviewerId: staffId, reason: '  ' }),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    await service.suspend({ sellerId, reviewerId: staffId, reason: 'Policy' });
    await expect(
      service.suspend({ sellerId, reviewerId: staffId, reason: 'Policy' }),
    ).rejects.toMatchObject({ code: 'invalid_state' });
  });
});
