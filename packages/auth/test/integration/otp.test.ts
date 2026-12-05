import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase } from '../../src/database.js';
import { MemoryOtpSender, OtpError, OtpService } from '../../src/otp.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function uniquePhone(): string {
  return `+2162${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('OTP integration', () => {
  let pool: Pool;
  let sender: MemoryOtpSender;
  let service: OtpService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    sender = new MemoryOtpSender();
    service = new OtpService(new PgAuthDatabase(pool), {
      pepper: 'integration-only-otp-pepper-0123456789abcdef',
      sender,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  function lastCode(phone: string): string {
    const message = sender.messages.filter((entry) => entry.phoneNumber === phone).at(-1);
    if (!message) throw new Error(`no OTP was sent for ${phone}`);
    return message.code;
  }

  it('creates an L0 user on first verification and refuses replay', async () => {
    const phone = uniquePhone();
    const requested = await service.requestOtp({ phoneNumber: phone });
    const code = lastCode(phone);

    const verified = await service.verifyOtp({
      challengeId: requested.challengeId,
      code,
    });
    expect(verified.kycLevel).toBe('L0');
    expect(verified.isNewUser).toBe(true);

    const stored = await pool.query(`SELECT kyc_level FROM auth.users WHERE phone_e164 = $1`, [
      phone,
    ]);
    expect(stored.rows[0]?.kyc_level).toBe('L0');

    await expect(
      service.verifyOtp({ challengeId: requested.challengeId, code }),
    ).rejects.toMatchObject({ code: 'otp_invalid' });
  });

  it('logs an existing user back in without changing the level', async () => {
    const phone = uniquePhone();
    const first = await service.requestOtp({ phoneNumber: phone });
    await service.verifyOtp({
      challengeId: first.challengeId,
      code: lastCode(phone),
    });
    await pool.query(
      `UPDATE auth.otp_challenges
       SET created_at = now() - interval '2 minutes'
       WHERE phone_e164 = $1`,
      [phone],
    );

    const second = await service.requestOtp({ phoneNumber: phone });
    const verified = await service.verifyOtp({
      challengeId: second.challengeId,
      code: lastCode(phone),
    });
    expect(verified.isNewUser).toBe(false);
    expect(verified.kycLevel).toBe('L0');
  });

  it('locks after five wrong codes and refuses the sixth', async () => {
    const phone = uniquePhone();
    const requested = await service.requestOtp({ phoneNumber: phone });
    const correct = lastCode(phone);
    const wrong = correct === '000000' ? '111111' : '000000';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(
        service.verifyOtp({ challengeId: requested.challengeId, code: wrong }),
      ).rejects.toBeInstanceOf(OtpError);
    }

    await expect(
      service.verifyOtp({ challengeId: requested.challengeId, code: wrong }),
    ).rejects.toMatchObject({ code: 'otp_locked', status: 429 });

    const stored = await pool.query(
      `SELECT attempts, locked_until FROM auth.otp_challenges WHERE id = $1`,
      [requested.challengeId],
    );
    expect(stored.rows[0]?.attempts).toBe(5);
    expect(stored.rows[0]?.locked_until).toBeTruthy();
  });

  it('refuses an expired code with the expired code', async () => {
    const phone = uniquePhone();
    const requested = await service.requestOtp({ phoneNumber: phone });
    const code = lastCode(phone);
    await pool.query(
      `UPDATE auth.otp_challenges
       SET expires_at = now() - interval '1 second'
       WHERE id = $1`,
      [requested.challengeId],
    );

    await expect(
      service.verifyOtp({ challengeId: requested.challengeId, code }),
    ).rejects.toMatchObject({ code: 'otp_expired', status: 422 });
  });

  it('enforces the 60-second resend cooldown', async () => {
    const phone = uniquePhone();
    await service.requestOtp({ phoneNumber: phone });

    await expect(service.requestOtp({ phoneNumber: phone })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
  });

  it('enforces the per-phone hourly request limit', async () => {
    const phone = uniquePhone();
    for (let index = 0; index < 5; index += 1) {
      await pool.query(
        `INSERT INTO auth.otp_challenges
           (id, phone_e164, code_hash, expires_at, purpose, created_at)
         VALUES ($1, $2, 'x', now() + interval '5 minutes', 'login', now() - interval '2 minutes')`,
        [randomUUID(), phone],
      );
    }

    await expect(service.requestOtp({ phoneNumber: phone })).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
    });
  });

  it('enforces the per-device hourly request limit', async () => {
    const deviceId = `device-${randomUUID()}`;
    for (let index = 0; index < 10; index += 1) {
      await pool.query(
        `INSERT INTO auth.otp_challenges
           (id, phone_e164, code_hash, expires_at, device_id, purpose, created_at)
         VALUES ($1, $2, 'x', now() + interval '5 minutes', $3, 'login', now() - interval '30 minutes')`,
        [randomUUID(), uniquePhone(), deviceId],
      );
    }

    await expect(
      service.requestOtp({ phoneNumber: uniquePhone(), deviceId }),
    ).rejects.toMatchObject({ code: 'rate_limited', status: 429 });
  });
});
