import { describe, expect, it } from 'vitest';
import {
  OPS_IDLE_TIMEOUT_MS,
  OPS_IDLE_WARNING_MS,
  OpsSessionError,
  OpsSessionManager,
  sessionStatusAt,
} from '../../src/index.js';

function managerAt(start: Date) {
  let now = start;
  const manager = new OpsSessionManager(() => now);
  return {
    manager,
    setNow: (next: Date) => {
      now = next;
    },
  };
}

describe('Ops session idle policy', () => {
  const start = new Date('2026-12-05T10:00:00.000Z');

  it('locks after 15 minutes and warns one minute before', () => {
    const { manager, setNow } = managerAt(start);
    const session = manager.start({ staffId: 'staff-1', role: 'ops_agent' });

    expect(
      sessionStatusAt(
        session,
        new Date(start.getTime() + OPS_IDLE_TIMEOUT_MS - OPS_IDLE_WARNING_MS - 1),
      ),
    ).toBe('active');
    setNow(new Date(start.getTime() + OPS_IDLE_TIMEOUT_MS - OPS_IDLE_WARNING_MS));
    expect(manager.status()).toBe('warning');
    setNow(new Date(start.getTime() + OPS_IDLE_TIMEOUT_MS));
    expect(manager.status()).toBe('expired');
  });

  it('resets the timer on activity and refuses activity after expiry', () => {
    const { manager, setNow } = managerAt(start);
    manager.start({ staffId: 'staff-1', role: 'ops_agent' });

    setNow(new Date(start.getTime() + 14 * 60_000));
    const touched = manager.touch();
    expect(touched.lastActivityAt.toISOString()).toBe('2026-12-05T10:14:00.000Z');

    setNow(new Date('2026-12-05T10:27:59.999Z'));
    expect(manager.status()).toBe('active');
    setNow(new Date('2026-12-05T10:28:00.000Z'));
    expect(manager.status()).toBe('warning');
    setNow(new Date('2026-12-05T10:29:00.000Z'));
    expect(manager.status()).toBe('expired');
    expect(() => manager.touch()).toThrowError(OpsSessionError);
  });

  it('checks role permissions only while the session is alive', () => {
    const { manager, setNow } = managerAt(start);
    manager.start({ staffId: 'staff-1', role: 'ops_agent' });

    expect(manager.canAccess('orders:read')).toBe(true);
    expect(manager.canAccess('config:write')).toBe(false);

    setNow(new Date(start.getTime() + OPS_IDLE_TIMEOUT_MS));
    expect(manager.canAccess('orders:read')).toBe(false);
  });

  it('clears the session on sign-out', () => {
    const { manager } = managerAt(start);
    manager.start({ staffId: 'staff-1', role: 'ops_agent' });
    manager.signOut();
    expect(manager.current()).toBeNull();
    expect(manager.status()).toBe('expired');
  });
});
