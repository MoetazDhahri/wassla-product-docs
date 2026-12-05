import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '@wassla/audit';
import { PgProfileDatabase } from '../../src/database.js';
import { ProfileService } from '../../src/profile.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2164${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('seller profile integration', () => {
  let pool: Pool;
  let service: ProfileService;
  let audit: AuditLog;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    service = new ProfileService(new PgProfileDatabase(pool));
    audit = new AuditLog(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(
    kycLevel: 'L0' | 'L1' = 'L0',
    verifiedName: string | null = null,
  ): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO auth.users
         (id, phone_e164, display_name, kyc_level, kyc_verified_name)
       VALUES ($1, $2, 'Hamdi', $3, $4)`,
      [id, phone(), kycLevel, verifiedName],
    );
    return id;
  }

  it('returns the documented defaults', async () => {
    const id = await createSeller();
    const profile = await service.getProfile(id);

    expect(profile.displayName).toBe('Hamdi');
    expect(profile.language).toBe('ar-TN');
    expect(profile.currency).toBe('EUR');
    expect(profile.kycLevel).toBe('L0');
    expect(profile.notificationPreferences).toEqual({
      push: true,
      sms: true,
      email: false,
    });
  });

  it('updates fields and writes one audit entry', async () => {
    const id = await createSeller();
    const updated = await service.updateProfile(
      id,
      {
        displayName: 'Hamdi Two',
        activityType: 'clothing',
        governorate: 'Tunis',
        language: 'fr',
        currency: 'TND',
        notificationPreferences: { push: true, sms: false, email: true },
      },
      { traceId: 'trace-profile-1' },
    );

    expect(updated).toMatchObject({
      displayName: 'Hamdi Two',
      activityType: 'clothing',
      governorate: 'Tunis',
      language: 'fr',
      currency: 'TND',
      notificationPreferences: { push: true, sms: false, email: true },
    });

    const rows = await audit.query({
      subjectType: 'seller',
      subjectId: id,
      from: new Date(Date.now() - 60_000),
      to: new Date(Date.now() + 60_000),
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.action).toBe('seller.profile.updated');
    expect(rows[0]?.summary).toContain('displayName');
    expect(rows[0]?.trace_id).toBe('trace-profile-1');
  });

  it('refuses a name change after KYC approval', async () => {
    const id = await createSeller('L1', 'Hamdi');

    await expect(service.updateProfile(id, { displayName: 'New Name' })).rejects.toMatchObject({
      code: 'reverification_required',
      status: 409,
    });

    const other = await service.updateProfile(id, { language: 'en' });
    expect(other.language).toBe('en');
    expect(other.displayName).toBe('Hamdi');
  });

  it('rejects invalid values', async () => {
    const id = await createSeller();
    await expect(service.updateProfile(id, { language: 'de' as never })).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(service.updateProfile(id, { currency: 'USD' as never })).rejects.toMatchObject({
      code: 'validation_failed',
    });
  });
});
