import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgKycDatabase } from '../../src/database.js';
import { KycError, KycService } from '../../src/kyc.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('RIB ownership integration', () => {
  let pool: Pool;
  let service: KycService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    service = new KycService(new PgKycDatabase(pool));
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createSeller(verifiedName: string | null): Promise<string> {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, kyc_level, kyc_verified_name)
       VALUES ($1, $2, 'L1', $3)`,
      [id, phone(), verifiedName],
    );
    return id;
  }

  it('verifies an exact name match and allows a payout', async () => {
    const sellerId = await createSeller('Amel Ben Salah');
    const result = await service.registerPayoutAccount({
      sellerId,
      ribCiphertext: 'ciphertext:test',
      holderName: 'SALAH, Amel',
      traceId: 'trace-rib-1',
    });

    expect(result).toMatchObject({
      decision: 'MATCH',
      status: 'VERIFIED',
      score: 1,
    });
    await expect(service.assertPayoutAllowed(sellerId)).resolves.toBeUndefined();

    const row = await pool.query(
      `SELECT status, name_match_score, ownership_decision
       FROM kyc.payout_accounts WHERE id = $1`,
      [result.payoutAccountId],
    );
    expect(row.rows[0]).toMatchObject({
      status: 'VERIFIED',
      ownership_decision: 'MATCH',
    });

    const audit = await pool.query(
      `SELECT action, outcome, summary FROM audit.entries
       WHERE subject_id = $1`,
      [result.payoutAccountId],
    );
    expect(audit.rows[0]).toMatchObject({
      action: 'kyc.payout_account.checked',
      outcome: 'success',
    });
    expect(audit.rows[0]?.summary).toContain('MATCH');
    expect(audit.rows[0]?.summary).not.toContain('Amel');
  });

  it('holds a near match for review and blocks the payout', async () => {
    const sellerId = await createSeller('Amel Ben Salah');
    const result = await service.registerPayoutAccount({
      sellerId,
      ribCiphertext: 'ciphertext:review',
      holderName: 'Amel Ben Salhi',
    });

    expect(result).toMatchObject({ decision: 'REVIEW', status: 'PENDING' });
    await expect(service.assertPayoutAllowed(sellerId)).rejects.toMatchObject({
      code: 'requirements_not_met',
      status: 422,
      details: { status: 'PENDING' },
    });
  });

  it('rejects a different holder and audits a failure', async () => {
    const sellerId = await createSeller('Amel Ben Salah');
    const result = await service.registerPayoutAccount({
      sellerId,
      ribCiphertext: 'ciphertext:reject',
      holderName: 'Mohamed Trabelsi',
    });

    expect(result).toMatchObject({ decision: 'REJECT', status: 'REJECTED' });
    const audit = await pool.query(`SELECT outcome FROM audit.entries WHERE subject_id = $1`, [
      result.payoutAccountId,
    ]);
    expect(audit.rows[0]).toMatchObject({ outcome: 'failure' });
  });

  it('refuses a payout account before the identity is verified', async () => {
    const sellerId = await createSeller(null);
    await expect(
      service.registerPayoutAccount({
        sellerId,
        ribCiphertext: 'ciphertext:none',
        holderName: 'Amel Ben Salah',
      }),
    ).rejects.toBeInstanceOf(KycError);
  });

  it('blocks a payout when no account has been registered', async () => {
    const sellerId = await createSeller('Amel Ben Salah');
    await expect(service.assertPayoutAllowed(sellerId)).rejects.toMatchObject({
      details: { status: 'MISSING' },
    });
  });
});
