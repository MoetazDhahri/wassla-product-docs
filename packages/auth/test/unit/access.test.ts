import { describe, expect, it } from 'vitest';
import type { AuditLog } from '@wassla/audit';
import {
  AccessError,
  ROLE_PERMISSIONS,
  assertDifferentReviewer,
  assertOwnership,
  assertPermission,
  can,
  isStaffRole,
  recordRoleChange,
} from '../../src/access.js';

describe('role permissions', () => {
  it('limits support to read-only queues', () => {
    expect(can('support', 'orders:read')).toBe(true);
    expect(can('support', 'orders:decide')).toBe(false);
    expect(can('support', 'kyc:decide')).toBe(false);
  });

  it('lets reviewers decide but not configure or touch the sandbox', () => {
    expect(can('ops_reviewer', 'disputes:decide')).toBe(true);
    expect(can('ops_reviewer', 'config:write')).toBe(false);
    expect(can('ops_reviewer', 'sandbox:control')).toBe(false);
  });

  it('keeps compliance on KYC and audit, and sandbox on controls only', () => {
    expect(can('compliance', 'kyc:decide')).toBe(true);
    expect(can('compliance', 'audit:export')).toBe(true);
    expect(can('compliance', 'disputes:decide')).toBe(false);
    expect(can('sandbox_operator', 'sandbox:control')).toBe(true);
    expect(can('sandbox_operator', 'orders:read')).toBe(false);
  });

  it('gives admin every named permission', () => {
    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      for (const permission of permissions) {
        expect(can('admin', permission)).toBe(true);
      }
    }
  });

  it('refuses a missing permission with a safe 403', () => {
    expect(() => assertPermission('support', 'orders:decide')).toThrow(AccessError);
  });

  it('validates role names', () => {
    expect(isStaffRole('ops_agent')).toBe(true);
    expect(isStaffRole('seller')).toBe(false);
  });
});

describe('ownership', () => {
  it('allows the owner', () => {
    expect(() => assertOwnership('seller-1', 'seller-1')).not.toThrow();
  });

  it('returns not found for another user and does not leak existence', () => {
    try {
      assertOwnership('seller-1', 'seller-2');
      throw new Error('expected a refusal');
    } catch (error) {
      expect(error).toBeInstanceOf(AccessError);
      expect(error).toMatchObject({ code: 'not_found', status: 404 });
    }
  });

  it('requires a different appeal reviewer', () => {
    expect(() => assertDifferentReviewer('reviewer-1', 'reviewer-2')).not.toThrow();
    expect(() => assertDifferentReviewer('reviewer-1', 'reviewer-1')).toThrow(
      /different reviewer/i,
    );
  });
});

describe('role-change audit', () => {
  it('records actor, subject, from/to and reason', async () => {
    let captured: Record<string, unknown> | undefined;
    const audit = {
      record: async (input: Record<string, unknown>) => {
        captured = input;
        return { id: 'audit-1' };
      },
    } as unknown as Pick<AuditLog, 'record'>;

    const result = await recordRoleChange(audit, {
      actorId: 'admin-1',
      subjectStaffId: 'staff-1',
      from: 'support',
      to: 'ops_agent',
      reason: 'trained on dispute queue',
      traceId: 'trace-1',
    });

    expect(result.id).toBe('audit-1');
    expect(captured).toMatchObject({
      action: 'ops.staff.role.changed',
      subject: { type: 'staff', id: 'staff-1' },
      actor: { type: 'staff', id: 'admin-1' },
      summary: 'Role changed from support to ops_agent',
      traceId: 'trace-1',
    });
  });

  it('refuses a no-op role change', async () => {
    const audit = {
      record: async () => ({ id: 'audit-1' }),
    } as unknown as Pick<AuditLog, 'record'>;

    await expect(
      recordRoleChange(audit, {
        actorId: 'admin-1',
        subjectStaffId: 'staff-1',
        from: 'support',
        to: 'support',
        reason: 'no change',
      }),
    ).rejects.toThrow(/must differ/i);
  });
});
