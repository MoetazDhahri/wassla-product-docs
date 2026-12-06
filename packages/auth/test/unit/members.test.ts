import { describe, expect, it } from 'vitest';
import { canAccountAction } from '../../src/members.js';

describe('business account roles', () => {
  it('lets every role read', () => {
    for (const role of ['owner', 'operator', 'viewer'] as const) {
      expect(canAccountAction(role, 'view')).toBe(true);
    }
  });

  it('lets owners and operators create links, but only owners withdraw', () => {
    expect(canAccountAction('owner', 'create_link')).toBe(true);
    expect(canAccountAction('operator', 'create_link')).toBe(true);
    expect(canAccountAction('viewer', 'create_link')).toBe(false);
    expect(canAccountAction('owner', 'withdraw')).toBe(true);
    expect(canAccountAction('operator', 'withdraw')).toBe(false);
    expect(canAccountAction('viewer', 'withdraw')).toBe(false);
  });

  it('reserves member management for the owner', () => {
    expect(canAccountAction('owner', 'manage_members')).toBe(true);
    expect(canAccountAction('operator', 'manage_members')).toBe(false);
    expect(canAccountAction('viewer', 'manage_members')).toBe(false);
  });
});
