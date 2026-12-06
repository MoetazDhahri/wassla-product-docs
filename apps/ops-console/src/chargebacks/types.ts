export type ChargebackStatus = 'OPEN' | 'EVIDENCE_DUE' | 'WON' | 'LOST';

export const CHARGEBACK_STATUS_LABELS: Record<ChargebackStatus, string> = {
  OPEN: 'Open',
  EVIDENCE_DUE: 'Evidence due',
  WON: 'Won',
  LOST: 'Lost',
};

export interface ConfirmationLogEntry {
  readonly occurredAt: Date;
  readonly actor: 'BUYER' | 'SELLER' | 'COURIER' | 'SYSTEM';
  readonly summary: string;
}

export interface Chargeback {
  readonly id: string;
  readonly orderRef: string;
  readonly sellerId: string;
  readonly amountMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly status: ChargebackStatus;
  readonly receivedAt: Date;
  readonly responseDueAt: Date;
  readonly confirmationLog: readonly ConfirmationLogEntry[];
}

export interface SellerReceivable {
  readonly sellerId: string;
  readonly balanceMinor: number;
  readonly currency: 'EUR' | 'TND';
  readonly withdrawalBlocked: boolean;
  readonly blockedReason: string | null;
}

export interface ChargebackDetail {
  readonly chargeback: Chargeback;
  readonly receivable: SellerReceivable;
}

/**
 * Chargebacks and receivables are produced by the P1-046/P1-047 work. Keeping
 * them behind a port lets the Ops queue land without the partner integration.
 */
export interface ChargebackSource {
  list(): Promise<Chargeback[]>;
  get(chargebackId: string): Promise<ChargebackDetail | null>;
}
