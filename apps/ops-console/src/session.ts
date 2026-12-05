import { can, type Permission, type StaffRole } from '@wassla/auth';

/** BR-OPS-04: the console locks after 15 minutes without activity. */
export const OPS_IDLE_TIMEOUT_MS = 15 * 60 * 1_000;
/** A warning is shown one minute before the lock. */
export const OPS_IDLE_WARNING_MS = 1 * 60 * 1_000;

export type OpsSessionStatus = 'active' | 'warning' | 'expired';

export interface OpsSession {
  readonly staffId: string;
  readonly role: StaffRole;
  readonly startedAt: Date;
  readonly lastActivityAt: Date;
}

export class OpsSessionError extends Error {
  constructor(readonly code: 'no_session' | 'session_expired') {
    super(code === 'session_expired' ? 'The session has expired.' : 'No session is open.');
    this.name = 'OpsSessionError';
  }
}

export function sessionStatusAt(session: OpsSession, now: Date): OpsSessionStatus {
  const idleMs = now.getTime() - session.lastActivityAt.getTime();
  if (idleMs >= OPS_IDLE_TIMEOUT_MS) return 'expired';
  if (idleMs >= OPS_IDLE_TIMEOUT_MS - OPS_IDLE_WARNING_MS) return 'warning';
  return 'active';
}

export class OpsSessionManager {
  private session: OpsSession | null = null;

  constructor(private readonly clock: () => Date = () => new Date()) {}

  start(staff: { staffId: string; role: StaffRole }): OpsSession {
    const now = this.clock();
    this.session = {
      staffId: staff.staffId,
      role: staff.role,
      startedAt: now,
      lastActivityAt: now,
    };
    return this.session;
  }

  current(): OpsSession | null {
    return this.session;
  }

  status(now: Date = this.clock()): OpsSessionStatus {
    if (!this.session) return 'expired';
    return sessionStatusAt(this.session, now);
  }

  touch(): OpsSession {
    const now = this.clock();
    if (!this.session) throw new OpsSessionError('no_session');
    if (sessionStatusAt(this.session, now) === 'expired') {
      throw new OpsSessionError('session_expired');
    }
    this.session = { ...this.session, lastActivityAt: now };
    return this.session;
  }

  canAccess(permission: Permission, now: Date = this.clock()): boolean {
    if (!this.session || sessionStatusAt(this.session, now) === 'expired') return false;
    return can(this.session.role, permission);
  }

  signOut(): void {
    this.session = null;
  }
}
