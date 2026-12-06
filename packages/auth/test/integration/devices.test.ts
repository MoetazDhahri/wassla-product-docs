import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase } from '../../src/database.js';
import { DeviceBindingService } from '../../src/devices.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function phone(): string {
  return `+2164${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Device binding integration', () => {
  let pool: Pool;
  let devices: DeviceBindingService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    devices = new DeviceBindingService(new PgAuthDatabase(pool));
  });

  afterAll(async () => {
    await pool.end();
  });

  async function createUser(): Promise<string> {
    const id = randomUUID();
    await pool.query(`INSERT INTO auth.users (id, phone_e164) VALUES ($1, $2)`, [id, phone()]);
    return id;
  }

  it('binds, verifies, lists and revokes a device with audit', async () => {
    const userId = await createUser();
    const bound = await devices.bind({ userId, name: 'iPhone', platform: 'ios' });

    const verified = await devices.verify(bound.deviceKey);
    expect(verified).toMatchObject({ userId, deviceId: bound.deviceId, name: 'iPhone' });

    const listed = await devices.list(userId);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: bound.deviceId,
      name: 'iPhone',
      platform: 'ios',
      status: 'ACTIVE',
    });

    await devices.revoke({
      userId,
      deviceId: bound.deviceId,
      revokedBy: userId,
      actorType: 'seller',
    });
    await expect(devices.verify(bound.deviceKey)).rejects.toMatchObject({
      code: 'device_not_found',
    });

    const audit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action LIKE 'auth.device.%'
       ORDER BY occurred_at, id`,
      [bound.deviceId],
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      'auth.device.bound',
      'auth.device.revoked',
    ]);
  });

  it('does not let a seller revoke another seller device', async () => {
    const owner = await createUser();
    const other = await createUser();
    const bound = await devices.bind({ userId: owner });

    await expect(
      devices.revoke({
        userId: other,
        deviceId: bound.deviceId,
        revokedBy: other,
        actorType: 'seller',
      }),
    ).rejects.toMatchObject({ code: 'device_not_found' });
  });
});
