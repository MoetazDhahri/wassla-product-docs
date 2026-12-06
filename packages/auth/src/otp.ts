import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { AuthDatabase, AuthQueryable } from './database.js';

export const OTP_PURPOSES = ['login', 'step_up', 'consent', 'payout', 'card_secret'] as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[number];
export type KycLevel = 'L0' | 'L1' | 'L2' | 'L3';

export interface OtpPolicy {
  codeLength: number;
  ttlSeconds: number;
  maxAttempts: number;
  lockSeconds: number;
  resendCooldownSeconds: number;
  maxRequestsPerPhonePerHour: number;
  maxRequestsPerPhonePer24Hours: number;
  maxRequestsPerDevicePerHour: number;
  /** A lower device count that triggers an abuse signal, before the hard cap. */
  deviceBurstThreshold: number;
}

export const DEFAULT_OTP_POLICY: OtpPolicy = {
  codeLength: 6,
  ttlSeconds: 5 * 60,
  maxAttempts: 5,
  lockSeconds: 15 * 60,
  resendCooldownSeconds: 60,
  maxRequestsPerPhonePerHour: 5,
  maxRequestsPerPhonePer24Hours: 20,
  maxRequestsPerDevicePerHour: 10,
  deviceBurstThreshold: 5,
};

export type OtpAbuseSignalKind =
  'phone_hourly_limit' | 'phone_daily_limit' | 'device_burst' | 'device_hourly_limit';

export interface OtpAbuseSignal {
  kind: OtpAbuseSignalKind;
  phoneHash: string;
  deviceId: string | null;
  purpose: OtpPurpose;
  occurredAt: Date;
}

export type OtpAbuseAlert = (signal: OtpAbuseSignal) => void | Promise<void>;

export interface OtpMessage {
  phoneNumber: string;
  code: string;
  purpose: OtpPurpose;
}

export interface OtpSender {
  send(message: OtpMessage): Promise<void>;
}

/** Test/local sink. Never use it to send a real OTP. */
export class MemoryOtpSender implements OtpSender {
  readonly messages: OtpMessage[] = [];

  async send(message: OtpMessage): Promise<void> {
    this.messages.push(message);
  }
}

export type OtpErrorCode =
  'validation_failed' | 'rate_limited' | 'otp_locked' | 'otp_invalid' | 'otp_expired';

export class OtpError extends Error {
  constructor(
    readonly code: OtpErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'OtpError';
  }
}

export interface RequestOtpInput {
  phoneNumber: string;
  deviceId?: string | null;
  purpose?: OtpPurpose;
  occurredAt?: Date;
}

export interface RequestOtpResult {
  challengeId: string;
  expiresAt: Date;
  resendAfterSeconds: number;
}

export interface VerifyOtpInput {
  challengeId: string;
  code: string;
  occurredAt?: Date;
}

export interface VerifyOtpResult {
  userId: string;
  kycLevel: KycLevel;
  isNewUser: boolean;
}

export interface OtpServiceOptions {
  pepper: string;
  sender: OtpSender;
  policy?: Partial<OtpPolicy>;
  clock?: () => Date;
  codeGenerator?: () => string;
  /** Optional abuse signal sink; failures never change the auth decision. */
  alert?: OtpAbuseAlert;
}

interface ChallengeRow {
  id: string;
  phone_e164: string;
  code_hash: string;
  attempts: number;
  expires_at: Date;
  consumed_at: Date | null;
  locked_until: Date | null;
}

const PHONE_PATTERN = /^\+[1-9][0-9]{7,14}$/;
const CODE_PATTERN = /^[0-9]{6}$/;

/**
 * P2-009: phone OTP sign-up/login. Codes are 6 digits, single use, valid five
 * minutes, hashed with a server-side pepper and locked after five failures.
 */
export class OtpService {
  private readonly policy: OtpPolicy;
  private readonly clock: () => Date;
  private readonly codeGenerator: () => string;

  constructor(
    private readonly database: AuthDatabase,
    private readonly options: OtpServiceOptions,
  ) {
    if (options.pepper.length < 32) {
      throw new Error('OTP pepper must be at least 32 characters');
    }
    this.policy = { ...DEFAULT_OTP_POLICY, ...options.policy };
    this.clock = options.clock ?? (() => new Date());
    this.codeGenerator =
      options.codeGenerator ??
      (() =>
        String(randomInt(0, 10 ** this.policy.codeLength)).padStart(this.policy.codeLength, '0'));
  }

  async requestOtp(input: RequestOtpInput): Promise<RequestOtpResult> {
    validatePhone(input.phoneNumber);
    const purpose = input.purpose ?? 'login';
    validatePurpose(purpose);
    const now = input.occurredAt ?? this.clock();
    const oneHourAgo = new Date(now.getTime() - 3_600_000);
    const oneDayAgo = new Date(now.getTime() - 86_400_000);
    const challengeId = randomUUID();
    const code = this.codeGenerator();
    if (!CODE_PATTERN.test(code)) {
      throw new Error('OTP generator must return six digits');
    }
    const codeHash = hashOtp(this.options.pepper, challengeId, code);
    const expiresAt = new Date(now.getTime() + this.policy.ttlSeconds * 1_000);

    await this.database.transaction(async (tx) => {
      const latest = await tx.query(
        `SELECT created_at, locked_until
         FROM auth.otp_challenges
         WHERE phone_e164 = $1 AND purpose = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [input.phoneNumber, purpose],
      );
      const latestRow = latest.rows[0] as
        { created_at: Date; locked_until: Date | null } | undefined;

      if (latestRow?.locked_until && new Date(latestRow.locked_until) > now) {
        throw new OtpError('otp_locked', 'Too many attempts. Try again later.', 429);
      }

      if (
        latestRow &&
        new Date(latestRow.created_at).getTime() >
          now.getTime() - this.policy.resendCooldownSeconds * 1_000
      ) {
        throw new OtpError('rate_limited', 'Wait before requesting another code.', 429);
      }

      const phoneCount = await countRequests(
        tx,
        'phone_e164',
        input.phoneNumber,
        purpose,
        oneHourAgo,
      );
      if (phoneCount >= this.policy.maxRequestsPerPhonePerHour) {
        await this.signalAbuse('phone_hourly_limit', input, purpose, now);
        throw new OtpError('rate_limited', 'Too many codes requested. Try again later.', 429);
      }

      const phoneDailyCount = await countRequests(
        tx,
        'phone_e164',
        input.phoneNumber,
        purpose,
        oneDayAgo,
      );
      if (phoneDailyCount >= this.policy.maxRequestsPerPhonePer24Hours) {
        await this.signalAbuse('phone_daily_limit', input, purpose, now);
        throw new OtpError('rate_limited', 'Too many codes requested. Try again later.', 429);
      }

      if (input.deviceId) {
        const deviceCount = await countRequests(
          tx,
          'device_id',
          input.deviceId,
          purpose,
          oneHourAgo,
        );
        if (
          deviceCount >= this.policy.deviceBurstThreshold &&
          deviceCount === this.policy.deviceBurstThreshold
        ) {
          await this.signalAbuse('device_burst', input, purpose, now);
        }
        if (deviceCount >= this.policy.maxRequestsPerDevicePerHour) {
          await this.signalAbuse('device_hourly_limit', input, purpose, now);
          throw new OtpError('rate_limited', 'Too many codes requested from this device.', 429);
        }
      }

      // One active code per phone and purpose.
      await tx.query(
        `UPDATE auth.otp_challenges
         SET consumed_at = now()
         WHERE phone_e164 = $1 AND purpose = $2 AND consumed_at IS NULL`,
        [input.phoneNumber, purpose],
      );

      await tx.query(
        `INSERT INTO auth.otp_challenges
           (id, phone_e164, code_hash, expires_at, device_id, purpose)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          challengeId,
          input.phoneNumber,
          codeHash,
          expiresAt.toISOString(),
          input.deviceId ?? null,
          purpose,
        ],
      );
    });

    await this.options.sender.send({
      phoneNumber: input.phoneNumber,
      code,
      purpose,
    });

    return {
      challengeId,
      expiresAt,
      resendAfterSeconds: this.policy.resendCooldownSeconds,
    };
  }

  private async signalAbuse(
    kind: OtpAbuseSignalKind,
    input: RequestOtpInput,
    purpose: OtpPurpose,
    occurredAt: Date,
  ): Promise<void> {
    if (this.options.alert === undefined) return;
    try {
      await this.options.alert({
        kind,
        phoneHash: hashPhone(this.options.pepper, input.phoneNumber),
        deviceId: input.deviceId ?? null,
        purpose,
        occurredAt,
      });
    } catch {
      // A monitoring sink must never change an auth decision.
    }
  }

  async verifyOtp(input: VerifyOtpInput): Promise<VerifyOtpResult> {
    if (!CODE_PATTERN.test(input.code)) {
      throw new OtpError('otp_invalid', 'The code is not valid.', 422);
    }
    const now = input.occurredAt ?? this.clock();

    const outcome = await this.database.transaction(
      async (tx): Promise<{ result: VerifyOtpResult } | { error: OtpError }> => {
        const result = await tx.query(
          `SELECT id, phone_e164, code_hash, attempts, expires_at, consumed_at, locked_until
           FROM auth.otp_challenges
           WHERE id = $1
           FOR UPDATE`,
          [input.challengeId],
        );
        const challenge = result.rows[0] as ChallengeRow | undefined;
        if (!challenge || challenge.consumed_at) {
          throw new OtpError('otp_invalid', 'The code is not valid.', 422);
        }

        if (challenge.locked_until && new Date(challenge.locked_until) > now) {
          throw new OtpError('otp_locked', 'Too many attempts. Try again later.', 429);
        }

        if (new Date(challenge.expires_at) <= now) {
          throw new OtpError('otp_expired', 'The code has expired. Request a new one.', 422);
        }

        if (challenge.attempts >= this.policy.maxAttempts) {
          await lockChallenge(tx, challenge.id, now, this.policy.lockSeconds);
          return {
            error: new OtpError('otp_locked', 'Too many attempts. Try again later.', 429),
          };
        }

        const expected = hashOtp(this.options.pepper, challenge.id, input.code);
        if (!safeCompare(challenge.code_hash, expected)) {
          const attempts = challenge.attempts + 1;
          const lockedUntil =
            attempts >= this.policy.maxAttempts
              ? new Date(now.getTime() + this.policy.lockSeconds * 1_000)
              : null;
          await tx.query(
            `UPDATE auth.otp_challenges
             SET attempts = $2, locked_until = $3
             WHERE id = $1`,
            [challenge.id, attempts, lockedUntil?.toISOString() ?? null],
          );
          return {
            error: new OtpError('otp_invalid', 'The code is not valid.', 422),
          };
        }

        await tx.query(`UPDATE auth.otp_challenges SET consumed_at = $2 WHERE id = $1`, [
          challenge.id,
          now.toISOString(),
        ]);

        const inserted = await tx.query(
          `INSERT INTO auth.users (id, phone_e164, kyc_level)
           VALUES ($1, $2, 'L0')
           ON CONFLICT (phone_e164) DO NOTHING
           RETURNING id, kyc_level`,
          [randomUUID(), challenge.phone_e164],
        );

        if (inserted.rows[0]) {
          const user = inserted.rows[0] as { id: string; kyc_level: KycLevel };
          return {
            result: {
              userId: user.id,
              kycLevel: user.kyc_level,
              isNewUser: true,
            },
          };
        }

        const existing = await tx.query(
          `SELECT id, kyc_level FROM auth.users WHERE phone_e164 = $1`,
          [challenge.phone_e164],
        );
        const user = existing.rows[0] as { id: string; kyc_level: KycLevel } | undefined;
        if (!user) throw new Error('OTP verified but user row is missing');
        return {
          result: {
            userId: user.id,
            kycLevel: user.kyc_level,
            isNewUser: false,
          },
        };
      },
    );

    if ('error' in outcome) throw outcome.error;
    return outcome.result;
  }
}

async function countRequests(
  tx: AuthQueryable,
  column: 'phone_e164' | 'device_id',
  value: string,
  purpose: OtpPurpose,
  since: Date,
): Promise<number> {
  const result = await tx.query(
    `SELECT count(*)::int AS count
     FROM auth.otp_challenges
     WHERE ${column} = $1 AND purpose = $2 AND created_at >= $3`,
    [value, purpose, since.toISOString()],
  );
  return Number((result.rows[0] as { count: number } | undefined)?.count ?? 0);
}

async function lockChallenge(
  tx: AuthQueryable,
  id: string,
  now: Date,
  lockSeconds: number,
): Promise<void> {
  await tx.query(`UPDATE auth.otp_challenges SET locked_until = $2 WHERE id = $1`, [
    id,
    new Date(now.getTime() + lockSeconds * 1_000).toISOString(),
  ]);
}

function hashOtp(pepper: string, challengeId: string, code: string): string {
  return createHmac('sha256', pepper).update(`${challengeId}:${code}`).digest('hex');
}

function hashPhone(pepper: string, phoneNumber: string): string {
  return createHmac('sha256', pepper).update(`phone:${phoneNumber}`).digest('hex');
}

function safeCompare(storedHex: string, expectedHex: string): boolean {
  const stored = Buffer.from(storedHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return stored.length === expected.length && timingSafeEqual(stored, expected);
}

function validatePhone(phoneNumber: string): void {
  if (!PHONE_PATTERN.test(phoneNumber)) {
    throw new OtpError('validation_failed', 'Enter a phone number in international format.', 400);
  }
}

function validatePurpose(purpose: string): asserts purpose is OtpPurpose {
  if (!OTP_PURPOSES.includes(purpose as OtpPurpose)) {
    throw new OtpError('validation_failed', 'Unknown OTP purpose.', 400);
  }
}
