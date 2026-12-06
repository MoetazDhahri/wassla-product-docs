import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import type { AuthDatabase, AuthQueryable } from './database.js';
import type { OtpPurpose } from './otp.js';

export const STEP_UP_ACTIONS = ['WITHDRAWAL', 'CARD_REVEAL', 'CONSENT', 'AUTO_PAYOUT'] as const;

export type StepUpAction = (typeof STEP_UP_ACTIONS)[number];
export type StepUpCurrency = 'EUR' | 'TND';
export type StepUpStatus = 'PENDING' | 'ISSUED' | 'CONSUMED' | 'EXPIRED';

export type StepUpErrorCode =
  | 'validation_failed'
  | 'step_up_invalid'
  | 'step_up_expired'
  | 'step_up_used'
  | 'step_up_mismatch'
  | 'biometric_required';

export class StepUpError extends Error {
  constructor(
    readonly code: StepUpErrorCode,
    message: string,
    readonly status: 400 | 409 | 422,
  ) {
    super(message);
    this.name = 'StepUpError';
  }
}

/** Narrow port so tests can fake OTP and the API can pass the real service. */
export interface StepUpOtpPort {
  requestOtp(input: {
    phoneNumber: string;
    deviceId?: string | null;
    purpose: OtpPurpose;
    occurredAt?: Date;
  }): Promise<{ challengeId: string; expiresAt: Date }>;
  verifyOtp(input: {
    challengeId: string;
    code: string;
    occurredAt?: Date;
  }): Promise<{ userId: string }>;
}

export interface StepUpServiceOptions {
  /** Programmable clock for tests; defaults to the system clock. */
  clock?: () => Date;
  /** A proof lives five minutes from issuance. */
  proofTtlSeconds?: number;
  idFactory?: () => string;
}

export interface RequestStepUpInput {
  userId: string;
  phoneNumber: string;
  action: StepUpAction;
  amountMinor?: number | null;
  currency?: StepUpCurrency | null;
  biometricRequired?: boolean;
  deviceId?: string | null;
  occurredAt?: Date;
  traceId?: string | null;
}

export interface RequestStepUpResult {
  challengeId: string;
  expiresAt: Date;
  action: StepUpAction;
  amountMinor: number | null;
  currency: StepUpCurrency | null;
}

export interface CompleteStepUpInput {
  challengeId: string;
  code: string;
  biometricVerified?: boolean;
  occurredAt?: Date;
  traceId?: string | null;
}

export interface CompleteStepUpResult {
  proofToken: string;
  userId: string;
  action: StepUpAction;
  amountMinor: number | null;
  currency: StepUpCurrency | null;
  expiresAt: Date;
}

export interface ConsumeStepUpInput {
  proofToken: string;
  action: StepUpAction;
  amountMinor?: number | null;
  currency?: StepUpCurrency | null;
  occurredAt?: Date;
  traceId?: string | null;
}

export interface ConsumeStepUpResult {
  userId: string;
  action: StepUpAction;
  amountMinor: number | null;
  currency: StepUpCurrency | null;
  consumedAt: Date;
}

interface StepUpRow {
  id: string;
  user_id: string;
  challenge_id: string;
  action: StepUpAction;
  amount_minor: string | number | null;
  currency: StepUpCurrency | null;
  biometric_required: boolean;
  biometric_verified: boolean;
  status: StepUpStatus;
  proof_hash: string | null;
  expires_at: Date | null;
}

const OTP_PURPOSE_BY_ACTION: Record<StepUpAction, OtpPurpose> = {
  WITHDRAWAL: 'payout',
  CARD_REVEAL: 'card_secret',
  CONSENT: 'consent',
  AUTO_PAYOUT: 'payout',
};

/**
 * P2-043: one fresh OTP proof for a sensitive action. The proof is bound to the
 * action, amount and currency, lives five minutes, is single use and is audited.
 */
export class StepUpService {
  private readonly clock: () => Date;
  private readonly proofTtlSeconds: number;
  private readonly idFactory: () => string;

  constructor(
    private readonly database: AuthDatabase,
    private readonly otp: StepUpOtpPort,
    options: StepUpServiceOptions = {},
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.proofTtlSeconds = options.proofTtlSeconds ?? 5 * 60;
    this.idFactory = options.idFactory ?? randomUUID;
  }

  async request(input: RequestStepUpInput): Promise<RequestStepUpResult> {
    try {
      validateRequest(input);
      const occurredAt = input.occurredAt ?? this.clock();
      const amountMinor = input.amountMinor ?? null;
      const currency = input.currency ?? null;
      const started = await this.otp.requestOtp({
        phoneNumber: input.phoneNumber,
        deviceId: input.deviceId ?? null,
        purpose: OTP_PURPOSE_BY_ACTION[input.action],
        occurredAt,
      });

      await this.database.query(
        `INSERT INTO auth.step_up_requests
           (id, user_id, challenge_id, action, amount_minor, currency,
            biometric_required, status, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING', $8)`,
        [
          this.idFactory(),
          input.userId,
          started.challengeId,
          input.action,
          amountMinor,
          currency,
          input.biometricRequired === true,
          occurredAt.toISOString(),
        ],
      );

      await this.record(
        input.userId,
        'auth.step_up.requested',
        'success',
        input.action,
        input.traceId,
      );
      return {
        challengeId: started.challengeId,
        expiresAt: started.expiresAt,
        action: input.action,
        amountMinor,
        currency,
      };
    } catch (error) {
      await this.record(
        input.userId,
        'auth.step_up.requested',
        'failure',
        input.action,
        input.traceId,
      );
      throw error;
    }
  }

  async complete(input: CompleteStepUpInput): Promise<CompleteStepUpResult> {
    let userId = '';
    let action: StepUpAction | 'UNKNOWN' = 'UNKNOWN';
    try {
      const occurredAt = input.occurredAt ?? this.clock();
      const verified = await this.otp.verifyOtp({
        challengeId: input.challengeId,
        code: input.code,
        occurredAt,
      });
      userId = verified.userId;

      const result = await this.database.transaction(async (tx) => {
        const row = await this.requireByChallenge(tx, input.challengeId, verified.userId);
        action = row.action;
        if (row.status !== 'PENDING') {
          throw new StepUpError('step_up_used', 'This step-up request is no longer open.', 409);
        }
        if (row.biometric_required && input.biometricVerified !== true) {
          throw new StepUpError(
            'biometric_required',
            'Confirm with biometrics before this action.',
            422,
          );
        }

        const proofToken = randomBytes(32).toString('base64url');
        const expiresAt = new Date(occurredAt.getTime() + this.proofTtlSeconds * 1_000);
        await tx.query(
          `UPDATE auth.step_up_requests
           SET status = 'ISSUED', proof_hash = $2, issued_at = $3,
               expires_at = $4, biometric_verified = $5
           WHERE id = $1`,
          [
            row.id,
            hashProof(proofToken),
            occurredAt.toISOString(),
            expiresAt.toISOString(),
            input.biometricVerified === true,
          ],
        );

        return {
          proofToken,
          userId: row.user_id,
          action: row.action,
          amountMinor: minorFromPg(row.amount_minor),
          currency: row.currency,
          expiresAt,
        };
      });

      await this.record(userId, 'auth.step_up.issued', 'success', action, input.traceId);
      return result;
    } catch (error) {
      await this.record(userId, 'auth.step_up.issued', 'failure', action, input.traceId);
      throw error;
    }
  }

  async consume(input: ConsumeStepUpInput): Promise<ConsumeStepUpResult> {
    let userId = '';
    let action: StepUpAction | 'UNKNOWN' = input.action;
    try {
      const occurredAt = input.occurredAt ?? this.clock();
      const consumed = await this.database.transaction(async (tx) => {
        const row = await this.requireByProof(tx, input.proofToken);
        userId = row.user_id;
        action = row.action;
        const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
        if (row.status === 'CONSUMED') {
          throw new StepUpError('step_up_used', 'This step-up proof was already used.', 409);
        }
        if (row.status === 'EXPIRED' || expiresAt === null || expiresAt <= occurredAt) {
          throw new StepUpError('step_up_expired', 'This step-up proof expired.', 422);
        }
        if (row.status !== 'ISSUED') {
          throw new StepUpError('step_up_invalid', 'This step-up proof is not valid.', 422);
        }
        if (
          row.action !== input.action ||
          minorFromPg(row.amount_minor) !== (input.amountMinor ?? null) ||
          row.currency !== (input.currency ?? null)
        ) {
          throw new StepUpError(
            'step_up_mismatch',
            'The proof does not match this action or amount.',
            422,
          );
        }

        await tx.query(
          `UPDATE auth.step_up_requests
           SET status = 'CONSUMED', consumed_at = $2
           WHERE id = $1`,
          [row.id, occurredAt.toISOString()],
        );
        return {
          userId: row.user_id,
          action: row.action,
          amountMinor: minorFromPg(row.amount_minor),
          currency: row.currency,
          consumedAt: occurredAt,
        };
      });

      await this.record(userId, 'auth.step_up.consumed', 'success', action, input.traceId);
      return consumed;
    } catch (error) {
      await this.record(userId, 'auth.step_up.consumed', 'failure', action, input.traceId);
      throw error;
    }
  }

  private async requireByChallenge(
    tx: AuthQueryable,
    challengeId: string,
    userId: string,
  ): Promise<StepUpRow> {
    const { rows } = await tx.query(
      `SELECT id, user_id, challenge_id, action, amount_minor, currency,
              biometric_required, biometric_verified, status, proof_hash, expires_at
       FROM auth.step_up_requests
       WHERE challenge_id = $1
       FOR UPDATE`,
      [challengeId],
    );
    const row = rows[0] as StepUpRow | undefined;
    if (!row || row.user_id !== userId) {
      throw new StepUpError('step_up_invalid', 'This step-up request is not valid.', 422);
    }
    return row;
  }

  private async requireByProof(tx: AuthQueryable, proofToken: string): Promise<StepUpRow> {
    if (proofToken.length < 32) {
      throw new StepUpError('step_up_invalid', 'This step-up proof is not valid.', 422);
    }
    const { rows } = await tx.query(
      `SELECT id, user_id, challenge_id, action, amount_minor, currency,
              biometric_required, biometric_verified, status, proof_hash, expires_at
       FROM auth.step_up_requests
       WHERE proof_hash = $1
       FOR UPDATE`,
      [hashProof(proofToken)],
    );
    const row = rows[0] as StepUpRow | undefined;
    if (!row) {
      throw new StepUpError('step_up_invalid', 'This step-up proof is not valid.', 422);
    }
    return row;
  }

  private async record(
    userId: string,
    action: string,
    outcome: 'success' | 'failure',
    stepUpAction: StepUpAction | 'UNKNOWN',
    traceId: string | null | undefined,
  ): Promise<void> {
    try {
      await new AuditLog(this.database).record({
        actor: { type: 'seller', id: userId || 'unknown' },
        action,
        subject: { type: 'seller', id: userId || 'unknown' },
        outcome,
        summary: `Step-up ${stepUpAction}: ${outcome}`,
        traceId: traceId ?? null,
      });
    } catch {
      // Auditing must not change the security decision.
    }
  }
}

function validateRequest(input: RequestStepUpInput): void {
  if (!input.userId) {
    throw new StepUpError('validation_failed', 'A user is required.', 400);
  }
  if (!STEP_UP_ACTIONS.includes(input.action)) {
    throw new StepUpError('validation_failed', 'Unknown step-up action.', 400);
  }
  if (input.amountMinor !== undefined && input.amountMinor !== null) {
    if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 0) {
      throw new StepUpError('validation_failed', 'The amount must be a non-negative integer.', 400);
    }
    if (input.currency !== 'EUR' && input.currency !== 'TND') {
      throw new StepUpError('validation_failed', 'An amount needs EUR or TND.', 400);
    }
  }
}

function hashProof(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function minorFromPg(value: string | number | null): number | null {
  if (value === null) return null;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  throw new RangeError('step-up amount is not a safe integer');
}
