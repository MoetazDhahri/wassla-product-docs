import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabasePool } from '../../src/db/client.js';
import { seedDemoData } from '../../src/db/seed.js';
import { appDatabaseUrl, migrationDatabaseUrl } from '../../src/db/urls.js';

const hasDatabase = Boolean(process.env.MIGRATION_DATABASE_URL && process.env.DATABASE_URL);

async function expectInsufficientPrivilege(pool: Pool, sql: string): Promise<void> {
  try {
    await pool.query(sql);
    throw new Error(`Expected the app role to be refused: ${sql}`);
  } catch (error) {
    expect((error as { code?: string }).code).toBe('42501');
  }
}

describe.skipIf(!hasDatabase)('database roles, migrations and seed', () => {
  let adminPool: Pool;
  let appPool: Pool;

  beforeAll(async () => {
    adminPool = createDatabasePool(migrationDatabaseUrl(), {
      applicationName: 'wassla-it-admin',
    });
    appPool = createDatabasePool(appDatabaseUrl(), {
      applicationName: 'wassla-it-app',
    });
    await seedDemoData(adminPool);
  });

  afterAll(async () => {
    await Promise.all([adminPool?.end(), appPool?.end()]);
  });

  it('has one migration table per module plus grants', async () => {
    const { rows } = await adminPool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename LIKE 'migrations_%'
       ORDER BY tablename`,
    );
    const names = rows.map((row) => row.tablename);

    expect(names).toEqual(
      expect.arrayContaining([
        'migrations_platform',
        'migrations_auth',
        'migrations_kyc',
        'migrations_risk',
        'migrations_money',
        'migrations_disputes',
        'migrations_documents',
        'migrations_audit',
        'migrations_ops',
        'migrations_billing',
        'migrations_grants',
      ]),
    );
  });

  it('creates every module schema', async () => {
    const { rows } = await adminPool.query<{ nspname: string }>(
      `SELECT nspname FROM pg_namespace
       WHERE nspname = ANY($1::text[]) ORDER BY nspname`,
      [
        [
          'platform',
          'auth',
          'kyc',
          'risk',
          'money',
          'disputes',
          'documents',
          'audit',
          'ops',
          'billing',
        ],
      ],
    );

    expect(rows.map((row) => row.nspname)).toHaveLength(10);
  });

  it('lets the app role read and write but never alter or drop tables', async () => {
    const { rows } = await appPool.query<{
      can_select: boolean;
      can_truncate: boolean;
    }>(
      `SELECT has_table_privilege(current_user, 'auth.users', 'SELECT') AS can_select,
              has_table_privilege(current_user, 'auth.users', 'TRUNCATE') AS can_truncate`,
    );
    expect(rows[0]?.can_select).toBe(true);
    expect(rows[0]?.can_truncate).toBe(false);

    const schemaRows = await appPool.query<{ can_create: boolean }>(
      `SELECT has_schema_privilege(current_user, 'auth', 'CREATE') AS can_create`,
    );
    expect(schemaRows.rows[0]?.can_create).toBe(false);

    await expectInsufficientPrivilege(appPool, 'CREATE TABLE auth.hacked (id integer)');
    await expectInsufficientPrivilege(appPool, 'ALTER TABLE auth.users ADD COLUMN hacked integer');
    await expectInsufficientPrivilege(appPool, 'DROP TABLE auth.users');
  });

  it('keeps the audit log append-only for the app role', async () => {
    const inserted = await appPool.query<{ id: string }>(
      `INSERT INTO audit.entries (actor_type, action, outcome, summary)
       VALUES ('staff', 'it.audit', 'success', 'integration test')
       RETURNING id`,
    );
    expect(inserted.rows[0]?.id).toBeDefined();

    await expect(
      appPool.query(`UPDATE audit.entries SET summary = 'tampered' WHERE action = 'it.audit'`),
    ).rejects.toThrow(/append-only/i);
    await expect(
      appPool.query(`DELETE FROM audit.entries WHERE action = 'it.audit'`),
    ).rejects.toThrow(/append-only/i);
  });

  it('seeds synthetic demo data idempotently', async () => {
    await seedDemoData(adminPool);
    await seedDemoData(adminPool);

    const users = await adminPool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM auth.users
       WHERE id = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103'`,
    );
    expect(users.rows[0]?.count).toBe(1);

    const runs = await adminPool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM platform.seed_runs WHERE seed_name = 'demo-v1'`,
    );
    expect(runs.rows[0]?.count).toBe(1);

    const audit = await adminPool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM audit.entries
       WHERE action = 'seed.demo' AND subject_id = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103'`,
    );
    expect(audit.rows[0]?.count).toBe(1);

    const staff = await adminPool.query<{ role: string }>(
      `SELECT role FROM ops.staff
       WHERE id IN ('018f0f47-6a1e-7c55-9f31-3f0a4f24a104',
                    '018f0f47-6a1e-7c55-9f31-3f0a4f24a105',
                    '018f0f47-6a1e-7c55-9f31-3f0a4f24a106',
                    '018f0f47-6a1e-7c55-9f31-3f0a4f24a107',
                    '018f0f47-6a1e-7c55-9f31-3f0a4f24a108')
       ORDER BY role`,
    );
    expect(staff.rows.map((row) => row.role)).toEqual([
      'admin',
      'compliance',
      'ops_agent',
      'ops_reviewer',
      'sandbox_operator',
    ]);

    const dispute = await adminPool.query<{ reason: string; status: string }>(
      `SELECT reason, status FROM money.disputes
       WHERE id = '018f0f47-6a1e-7c55-9f31-3f0a4f24a602'`,
    );
    expect(dispute.rows[0]).toMatchObject({ reason: 'NOT_RECEIVED', status: 'OPENED' });
  });
});
