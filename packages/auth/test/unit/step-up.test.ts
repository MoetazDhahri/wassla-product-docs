import { describe, expect, it } from 'vitest';
import type { AuthDatabase, AuthQueryable } from '../../src/database.js';
import { StepUpError, StepUpService, type StepUpOtpPort } from '../../src/index.js';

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

function otp(verification: { userId: string } = { userId: 'seller-1' }): StepUpOtpPort {
  return {
    requestOtp: async () => ({
      challengeId: 'challenge-1',
      expiresAt: new Date('2026-12-05T18:05:00.000Z'),
    }),
    verifyOtp: async () => verification,
  };
}

function service(database: ScriptedDatabase, port: StepUpOtpPort = otp()): StepUpService {
  return new StepUpService(database, port, {
    clock: () => now,
    idFactory: () => 'step-up-1',
  });
}

function issuedRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'step-up-1',
    user_id: 'seller-1',
    challenge_id: 'challenge-1',
    action: 'WITHDRAWAL',
    amount_minor: '8000',
    currency: 'EUR',
    biometric_required: false,
    biometric_verified: false,
    status: 'ISSUED',
    proof_hash: 'hash',
    expires_at: new Date('2026-12-05T18:05:00.000Z'),
    ...overrides,
  };
}

describe('StepUpService', () => {
  it('requests a purpose-bound OTP and stores the pending action', async () => {
    const database = new ScriptedDatabase();
    database.push([]); // insert pending
    const stepUp = service(database);

    const result = await stepUp.request({
      userId: 'seller-1',
      phoneNumber: '+21620000000',
      action: 'WITHDRAWAL',
      amountMinor: 8_000,
      currency: 'EUR',
    });

    expect(result).toEqual({
      challengeId: 'challenge-1',
      expiresAt: new Date('2026-12-05T18:05:00.000Z'),
      action: 'WITHDRAWAL',
      amountMinor: 8_000,
      currency: 'EUR',
    });
    expect(database.calls[0]?.text).toContain('INSERT INTO auth.step_up_requests');
    expect(database.calls[0]?.values).toContain('WITHDRAWAL');
    expect(database.calls[0]?.values).toContain(8_000);
  });

  it('issues a five-minute proof after the OTP and biometric checks pass', async () => {
    const database = new ScriptedDatabase();
    database.push([
      issuedRow({
        status: 'PENDING',
        biometric_required: true,
        proof_hash: null,
        expires_at: null,
      }),
    ]);
    database.push([]); // update issued
    const stepUp = service(database);

    const result = await stepUp.complete({
      challengeId: 'challenge-1',
      code: '123456',
      biometricVerified: true,
    });

    expect(result).toMatchObject({
      userId: 'seller-1',
      action: 'WITHDRAWAL',
      amountMinor: 8_000,
      currency: 'EUR',
      expiresAt: new Date('2026-12-05T18:05:00.000Z'),
    });
    expect(result.proofToken.length).toBeGreaterThanOrEqual(32);
  });

  it('refuses a step-up that needs biometrics without the check', async () => {
    const database = new ScriptedDatabase();
    database.push([
      issuedRow({
        status: 'PENDING',
        biometric_required: true,
        proof_hash: null,
        expires_at: null,
      }),
    ]);
    const stepUp = service(database);

    await expect(
      stepUp.complete({ challengeId: 'challenge-1', code: '123456' }),
    ).rejects.toMatchObject({ code: 'biometric_required', status: 422 });
  });

  it('consumes a matching proof exactly once', async () => {
    const database = new ScriptedDatabase();
    database.push([issuedRow()]);
    database.push([]); // consume
    const stepUp = service(database);

    const consumed = await stepUp.consume({
      proofToken: 'x'.repeat(43),
      action: 'WITHDRAWAL',
      amountMinor: 8_000,
      currency: 'EUR',
    });

    expect(consumed).toEqual({
      userId: 'seller-1',
      action: 'WITHDRAWAL',
      amountMinor: 8_000,
      currency: 'EUR',
      consumedAt: now,
    });
  });

  it('refuses a reused proof', async () => {
    const database = new ScriptedDatabase();
    database.push([issuedRow({ status: 'CONSUMED' })]);
    const stepUp = service(database);

    await expect(
      stepUp.consume({
        proofToken: 'x'.repeat(43),
        action: 'WITHDRAWAL',
        amountMinor: 8_000,
        currency: 'EUR',
      }),
    ).rejects.toMatchObject({ code: 'step_up_used', status: 409 });
  });

  it('refuses an expired proof', async () => {
    const database = new ScriptedDatabase();
    database.push([issuedRow({ expires_at: new Date('2026-12-05T17:59:00.000Z') })]);
    const stepUp = service(database);

    await expect(
      stepUp.consume({
        proofToken: 'x'.repeat(43),
        action: 'WITHDRAWAL',
        amountMinor: 8_000,
        currency: 'EUR',
      }),
    ).rejects.toMatchObject({ code: 'step_up_expired', status: 422 });
  });

  it('refuses a proof bound to another amount', async () => {
    const database = new ScriptedDatabase();
    database.push([issuedRow()]);
    const stepUp = service(database);

    await expect(
      stepUp.consume({
        proofToken: 'x'.repeat(43),
        action: 'WITHDRAWAL',
        amountMinor: 9_000,
        currency: 'EUR',
      }),
    ).rejects.toMatchObject({ code: 'step_up_mismatch', status: 422 });
  });

  it('rejects a non-integer amount at request time', async () => {
    const stepUp = service(new ScriptedDatabase());
    await expect(
      stepUp.request({
        userId: 'seller-1',
        phoneNumber: '+21620000000',
        action: 'WITHDRAWAL',
        amountMinor: 10.5,
        currency: 'EUR',
      }),
    ).rejects.toBeInstanceOf(StepUpError);
  });
});
