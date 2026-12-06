import type { AuditLog } from '@wassla/audit';
import { can, type StaffRole } from '@wassla/auth';
import type { ChargebackDetail, ChargebackSource } from './types.js';

export class ChargebackOpsError extends Error {
  constructor(
    readonly code: 'forbidden' | 'not_found',
    message: string,
    readonly status: 403 | 404,
  ) {
    super(message);
    this.name = 'ChargebackOpsError';
  }
}

export interface EvidencePack {
  readonly filename: string;
  readonly contentType: 'text/plain';
  readonly body: string;
}

function money(amountMinor: number, currency: string): string {
  return `${currency} ${(amountMinor / 100).toFixed(2)}`;
}

/**
 * P2-039: chargebacks with the buyer confirmation log, the seller receivable
 * and the withdrawal-block state. Every queue/detail read and export is audited.
 */
export class ChargebackService {
  constructor(
    private readonly source: ChargebackSource,
    private readonly audit: Pick<AuditLog, 'record'>,
  ) {}

  async list(input: { staffId: string; role: StaffRole; traceId?: string | null }) {
    this.requireRead(input.role);
    const items = await this.source.list();
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.chargeback.queue_viewed',
      subject: { type: 'chargeback', id: 'queue' },
      outcome: 'success',
      summary: 'Ops opened the chargeback queue',
      traceId: input.traceId ?? null,
    });
    return items;
  }

  async get(input: {
    chargebackId: string;
    staffId: string;
    role: StaffRole;
    traceId?: string | null;
  }): Promise<ChargebackDetail> {
    this.requireRead(input.role);
    const detail = await this.source.get(input.chargebackId);
    if (!detail) throw new ChargebackOpsError('not_found', 'Chargeback not found.', 404);
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.chargeback.viewed',
      subject: { type: 'chargeback', id: input.chargebackId },
      outcome: 'success',
      summary: 'Ops opened a chargeback evidence pack',
      traceId: input.traceId ?? null,
    });
    return detail;
  }

  async exportEvidencePack(input: {
    chargebackId: string;
    staffId: string;
    role: StaffRole;
    traceId?: string | null;
  }): Promise<EvidencePack> {
    const detail = await this.get(input);
    const lines = [
      'Wassla chargeback evidence pack',
      `Chargeback: ${detail.chargeback.id}`,
      `Order: ${detail.chargeback.orderRef}`,
      `Seller: ${detail.chargeback.sellerId}`,
      `Amount: ${money(detail.chargeback.amountMinor, detail.chargeback.currency)}`,
      `Status: ${detail.chargeback.status}`,
      `Received: ${detail.chargeback.receivedAt.toISOString()}`,
      `Response due: ${detail.chargeback.responseDueAt.toISOString()}`,
      `Receivable: ${money(detail.receivable.balanceMinor, detail.receivable.currency)}`,
      `Withdrawals blocked: ${detail.receivable.withdrawalBlocked ? 'yes' : 'no'}`,
      '',
      'Buyer confirmation log',
      ...detail.chargeback.confirmationLog.map(
        (entry) =>
          `${entry.occurredAt.toISOString()} | ${entry.actor} | ${entry.summary.replaceAll('|', '/')}`,
      ),
      '',
    ];
    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.chargeback.evidence_exported',
      subject: { type: 'chargeback', id: input.chargebackId },
      outcome: 'success',
      summary: 'Ops exported the chargeback evidence pack',
      traceId: input.traceId ?? null,
    });
    return {
      filename: `chargeback-${detail.chargeback.orderRef}.txt`,
      contentType: 'text/plain',
      body: lines.join('\n'),
    };
  }

  private requireRead(role: StaffRole): void {
    if (!can(role, 'disputes:read')) {
      throw new ChargebackOpsError('forbidden', 'Your role cannot open chargebacks.', 403);
    }
  }
}
