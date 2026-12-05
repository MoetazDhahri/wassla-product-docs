import { randomInt } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase } from '../../src/database.js';
import { MemoryOtpSender, OtpService } from '../../src/otp.js';
import { StepUpService } from '../../src/step-up.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function uniquePhone(): string {
  return `+2163${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('Step-up integration', () => {
  let pool: Pool;
  let sender: MemoryOtpSender;
  let otp: OtpService;
  let stepUp: StepUpService;

  beforeAll(() => {
    pool = new Pool({ connectionString: databaseUrl });
    sender = new MemoryOtpSender();
    const database = new PgAuthDatabase(pool);
    otp = new OtpService(database, {
      pepper: 'integration-only-otp-pepper-0123456789abcdef',
      sender,
    });
    stepUp = new StepUpService(database, otp);
  });

  afterAll(async () => {
    await pool.end();
  });

  function lastCode(phone: string): string {
    const message = sender.messages.filter((entry) => entry.phoneNumber === phone).at(-1);
    if (!message) throw new Error(`no OTP was sent for ${phone}`);
    return message.code;
  }

  it('issues one purpose-bound proof and writes the audit trail', async () => {
    const phone = uniquePhone();
    const login = await otp.requestOtp({ phoneNumber: phone });
    const user = await otp.verifyOtp({
      challengeId: login.challengeId,
      code: lastCode(phone),
    });
    await pool.query(
      `UPDATE auth.otp_challenges
       SET created_at = now() - interval '2 minutes'
       WHERE phone_e164 = $1`,
      [phone],
    );

    const started = await stepUp.request({
      userId: user.userId,
      phoneNumber: phone,
      action: 'WITHDRAWAL',
      amountMinor: 50_000,
      currency: 'EUR',
    });
    const proof = await stepUp.complete({
      challengeId: started.challengeId,
      code: lastCode(phone),
    });
    expect(proof.userId).toBe(user.userId);

    const consumed = await stepUp.consume({
      proofToken: proof.proofToken,
      action: 'WITHDRAWAL',
      amountMinor: 50_000,
      currency: 'EUR',
    });
    expect(consumed).toMatchObject({
      userId: user.userId,
      action: 'WITHDRAWAL',
      amountMinor: 50_000,
      currency: 'EUR',
    });

    await expect(
      stepUp.consume({
        proofToken: proof.proofToken,
        action: 'WITHDRAWAL',
        amountMinor: 50_000,
        currency: 'EUR',
      }),
    ).rejects.toMatchObject({ code: 'step_up_used' });

    const audit = await pool.query(
      `SELECT action FROM audit.entries
       WHERE subject_id = $1 AND action LIKE 'auth.step_up.%'
       ORDER BY occurred_at, id`,
      [user.userId],
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      'auth.step_up.requested',
      'auth.step_up.issued',
      'auth.step_up.consumed',
      'auth.step_up.consumed',
    ]);
  });
});
