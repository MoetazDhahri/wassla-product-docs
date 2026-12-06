import { randomInt, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase } from '../../src/database.js';
import { AccountError, BusinessAccountService } from '../../src/members.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2165${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('business account members integration', () => {
  let pool: Pool;
  let service: BusinessAccountService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    const database = new PgAuthDatabase(pool);
    service = new BusinessAccountService(database, new AuditLog(database));
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createUser(): Promise<{ id: string; phone: string }> {
    const id = randomUUID();
    const value = phone();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, display_name, kyc_level)
       VALUES ($1, $2, 'Member', 'L1')`,
      [id, value],
    );
    return { id, phone: value };
  }

  it('invites three roles, enforces their actions and audits changes', async () => {
    const owner = await createUser();
    const operator = await createUser();
    const viewer = await createUser();

    const invitedOperator = await service.invite({
      sellerId: owner.id,
      actorId: owner.id,
      phone: operator.phone,
      role: 'operator',
      traceId: 'trace-invite',
    });
    expect(invitedOperator.role).toBe('operator');
    await service.invite({
      sellerId: owner.id,
      actorId: owner.id,
      phone: viewer.phone,
      role: 'viewer',
    });

    await expect(
      service.assertCan({ sellerId: owner.id, userId: operator.id, action: 'create_link' }),
    ).resolves.toBe('operator');
    await expect(
      service.assertCan({ sellerId: owner.id, userId: viewer.id, action: 'create_link' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.assertCan({ sellerId: owner.id, userId: operator.id, action: 'withdraw' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      service.assertCan({ sellerId: owner.id, userId: owner.id, action: 'withdraw' }),
    ).resolves.toBe('owner');

    const members = await service.list(owner.id);
    expect(members.map((member) => member.role).sort()).toEqual(['operator', 'viewer']);

    await service.changeRole({
      sellerId: owner.id,
      actorId: owner.id,
      memberId: invitedOperator.id,
      role: 'viewer',
    });
    await expect(
      service.assertCan({ sellerId: owner.id, userId: operator.id, action: 'create_link' }),
    ).rejects.toMatchObject({ code: 'forbidden' });

    await service.remove({
      sellerId: owner.id,
      actorId: owner.id,
      memberId: invitedOperator.id,
    });
    await expect(service.roleFor(owner.id, operator.id)).resolves.toBeNull();

    const audit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action LIKE 'account.member.%'`,
      [owner.id],
    );
    expect(audit.rows.map((row) => row.action).sort()).toEqual([
      'account.member.invited',
      'account.member.invited',
      'account.member.removed',
      'account.member.role_changed',
    ]);
  });

  it('refuses member management from a non-owner and an unknown phone', async () => {
    const owner = await createUser();
    const operator = await createUser();
    await service.invite({
      sellerId: owner.id,
      actorId: owner.id,
      phone: operator.phone,
      role: 'operator',
    });

    await expect(
      service.invite({
        sellerId: owner.id,
        actorId: operator.id,
        phone: phone(),
        role: 'viewer',
      }),
    ).rejects.toBeInstanceOf(AccountError);

    await expect(
      service.invite({
        sellerId: owner.id,
        actorId: owner.id,
        phone: phone(),
        role: 'viewer',
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
