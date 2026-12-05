import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { AuthDatabase } from './database.js';

export type TokenErrorCode = 'session_invalid' | 'validation_failed';

export class SessionError extends Error {
  constructor(
    readonly code: TokenErrorCode,
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'SessionError';
  }
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  sessionId: string;
}

export interface AccessClaims {
  userId: string;
  sessionId: string;
}

export interface SessionsServiceOptions {
  jwtSecret: string;
  /** Access token lifetime, default 15 minutes. */
  accessTtlSeconds?: number;
  /** Refresh lifetime, default 30 days. */
  refreshTtlSeconds?: number;
  clock?: () => Date;
}

const ISSUER = 'wassla';
const AUDIENCE = 'wassla-api';

/**
 * P2-010: short-lived access tokens with rotating refresh tokens stored
 * server-side. Refresh tokens are opaque random values; only a SHA-256 hash is
 * stored. Logout revokes the session immediately.
 */
export class SessionsService {
  private readonly key: Uint8Array;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlSeconds: number;
  private readonly clock: () => Date;

  constructor(
    private readonly database: AuthDatabase,
    options: SessionsServiceOptions,
  ) {
    if (options.jwtSecret.length < 32) {
      throw new Error('JWT signing secret must be at least 32 characters');
    }
    this.key = new TextEncoder().encode(options.jwtSecret);
    this.accessTtlSeconds = options.accessTtlSeconds ?? 15 * 60;
    this.refreshTtlSeconds = options.refreshTtlSeconds ?? 30 * 24 * 60 * 60;
    this.clock = options.clock ?? (() => new Date());
  }

  async issueForUser(userId: string, deviceId?: string | null): Promise<SessionTokens> {
    const now = this.clock();
    const sessionId = randomUUID();
    const refreshToken = newRefreshToken();
    const refreshHash = hashRefreshToken(refreshToken);
    const expiresAt = new Date(now.getTime() + this.refreshTtlSeconds * 1_000);

    await this.database.query(
      `INSERT INTO auth.sessions
         (id, user_id, refresh_token_hash, device_id, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [sessionId, userId, refreshHash, deviceId ?? null, expiresAt.toISOString()],
    );

    return this.tokens(userId, sessionId, refreshToken, now);
  }

  async refresh(refreshToken: string): Promise<SessionTokens> {
    if (!refreshToken || refreshToken.length < 32) {
      throw new SessionError('session_invalid', 'Sign in again.', 401);
    }

    const now = this.clock();
    const refreshHash = hashRefreshToken(refreshToken);
    const nextRefreshToken = newRefreshToken();
    const nextHash = hashRefreshToken(nextRefreshToken);

    const result = await this.database.transaction(async (tx) => {
      const session = await tx.query(
        `SELECT id, user_id, expires_at, revoked_at
         FROM auth.sessions
         WHERE refresh_token_hash = $1
         FOR UPDATE`,
        [refreshHash],
      );
      const row = session.rows[0] as
        | {
            id: string;
            user_id: string;
            expires_at: Date;
            revoked_at: Date | null;
          }
        | undefined;

      if (!row || row.revoked_at || new Date(row.expires_at) <= now) {
        throw new SessionError('session_invalid', 'Sign in again.', 401);
      }

      const updated = await tx.query(
        `UPDATE auth.sessions
         SET refresh_token_hash = $2
         WHERE id = $1 AND revoked_at IS NULL
         RETURNING id`,
        [row.id, nextHash],
      );
      if (!updated.rows[0]) {
        throw new SessionError('session_invalid', 'Sign in again.', 401);
      }
      return { userId: row.user_id, sessionId: row.id };
    });

    return this.tokens(result.userId, result.sessionId, nextRefreshToken, now);
  }

  async logout(sessionId: string, userId: string): Promise<void> {
    await this.database.query(
      `UPDATE auth.sessions
       SET revoked_at = now()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [sessionId, userId],
    );
  }

  async logoutAll(userId: string): Promise<number> {
    const result = await this.database.query(
      `UPDATE auth.sessions
       SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL
       RETURNING id`,
      [userId],
    );
    return result.rows.length;
  }

  async verifyAccessToken(token: string): Promise<AccessClaims> {
    try {
      const verified = await jwtVerify(token, this.key, {
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      const { sub, sid, typ } = verified.payload as {
        sub?: string;
        sid?: string;
        typ?: string;
      };
      if (typ !== 'access' || !sub || !sid) {
        throw new Error('wrong token type');
      }
      return { userId: sub, sessionId: sid };
    } catch {
      throw new SessionError('session_invalid', 'Sign in again.', 401);
    }
  }

  private async tokens(
    userId: string,
    sessionId: string,
    refreshToken: string,
    now: Date,
  ): Promise<SessionTokens> {
    const issuedAt = Math.floor(now.getTime() / 1_000);
    const accessToken = await new SignJWT({ sid: sessionId, typ: 'access' })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + this.accessTtlSeconds)
      .setJti(randomUUID())
      .sign(this.key);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTtlSeconds,
      sessionId,
    };
  }
}

function newRefreshToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
