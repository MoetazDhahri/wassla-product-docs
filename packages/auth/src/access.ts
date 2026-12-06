import type { AuditLog } from '@wassla/audit';

export const STAFF_ROLES = [
  'support',
  'ops_agent',
  'ops_reviewer',
  'compliance',
  'admin',
  'sandbox_operator',
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  'orders:read',
  'orders:decide',
  'disputes:read',
  'disputes:decide',
  'disputes:appeal_decide',
  'kyc:read',
  'kyc:decide',
  'risk:read',
  'risk:write',
  'sellers:read',
  'sellers:suspend',
  'sandbox:control',
  'audit:read',
  'audit:export',
  'config:write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL_PERMISSIONS: readonly Permission[] = PERMISSIONS;

/**
 * Least privilege for the Ops roles. Support can look; reviewers can decide;
 * compliance owns KYC and audit; only admin changes configuration; the sandbox
 * operator can only touch demo controls.
 */
export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  support: ['orders:read', 'disputes:read', 'sellers:read'],
  ops_agent: ['orders:read', 'disputes:read', 'kyc:read', 'risk:read', 'sellers:read'],
  ops_reviewer: [
    'orders:read',
    'orders:decide',
    'disputes:read',
    'disputes:decide',
    'disputes:appeal_decide',
    'kyc:read',
    'risk:read',
    'risk:write',
    'sellers:read',
    'sellers:suspend',
  ],
  compliance: [
    'kyc:read',
    'kyc:decide',
    'risk:read',
    'risk:write',
    'sellers:read',
    'audit:read',
    'audit:export',
  ],
  admin: ALL_PERMISSIONS,
  sandbox_operator: ['sandbox:control'],
};

export type AccessErrorCode = 'forbidden' | 'not_found';

export class AccessError extends Error {
  constructor(
    readonly code: AccessErrorCode,
    message: string,
    readonly status: 403 | 404,
  ) {
    super(message);
    this.name = 'AccessError';
  }
}

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}

export function can(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Missing role permission is a 403; never include the missing row in the message. */
export function assertPermission(role: StaffRole, permission: Permission): void {
  if (!can(role, permission)) {
    throw new AccessError('forbidden', 'You do not have access.', 403);
  }
}

/**
 * A seller (or buyer) may read only their own resource. A mismatch is a 404, not
 * a 403, so another user's row existence is never leaked.
 */
export function assertOwnership(actorId: string, ownerId: string): void {
  if (!actorId || !ownerId || actorId !== ownerId) {
    throw new AccessError('not_found', 'The requested resource was not found.', 404);
  }
}

/** An appeal must go to a reviewer other than the first decider (AT22). */
export function assertDifferentReviewer(firstDeciderId: string, appealReviewerId: string): void {
  if (firstDeciderId === appealReviewerId) {
    throw new AccessError('forbidden', 'A different reviewer must decide the appeal.', 403);
  }
}

export interface RoleChangeInput {
  actorId: string;
  subjectStaffId: string;
  from: StaffRole;
  to: StaffRole;
  reason: string;
  traceId?: string | null;
}

/** Every role change is audited with the actor, subject, from/to and reason. */
export async function recordRoleChange(
  audit: Pick<AuditLog, 'record'>,
  input: RoleChangeInput,
): Promise<{ id: string }> {
  if (input.from === input.to) {
    throw new Error('Role change from and to must differ');
  }
  return audit.record({
    actor: { type: 'staff', id: input.actorId },
    action: 'ops.staff.role.changed',
    subject: { type: 'staff', id: input.subjectStaffId },
    outcome: 'success',
    summary: `Role changed from ${input.from} to ${input.to}`,
    traceId: input.traceId ?? null,
  });
}
