import type { AuditEntryInput } from '@wassla/audit';
import { filterOrders } from './filter.js';
import type {
  OpsOrderDetail,
  OpsOrderEvent,
  OpsOrderFilter,
  OpsOrderPage,
  OpsOrderSummary,
  OpsLedgerPosting,
} from './types.js';

export interface OpsAuditWriter {
  record(input: AuditEntryInput): Promise<{ id: string }>;
}

export type SeededOrderEvent = OpsOrderEvent & { readonly orderId: string };
export type SeededLedgerPosting = OpsLedgerPosting & { readonly orderId: string };

export interface OpsOrderSeed {
  readonly orders: readonly OpsOrderSummary[];
  readonly events: readonly SeededOrderEvent[];
  readonly postings: readonly SeededLedgerPosting[];
}

export interface OpsOrderRepository {
  list(input: { filter: OpsOrderFilter; limit: number; offset: number }): Promise<OpsOrderPage>;
  /** A detail read is an Ops access and must write an audit entry (BR-SEC-05). */
  getDetail(input: {
    orderId: string;
    staffId: string;
    traceId?: string | null;
  }): Promise<OpsOrderDetail | null>;
}

export class MemoryOpsAuditWriter implements OpsAuditWriter {
  readonly entries: AuditEntryInput[] = [];

  async record(input: AuditEntryInput): Promise<{ id: string }> {
    this.entries.push(input);
    return { id: `audit-${this.entries.length}` };
  }
}

export class InMemoryOpsOrderRepository implements OpsOrderRepository {
  constructor(
    private readonly seed: OpsOrderSeed,
    private readonly audit: OpsAuditWriter,
  ) {}

  async list(input: {
    filter: OpsOrderFilter;
    limit: number;
    offset: number;
  }): Promise<OpsOrderPage> {
    const filtered = filterOrders(this.seed.orders, input.filter);
    return {
      items: filtered.slice(input.offset, input.offset + input.limit),
      total: filtered.length,
      limit: input.limit,
      offset: input.offset,
    };
  }

  async getDetail(input: {
    orderId: string;
    staffId: string;
    traceId?: string | null;
  }): Promise<OpsOrderDetail | null> {
    const order = this.seed.orders.find((item) => item.id === input.orderId);
    if (!order) return null;

    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.order.viewed',
      subject: { type: 'order', id: order.id },
      outcome: 'success',
      summary: `Viewed order ${order.publicRef}`,
      traceId: input.traceId ?? null,
    });

    return {
      ...order,
      events: this.seed.events.filter((event) => event.orderId === order.id),
      postings: this.seed.postings.filter((posting) => posting.orderId === order.id),
    };
  }
}
