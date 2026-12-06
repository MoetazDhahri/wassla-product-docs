export const OPS_ORDER_STATES = [
  'CREATED',
  'AWAITING_PAYMENT',
  'PAID_HELD',
  'SHIPPED',
  'DELIVERED_PENDING',
  'CONFIRMED',
  'RELEASED',
  'DISPUTED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
  'EXPIRED',
  'CANCELLED',
] as const;

export type OpsOrderState = (typeof OPS_ORDER_STATES)[number];
export type OpsRiskVerdict = 'ALLOW' | 'REVIEW' | 'BLOCK';
export type OpsCurrency = 'EUR' | 'TND';

export interface OpsOrderSummary {
  readonly id: string;
  readonly publicRef: string;
  readonly sellerId: string;
  readonly state: OpsOrderState;
  readonly itemTitle: string;
  readonly totalMinor: number;
  readonly currency: OpsCurrency;
  readonly riskVerdict: OpsRiskVerdict;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface OpsOrderEvent {
  readonly id: string;
  readonly orderSeq: number;
  readonly type: string;
  readonly fromState: string | null;
  readonly toState: string | null;
  readonly actorType: string;
  readonly actorId: string | null;
  readonly reasonCode: string | null;
  readonly occurredAt: Date;
}

export interface OpsLedgerLine {
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly amountMinor: number;
  readonly accountCode: string;
}

export interface OpsLedgerPosting {
  readonly id: string;
  readonly kind: string;
  readonly debitTotalMinor: number;
  readonly creditTotalMinor: number;
  readonly currency: OpsCurrency;
  readonly effectiveAt: Date;
  readonly lines: readonly OpsLedgerLine[];
}

export interface OpsOrderDetail extends OpsOrderSummary {
  readonly events: readonly OpsOrderEvent[];
  readonly postings: readonly OpsLedgerPosting[];
}

export interface OpsOrderFilter {
  readonly state?: OpsOrderState;
  readonly sellerId?: string;
  readonly minTotalMinor?: number;
  readonly maxTotalMinor?: number;
  readonly from?: Date;
  readonly to?: Date;
}

export const DEFAULT_ORDER_PAGE_SIZE = 25;
export const MAX_ORDER_PAGE_SIZE = 100;

export interface OpsOrderPage {
  readonly items: readonly OpsOrderSummary[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export class OpsOrderFilterError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'OpsOrderFilterError';
  }
}
