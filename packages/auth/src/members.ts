import { randomUUID } from 'node:crypto';
import type { AuditLog } from '@wassla/audit';
import type { AuthDatabase, AuthQueryable } from './database.js';

export const ACCOUNT_ROLES = ['owner', 'operator', 'viewer'] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ACCOUNT_ACTIONS = ['view', 'create_link', 'withdraw', 'manage_members'] as const;
export type AccountAction = (typeof ACCOUNT_ACTIONS)[number];

export interface AccountMember {
  id: string;
  sellerId: string;
  userId: string;
  phoneMasked: string;
  role: AccountRole;
  status: 'active' | 'revoked';
  createdAt: Date;
}

export class AccountError extends Error {
  constructor(
    readonly code: 'validation_failed' | 'not_found' | 'forbidden' | 'last_owner',
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = 'AccountError';
  }
}

/** The owner manages the account; an operator runs links; a viewer only reads. */
export function canAccountAction(role: AccountRole, action: AccountAction): boolean {
  if (action === 'view') return true;
  if (action === 'create_link') return role === 'owner' || role === 'operator';
  return role === 'owner';
}

interface MemberRow {
  id: string;
  seller_id: string;
  user_id: string;
  phone_e164: string;
  role: AccountRole;
  status: 'active' | 'revoked';
  created_at: Date;
}

function mask(phone: string): string {
  return phone.length <= 4 ? phone : `${phone.slice(0, 3)}••••${phone.slice(-2)}`;
}

/**
 * P2-046: multiple users on one seller account. The account keeps its KYC
 * level and limits; roles only decide who may act. Withdrawals and membership
 * changes stay owner-only and the step-up remains a separate check.
 */
export class BusinessAccountService {
  constructor(
    private readonly database: AuthDatabase,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(sellerId: string): Promise<AccountMember[]> {
    const result = await this.database.query(
      `SELECT m.id, m.seller_id, m.user_id, u.phone_e164, m.role, m.status, m.created_at
       FROM auth.account_members m
       JOIN auth.users u ON u.id = m.user_id
       WHERE m.seller_id = $1
       ORDER BY m.created_at`,
      [sellerId],
    );
    return (result.rows as MemberRow[]).map((row) => ({
      id: row.id,
      sellerId: row.seller_id,
      userId: row.user_id,
      phoneMasked: mask(row.phone_e164),
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
    }));
  }

  async roleFor(sellerId: string, userId: string): Promise<AccountRole | null> {
    if (sellerId === userId) return 'owner';
    const result = await this.database.query(
      `SELECT role FROM auth.account_members
       WHERE seller_id = $1 AND user_id = $2 AND status = 'active'`,
      [sellerId, userId],
    );
    return (result.rows[0] as { role: AccountRole } | undefined)?.role ?? null;
  }

  async assertCan(input: {
    sellerId: string;
    userId: string;
    action: AccountAction;
  }): Promise<AccountRole> {
    const role = await this.roleFor(input.sellerId, input.userId);
    if (!role) {
      throw new AccountError('not_found', 'The account was not found.', 404);
    }
    if (!canAccountAction(role, input.action)) {
      throw new AccountError('forbidden', 'Your role cannot perform this action.', 403);
    }
    return role;
  }

  async invite(input: {
    sellerId: string;
    actorId: string;
    phone: string;
    role: AccountRole;
    traceId?: string | null;
  }): Promise<AccountMember> {
    if (!(ACCOUNT_ROLES as readonly string[]).includes(input.role)) {
      throw new AccountError('validation_failed', 'Choose a valid role.', 400);
    }
    return this.database.transaction(async (tx) => {
      await this.requireOwner(tx, input.sellerId, input.actorId);
      const user = await tx.query(`SELECT id, phone_e164 FROM auth.users WHERE phone_e164 = $1`, [
        input.phone.trim(),
      ]);
      const target = user.rows[0] as { id: string; phone_e164: string } | undefined;
      if (!target) {
        throw new AccountError('not_found', 'Invite a registered phone number.', 404);
      }
      if (target.id === input.sellerId) {
        throw new AccountError('validation_failed', 'The account owner is already a member.', 400);
      }

      const id = randomUUID();
      await tx.query(
        `INSERT INTO auth.account_members
           (id, seller_id, user_id, role, status, invited_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'active', $5, $6, $6)
         ON CONFLICT (seller_id, user_id) DO UPDATE
           SET role = EXCLUDED.role, status = 'active', updated_at = now()`,
        [id, input.sellerId, target.id, input.role, input.actorId, this.clock().toISOString()],
      );
      await this.audit.record({
        actor: { type: 'seller', id: input.actorId },
        action: 'account.member.invited',
        subject: { type: 'seller_account', id: input.sellerId },
        outcome: 'success',
        summary: `Invited a ${input.role}`,
        traceId: input.traceId ?? null,
      });

      return {
        id,
        sellerId: input.sellerId,
        userId: target.id,
        phoneMasked: mask(target.phone_e164),
        role: input.role,
        status: 'active',
        createdAt: this.clock(),
      };
    });
  }

  async changeRole(input: {
    sellerId: string;
    actorId: string;
    memberId: string;
    role: AccountRole;
    traceId?: string | null;
  }): Promise<void> {
    if (!(ACCOUNT_ROLES as readonly string[]).includes(input.role)) {
      throw new AccountError('validation_failed', 'Choose a valid role.', 400);
    }
    await this.database.transaction(async (tx) => {
      await this.requireOwner(tx, input.sellerId, input.actorId);
      const member = await tx.query(
        `SELECT id, user_id, role FROM auth.account_members
         WHERE id = $1 AND seller_id = $2 FOR UPDATE`,
        [input.memberId, input.sellerId],
      );
      const row = member.rows[0] as { id: string; user_id: string; role: AccountRole } | undefined;
      if (!row) throw new AccountError('not_found', 'Member not found.', 404);

      await tx.query(
        `UPDATE auth.account_members SET role = $2, updated_at = now() WHERE id = $1`,
        [row.id, input.role],
      );
      await this.audit.record({
        actor: { type: 'seller', id: input.actorId },
        action: 'account.member.role_changed',
        subject: { type: 'seller_account', id: input.sellerId },
        outcome: 'success',
        summary: `Member role ${row.role} to ${input.role}`,
        traceId: input.traceId ?? null,
      });
    });
  }

  async remove(input: {
    sellerId: string;
    actorId: string;
    memberId: string;
    traceId?: string | null;
  }): Promise<void> {
    await this.database.transaction(async (tx) => {
      await this.requireOwner(tx, input.sellerId, input.actorId);
      const member = await tx.query(
        `SELECT id, user_id, role FROM auth.account_members
         WHERE id = $1 AND seller_id = $2 FOR UPDATE`,
        [input.memberId, input.sellerId],
      );
      const row = member.rows[0] as { id: string; user_id: string; role: AccountRole } | undefined;
      if (!row) throw new AccountError('not_found', 'Member not found.', 404);

      const owners = await tx.query(
        `SELECT count(*)::int AS count FROM auth.account_members
         WHERE seller_id = $1 AND role = 'owner' AND status = 'active'`,
        [input.sellerId],
      );
      const ownerCount = Number((owners.rows[0] as { count: number }).count) + 1;
      if (row.role === 'owner' && ownerCount <= 1) {
        throw new AccountError('last_owner', 'Keep at least one owner.', 409);
      }

      await tx.query(
        `UPDATE auth.account_members SET status = 'revoked', updated_at = now() WHERE id = $1`,
        [row.id],
      );
      await this.audit.record({
        actor: { type: 'seller', id: input.actorId },
        action: 'account.member.removed',
        subject: { type: 'seller_account', id: input.sellerId },
        outcome: 'success',
        summary: 'Removed an account member',
        traceId: input.traceId ?? null,
      });
    });
  }

  private async requireOwner(tx: AuthQueryable, sellerId: string, actorId: string): Promise<void> {
    const role =
      sellerId === actorId
        ? 'owner'
        : (
            (
              await tx.query(
                `SELECT role FROM auth.account_members
               WHERE seller_id = $1 AND user_id = $2 AND status = 'active'`,
                [sellerId, actorId],
              )
            ).rows[0] as { role: AccountRole } | undefined
          )?.role;
    if (role !== 'owner') {
      throw new AccountError('forbidden', 'Only an owner can manage members.', 403);
    }
  }
}
