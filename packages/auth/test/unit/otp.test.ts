import { describe, expect, it } from 'vitest';
import { MemoryOtpSender, OtpError, OtpService } from '../../src/otp.js';
import type { AuthDatabase, AuthQueryable } from '../../src/database.js';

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

const pepper = 'test-only-otp-pepper-0123456789abcdef';
const now = new Date('2026-12-05T18:00:00.000Z');

function createService(database: ScriptedDatabase) {
  return new OtpService(database, {
    pepper,
    sender: new MemoryOtpSender(),
    clock: () => now,
    codeGenerator: () => '123456',
  });
}

describe('OtpService request', () => {
  it('creates a six-digit single-use challenge and sends it once', async () => {
    const database = new ScriptedDatabase();
    database.push([]); // latest challenge
    database.push([{ count: 0 }]); // phone count
    database.push([{ count: 0 }]); // daily phone count
    database.push([]); // consume old challenges
    database.push([]); // insert
    const sender = new MemoryOtpSender();
    const service = new OtpService(database, {
      pepper,
      sender,
      clock: () => now,
    });

    const result = await service.requestOtp({ phoneNumber: '+21620000000' });

    expect(result.challengeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(result.expiresAt).toEqual(new Date('2026-12-05T18:05:00.000Z'));
    expect(result.resendAfterSeconds).toBe(60);
    expect(sender.messages).toHaveLength(1);
    expect(sender.messages[0]?.code).toMatch(/^[0-9]{6}$/);
  });

  it('rejects an invalid phone number', async () => {
    const service = createService(new ScriptedDatabase());
    await expect(service.requestOtp({ phoneNumber: '20000000' })).rejects.toMatchObject({
      code: 'validation_failed',
      status: 400,
    });
  });

  it('enforces the resend cooldown', async () => {
    const database = new ScriptedDatabase();
    database.push([{ created_at: new Date(now.getTime() - 30_000), locked_until: null }]);
    const service = createService(database);

    await expect(service.requestOtp({ phoneNumber: '+21620000000' })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
  });

  it('refuses a phone that is locked', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        created_at: new Date(now.getTime() - 3_600_000),
        locked_until: new Date(now.getTime() + 60_000),
      },
    ]);
    const service = createService(database);

    await expect(service.requestOtp({ phoneNumber: '+21620000000' })).rejects.toMatchObject({
      code: 'otp_locked',
      status: 429,
    });
  });

  it('enforces the per-phone hourly request limit', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        created_at: new Date(now.getTime() - 3_600_000),
        locked_until: null,
      },
    ]);
    database.push([{ count: 5 }]);
    const service = createService(database);

    await expect(service.requestOtp({ phoneNumber: '+21620000000' })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
  });

  it('enforces the per-device hourly request limit', async () => {
    const database = new ScriptedDatabase();
    database.push([]);
    database.push([{ count: 0 }]);
    database.push([{ count: 0 }]);
    database.push([{ count: 10 }]);
    const service = createService(database);

    await expect(
      service.requestOtp({
        phoneNumber: '+21620000000',
        deviceId: 'device-1',
      }),
    ).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
  });

  it('enforces the 24-hour phone request limit and alerts', async () => {
    const database = new ScriptedDatabase();
    database.push([{ created_at: new Date(now.getTime() - 3_600_000), locked_until: null }]);
    database.push([{ count: 0 }]);
    database.push([{ count: 20 }]);
    const signals: Array<Record<string, unknown>> = [];
    const service = new OtpService(database, {
      pepper,
      sender: new MemoryOtpSender(),
      clock: () => now,
      alert: (signal) => {
        signals.push(signal as unknown as Record<string, unknown>);
      },
    });

    await expect(service.requestOtp({ phoneNumber: '+21620000000' })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
    expect(signals).toEqual([
      expect.objectContaining({
        kind: 'phone_daily_limit',
        purpose: 'login',
        deviceId: null,
      }),
    ]);
  });

  it('signals a device burst before the hard cap and still sends', async () => {
    const database = new ScriptedDatabase();
    database.push([{ created_at: new Date(now.getTime() - 3_600_000), locked_until: null }]);
    database.push([{ count: 0 }]);
    database.push([{ count: 0 }]);
    database.push([{ count: 5 }]);
    database.push([]); // consume old challenges
    database.push([]); // insert
    const signals: Array<Record<string, unknown>> = [];
    const service = new OtpService(database, {
      pepper,
      sender: new MemoryOtpSender(),
      clock: () => now,
      alert: (signal) => {
        signals.push(signal as unknown as Record<string, unknown>);
      },
    });

    await service.requestOtp({ phoneNumber: '+21620000000', deviceId: 'device-1' });

    expect(signals).toEqual([
      expect.objectContaining({
        kind: 'device_burst',
        purpose: 'login',
        deviceId: 'device-1',
      }),
    ]);
  });
});

describe('OtpService verify', () => {
  it('rejects an unknown challenge without leaking whether it exists', async () => {
    const database = new ScriptedDatabase();
    database.push([]);
    const service = createService(database);

    await expect(
      service.verifyOtp({ challengeId: 'missing', code: '123456' }),
    ).rejects.toMatchObject({ code: 'otp_invalid', status: 422 });
  });

  it('rejects an expired code with a distinct code', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'challenge-1',
        phone_e164: '+21620000000',
        code_hash: '00'.repeat(32),
        attempts: 0,
        expires_at: new Date(now.getTime() - 1_000),
        consumed_at: null,
        locked_until: null,
      },
    ]);
    const service = createService(database);

    await expect(
      service.verifyOtp({ challengeId: 'challenge-1', code: '123456' }),
    ).rejects.toMatchObject({ code: 'otp_expired', status: 422 });
  });

  it('locks the challenge after five wrong attempts', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'challenge-1',
        phone_e164: '+21620000000',
        code_hash: '00'.repeat(32),
        attempts: 4,
        expires_at: new Date(now.getTime() + 60_000),
        consumed_at: null,
        locked_until: null,
      },
    ]);
    database.push([]);
    const service = createService(database);

    await expect(
      service.verifyOtp({ challengeId: 'challenge-1', code: '000000' }),
    ).rejects.toBeInstanceOf(OtpError);
    const update = database.calls[1];
    expect(update?.text).toContain('SET attempts');
    expect(update?.values?.[1]).toBe(5);
    expect(update?.values?.[2]).toBe(new Date(now.getTime() + 15 * 60_000).toISOString());
  });

  it('refuses the sixth attempt as locked', async () => {
    const database = new ScriptedDatabase();
    database.push([
      {
        id: 'challenge-1',
        phone_e164: '+21620000000',
        code_hash: '00'.repeat(32),
        attempts: 5,
        expires_at: new Date(now.getTime() + 60_000),
        consumed_at: null,
        locked_until: new Date(now.getTime() + 60_000),
      },
    ]);
    const service = createService(database);

    await expect(
      service.verifyOtp({ challengeId: 'challenge-1', code: '000000' }),
    ).rejects.toMatchObject({ code: 'otp_locked', status: 429 });
  });
});
