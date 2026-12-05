import { describe, expect, it } from 'vitest';
import type { AuthDatabase, AuthQueryable } from '../../src/database.js';
import { SessionError, SessionsService } from '../../src/sessions.js';

class FakeDatabase implements AuthDatabase {
  readonly calls: Array<{
    text: string;
    values: readonly unknown[] | undefined;
  }> = [];
  sessionRow: Record<string, unknown> | undefined;
  updatedRows: unknown[] = [];

  async query(text: string, values?: readonly unknown[]): Promise<{ rows: unknown[] }> {
    this.calls.push({ text, values });
    if (text.includes('INSERT INTO auth.sessions')) return { rows: [] };
    if (text.includes('SELECT id, user_id')) {
      return { rows: this.sessionRow ? [this.sessionRow] : [] };
    }
    if (text.includes('UPDATE auth.sessions')) {
      return { rows: this.updatedRows };
    }
    return { rows: [] };
  }

  async transaction<T>(work: (tx: AuthQueryable) => Promise<T>): Promise<T> {
    return work(this);
  }
}

const now = new Date('2030-01-01T00:00:00.000Z');
const jwtSecret = 'test-only-session-secret-0123456789abcdef';

function createService(database: FakeDatabase) {
  return new SessionsService(database, {
    jwtSecret,
    clock: () => now,
  });
}

describe('SessionsService', () => {
  it('issues a short access token and an opaque refresh token', async () => {
    const database = new FakeDatabase();
    const service = createService(database);

    const tokens = await service.issueForUser('user-1', 'device-1');
    expect(tokens.expiresIn).toBe(900);
    expect(tokens.refreshToken.length).toBeGreaterThan(32);
    expect(tokens.accessToken.split('.')).toHaveLength(3);

    const claims = await service.verifyAccessToken(tokens.accessToken);
    expect(claims).toEqual({
      userId: 'user-1',
      sessionId: tokens.sessionId,
    });

    const insertValues = database.calls[0]?.values ?? [];
    expect(insertValues[0]).toBe(tokens.sessionId);
    expect(insertValues[1]).toBe('user-1');
    expect(insertValues[2]).not.toBe(tokens.refreshToken);
    expect(insertValues[3]).toBe('device-1');
  });

  it('rejects a malformed or non-access token', async () => {
    const service = createService(new FakeDatabase());
    await expect(service.verifyAccessToken('not-a-token')).rejects.toBeInstanceOf(SessionError);
  });

  it('rotates a valid refresh token', async () => {
    const database = new FakeDatabase();
    const service = createService(database);
    const tokens = await service.issueForUser('user-1');
    database.sessionRow = {
      id: tokens.sessionId,
      user_id: 'user-1',
      expires_at: new Date(now.getTime() + 86_400_000),
      revoked_at: null,
    };
    database.updatedRows = [{ id: tokens.sessionId }];

    const refreshed = await service.refresh(tokens.refreshToken);
    expect(refreshed.sessionId).toBe(tokens.sessionId);
    expect(refreshed.refreshToken).not.toBe(tokens.refreshToken);
    expect(refreshed.accessToken.split('.')).toHaveLength(3);
  });

  it('refuses an expired or revoked session', async () => {
    const database = new FakeDatabase();
    const service = createService(database);
    const tokens = await service.issueForUser('user-1');
    database.sessionRow = {
      id: tokens.sessionId,
      user_id: 'user-1',
      expires_at: new Date(now.getTime() - 1_000),
      revoked_at: null,
    };

    await expect(service.refresh(tokens.refreshToken)).rejects.toMatchObject({
      code: 'session_invalid',
      status: 401,
    });
  });

  it('logs out all sessions and reports the count', async () => {
    const database = new FakeDatabase();
    database.updatedRows = [{ id: 'session-1' }, { id: 'session-2' }];
    const service = createService(database);

    await expect(service.logoutAll('user-1')).resolves.toBe(2);
  });
});
