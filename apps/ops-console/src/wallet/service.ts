import type { AuditLog } from '@wassla/audit';
import { can, type StaffRole } from '@wassla/auth';

export type ReconciliationState = 'OPEN' | 'REVIEWED' | 'RESOLVED';

export interface ReconciliationMismatch {
  readonly id: string;
  readonly accountId: string;
  readonly accountLabel: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly occurredAt: Date;
  readonly state: ReconciliationState;
}

export interface FrozenAccount {
  readonly accountId: string;
  readonly accountLabel: string;
  readonly frozenSince: Date;
  readonly reason: string;
}

export interface WalletSnapshot {
  readonly mismatches: readonly ReconciliationMismatch[];
  readonly frozenAccounts: readonly FrozenAccount[];
  readonly reportedAt: Date;
}

export interface UnfreezeRequest {
  readonly id: string;
  readonly accountId: string;
  readonly requestedBy: string;
  readonly reason: string;
  readonly requestedAt: Date;
  readonly approvedBy: string | null;
  readonly approvedAt: Date | null;
}

/**
 * The reconciliation results are produced by the P1-044 job. This port keeps
 * the Ops view independent of the statement import until it lands.
 */
export interface ReconciliationSource {
  snapshot(): Promise<{ mismatches: ReconciliationMismatch[]; frozenAccounts: FrozenAccount[] }>;
  unfreeze(input: { accountId: string; reason: string; approverId: string }): Promise<void>;
}

export class WalletOpsError extends Error {
  constructor(
    readonly code: 'forbidden' | 'validation_failed' | 'not_found' | 'invalid_state',
    message: string,
    readonly status: 400 | 403 | 404 | 409,
  ) {
    super(message);
    this.name = 'WalletOpsError';
  }
}

/**
 * P2-044: the wallet view is read-only for support roles; unfreezing needs two
 * different admins and a reason, and every read/action is audited.
 */
export class OpsWalletService {
  private readonly requests = new Map<string, UnfreezeRequest>();

  constructor(
    private readonly source: ReconciliationSource,
    private readonly audit: Pick<AuditLog, 'record'>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async view(input: {
    staffId: string;
    role: StaffRole;
    traceId?: string | null;
  }): Promise<WalletSnapshot> {
    this.requireRead(input.role);
    const result = await this.source.snapshot();
    const reportedAt = this.clock();
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.wallet.viewed',
      subject: { type: 'wallet', id: 'reconciliation' },
      outcome: 'success',
      summary: 'Ops opened the wallet and reconciliation view',
      traceId: input.traceId ?? null,
    });
    return { ...result, reportedAt };
  }

  async requestUnfreeze(input: {
    accountId: string;
    reason: string;
    staffId: string;
    role: StaffRole;
    traceId?: string | null;
  }): Promise<UnfreezeRequest> {
    this.requireAdmin(input.role);
    const reason = input.reason.trim();
    if (reason.length < 10) {
      throw new WalletOpsError('validation_failed', 'Add a reason of at least 10 characters.', 400);
    }
    const frozen = await this.source.snapshot();
    const account = frozen.frozenAccounts.find((entry) => entry.accountId === input.accountId);
    if (!account) throw new WalletOpsError('not_found', 'Frozen account not found.', 404);
    const existing = [...this.requests.values()].find(
      (request) => request.accountId === input.accountId && request.approvedBy === null,
    );
    if (existing) {
      throw new WalletOpsError(
        'invalid_state',
        'This account already has an unfreeze request awaiting a second approver.',
        409,
      );
    }
    const request: UnfreezeRequest = {
      id: `ufr_${this.requests.size + 1}`,
      accountId: input.accountId,
      requestedBy: input.staffId,
      reason,
      requestedAt: this.clock(),
      approvedBy: null,
      approvedAt: null,
    };
    this.requests.set(request.id, request);
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'wallet.unfreeze.requested',
      subject: { type: 'wallet', id: input.accountId },
      outcome: 'success',
      summary: 'Unfreeze requested with a reason',
      traceId: input.traceId ?? null,
    });
    return request;
  }

  async approveUnfreeze(input: {
    requestId: string;
    approverId: string;
    role: StaffRole;
    traceId?: string | null;
  }): Promise<UnfreezeRequest> {
    this.requireAdmin(input.role);
    const request = this.requests.get(input.requestId);
    if (!request) throw new WalletOpsError('not_found', 'Unfreeze request not found.', 404);
    if (request.approvedBy !== null) {
      throw new WalletOpsError('invalid_state', 'This request is already approved.', 409);
    }
    if (request.requestedBy === input.approverId) {
      throw new WalletOpsError('forbidden', 'A second admin must approve the unfreeze.', 403);
    }
    await this.source.unfreeze({
      accountId: request.accountId,
      reason: request.reason,
      approverId: input.approverId,
    });
    const approved: UnfreezeRequest = {
      ...request,
      approvedBy: input.approverId,
      approvedAt: this.clock(),
    };
    this.requests.set(request.id, approved);
    await this.audit.record({
      actor: { type: 'staff', id: input.approverId },
      action: 'wallet.unfreeze.approved',
      subject: { type: 'wallet', id: request.accountId },
      outcome: 'success',
      summary: 'Second admin approved the unfreeze',
      traceId: input.traceId ?? null,
    });
    return approved;
  }

  listPending(): UnfreezeRequest[] {
    return [...this.requests.values()].filter((request) => request.approvedBy === null);
  }

  private requireRead(role: StaffRole): void {
    if (!can(role, 'sellers:read')) {
      throw new WalletOpsError('forbidden', 'Your role cannot open the wallet view.', 403);
    }
  }

  private requireAdmin(role: StaffRole): void {
    if (!can(role, 'config:write')) {
      throw new WalletOpsError('forbidden', 'Only admins can unfreeze an account.', 403);
    }
  }
}
