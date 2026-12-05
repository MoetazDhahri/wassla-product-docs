import { createHash, randomInt, randomUUID } from 'node:crypto';
import {
  NotFoundError,
  OtpExpiredError,
  OtpInvalidError,
  StepUpRequiredError,
  ValidationError,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import { DURATION, type Clock } from './clock.js';

export type StepUpPurpose = 'PAYOUT' | 'REFUND' | 'CARD_REVEAL';

export interface StepUpVerifier {
  assertVerified(
    challengeId: string | undefined,
    purpose: StepUpPurpose,
  ): void;
}

export interface StepUpChallenge {
  readonly id: string;
  readonly sellerId: string;
  readonly purpose: StepUpPurpose;
  readonly status: 'PENDING' | 'VERIFIED' | 'USED' | 'EXPIRED';
  readonly attempts: number;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly verifiedAt: string | null;
  readonly usedAt: string | null;
}

interface ChallengeRow {
  id: string;
  seller_id: string;
  purpose: StepUpPurpose;
  code_hash: string;
  status: 'PENDING' | 'VERIFIED' | 'USED' | 'EXPIRED';
  attempts: number;
  expires_at: string;
  created_at: string;
  verified_at: string | null;
  used_at: string | null;
}

const OTP_TTL_MS = DURATION.minutes(5);
const MAX_ATTEMPTS = 5;

function hashCode(challengeId: string, code: string): string {
  return createHash('sha256').update(`${challengeId}:${code}`).digest('hex');
}

function map(row: ChallengeRow): StepUpChallenge {
  return {
    id: row.id,
    sellerId: row.seller_id,
    purpose: row.purpose,
    status: row.status,
    attempts: row.attempts,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    verifiedAt: row.verified_at,
    usedAt: row.used_at,
  };
}

/**
 * P1-039 / BR-ORD-22 step-up. The sandbox returns the code so the demo can
 * complete the flow; production would deliver it over SMS/WhatsApp only.
 * A verified challenge is single-use and bound to one purpose.
 */
export class StepUpService implements StepUpVerifier {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  request(
    sellerId: string,
    purpose: StepUpPurpose,
  ): { challenge: StepUpChallenge; code: string } {
    const now = this.clock.now();
    const id = `otp_${randomUUID()}`;
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    this.db
      .prepare(
        `INSERT INTO step_up_challenges
           (id, seller_id, purpose, code_hash, status, attempts, expires_at, created_at)
         VALUES (?, ?, ?, ?, 'PENDING', 0, ?, ?)`,
      )
      .run(
        id,
        sellerId,
        purpose,
        hashCode(id, code),
        new Date(now.getTime() + OTP_TTL_MS).toISOString(),
        now.toISOString(),
      );
    return { challenge: this.get(id), code };
  }

  verify(challengeId: string, code: string): StepUpChallenge {
    const outcome = withTransaction(this.db, () => {
      const row = this.requireRow(challengeId);
      if (row.status === 'USED') return { kind: 'required' as const };
      if (row.status === 'VERIFIED') {
        return { kind: 'ok' as const, challenge: map(row) };
      }
      const now = this.clock.now();
      if (
        row.status === 'EXPIRED' ||
        Date.parse(row.expires_at) <= now.getTime()
      ) {
        this.db
          .prepare(
            "UPDATE step_up_challenges SET status = 'EXPIRED' WHERE id = ?",
          )
          .run(challengeId);
        return { kind: 'expired' as const };
      }
      if (row.attempts >= MAX_ATTEMPTS) {
        this.db
          .prepare(
            "UPDATE step_up_challenges SET status = 'EXPIRED' WHERE id = ?",
          )
          .run(challengeId);
        return { kind: 'expired' as const };
      }
      if (row.code_hash !== hashCode(challengeId, code)) {
        const attempts = row.attempts + 1;
        this.db
          .prepare(
            `UPDATE step_up_challenges
                SET attempts = ?,
                    status = CASE WHEN ? >= ? THEN 'EXPIRED' ELSE status END
              WHERE id = ?`,
          )
          .run(attempts, attempts, MAX_ATTEMPTS, challengeId);
        return { kind: 'invalid' as const };
      }
      this.db
        .prepare(
          `UPDATE step_up_challenges
              SET status = 'VERIFIED', verified_at = ?
            WHERE id = ? AND status = 'PENDING'`,
        )
        .run(now.toISOString(), challengeId);
      return { kind: 'ok' as const, challenge: this.get(challengeId) };
    });

    if (outcome.kind === 'required') throw new StepUpRequiredError();
    if (outcome.kind === 'expired') throw new OtpExpiredError();
    if (outcome.kind === 'invalid') throw new OtpInvalidError();
    return outcome.challenge;
  }

  assertVerified(
    challengeId: string | undefined,
    purpose: StepUpPurpose,
  ): void {
    if (challengeId === undefined || challengeId.trim() === '') {
      throw new StepUpRequiredError();
    }
    withTransaction(this.db, () => {
      const row = this.requireRow(challengeId);
      if (row.status !== 'VERIFIED' || row.purpose !== purpose) {
        throw new StepUpRequiredError();
      }
      const now = this.clock.now();
      if (Date.parse(row.expires_at) <= now.getTime()) {
        this.db
          .prepare(
            "UPDATE step_up_challenges SET status = 'EXPIRED' WHERE id = ?",
          )
          .run(challengeId);
        throw new OtpExpiredError();
      }
      this.db
        .prepare(
          `UPDATE step_up_challenges
              SET status = 'USED', used_at = ?
            WHERE id = ? AND status = 'VERIFIED'`,
        )
        .run(now.toISOString(), challengeId);
    });
  }

  get(challengeId: string): StepUpChallenge {
    return map(this.requireRow(challengeId));
  }

  private requireRow(challengeId: string): ChallengeRow {
    const row = this.db
      .prepare('SELECT * FROM step_up_challenges WHERE id = ?')
      .get(challengeId) as unknown as ChallengeRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`step-up challenge ${challengeId}`);
    }
    return row;
  }
}
