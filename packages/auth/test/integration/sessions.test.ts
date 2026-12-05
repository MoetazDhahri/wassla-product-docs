import { randomInt, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgAuthDatabase } from '../../src/database.js';
import { SessionsService } from '../../src/sessions.js';

const databaseUrl = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
const hasDatabase = Boolean(databaseUrl);

function uniquePhone(): string {
  return `+2163${String(randomInt(10_000_000, 99_999_999))}`;
}

describe.skipIf(!hasDatabase)('sessions integration', () => {
  let pool: Pool;
  let service: SessionsService;
  let userId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: databaseUrl });
    service = new SessionsService(new PgAuthDatabase(pool), {
      jwtSecret: 'integration-only-session-secret-0123456789abcdef',
    });
    userId = randomUUID();
    await pool.query(
      `INSERT INTO auth.users (id, phone_e164, kyc_level)
       VALUES ($1, $2, 'L0')`,
      [userId, uniquePhone()],
    );
  });

  afterAll(async () => {
    await pool.end();
  });

  it('issues, verifies and rotates tokens', async () => {
    const first = await service.issueForUser(userId, 'device-1');
    const claims = await service.verifyAccessToken(first.accessToken);
    expect(claims.userId).toBe(userId);
    expect(claims.sessionId).toBe(first.sessionId);

    const second = await service.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await expect(service.refresh(first.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
      status: 401,
    });
    await expect(service.verifyAccessToken(second.accessToken)).resolves.toMatchObject({ userId });
  });

  it('revokes one session and forces login', async () => {
    const tokens = await service.issueForUser(userId);
    await service.logout(tokens.sessionId, userId);

    await expect(service.refresh(tokens.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
      status: 401,
    });
  });

  it('revokes every session for logout-all', async () => {
    const first = await service.issueForUser(userId);
    const second = await service.issueForUser(userId);

    const revoked = await service.logoutAll(userId);
    expect(revoked).toBeGreaterThanOrEqual(2);

    await expect(service.refresh(first.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
    });
    await expect(service.refresh(second.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
    });
  });
});
