import { describe, expect, it } from 'vitest';
import type { AuthDatabase, AuthQueryable } from '../../src/database.js';
import { DeviceBindingService, DeviceError } from '../../src/index.js';

class ScriptedDatabase implements AuthDatabase {
  readonly calls: Array<{ text: string; values: readonly unknown[] | undefined }> = [];
  private readonly responses: Array<{ rows: unknown[] }> = [];

  push(rows: unknown[]): void {
    this.responses.push({ rows });
  }

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    return this.responses.shift() ?? { rows: [] };
  }

  async transaction<T>(work: (tx: AuthQueryable) => Promise<T>): Promise<T> {
    return work(this);
  }
}

const now = new Date('2026-12-05T18:00:00.000Z');
const deviceKey = 'k'.repeat(43);

function service(
  database: ScriptedDatabase,
  keyFactory: () => string = () => deviceKey,
): DeviceBindingService {
  return new DeviceBindingService(database, {
    clock: () => now,
    idFactory: () => 'device-1',
    keyFactory,
  });
}

describe('DeviceBindingService', () => {
  it('binds a device and stores only the key hash', async () => {
    const database = new ScriptedDatabase();
    database.push([{ id: 'device-1', bound_at: now }]);
    const binding = service(database);

    const result = await binding.bind({
      userId: 'seller-1',
      name: 'iPhone',
      platform: 'ios',
    });

    expect(result).toEqual({ deviceId: 'device-1', deviceKey, boundAt: now });
    expect(database.calls[0]?.text).toContain('INSERT INTO auth.devices');
    expect(String(database.calls[0]?.values?.[2])).toMatch(/^[0-9a-f]{64}$/);
    expect(database.calls[0]?.values?.[2]).not.toBe(deviceKey);
  });

  it('verifies an active key and returns its user', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'device-1',
        user_id: 'seller-1',
        name: 'iPhone',
        last_seen_at: now,
      },
    ]);
    const binding = service(database);

    await expect(binding.verify(deviceKey)).resolves.toEqual({
      userId: 'seller-1',
      deviceId: 'device-1',
      name: 'iPhone',
      lastSeenAt: now,
    });
    expect(database.calls[0]?.text).toContain(`status = 'ACTIVE'`);
  });

  it('falls back to OTP when the key is unknown or revoked', async () => {
    const binding = service(new ScriptedDatabase());
    await expect(binding.verify(deviceKey)).rejects.toMatchObject({
      code: 'device_not_found',
      status: 404,
    });
  });

  it('lists devices without exposing key hashes', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'device-1',
        user_id: 'seller-1',
        name: 'iPhone',
        platform: 'ios',
        status: 'ACTIVE',
        bound_at: now,
        last_seen_at: now,
        revoked_at: null,
      },
    ]);
    const binding = service(database);

    const devices = await binding.list('seller-1');
    expect(devices).toEqual([
      {
        id: 'device-1',
        name: 'iPhone',
        platform: 'ios',
        status: 'ACTIVE',
        boundAt: now,
        lastSeenAt: now,
        revokedAt: null,
      },
    ]);
    expect(JSON.stringify(devices)).not.toContain('device_key_hash');
  });

  it('lets a seller revoke their own device', async () => {
    const database = new ScriptedDatabase();
    database.push([{ id: 'device-1', user_id: 'seller-1' }]);
    const binding = service(database);

    await expect(
      binding.revoke({
        userId: 'seller-1',
        deviceId: 'device-1',
        revokedBy: 'seller-1',
        actorType: 'seller',
      }),
    ).resolves.toBeUndefined();
    expect(database.calls[0]?.text).toContain(`status = 'REVOKED'`);
  });

  it('does not leak another seller device', async () => {
    const binding = service(new ScriptedDatabase());
    await expect(
      binding.revoke({
        userId: 'seller-1',
        deviceId: 'device-1',
        revokedBy: 'seller-1',
        actorType: 'seller',
      }),
    ).rejects.toMatchObject({ code: 'device_not_found', status: 404 });
  });

  it('rejects a short device key before writing', async () => {
    const database = new ScriptedDatabase();
    const binding = service(database, () => 'short');
    await expect(binding.bind({ userId: 'seller-1' })).rejects.toBeInstanceOf(DeviceError);
    expect(database.calls).toHaveLength(0);
  });
});
