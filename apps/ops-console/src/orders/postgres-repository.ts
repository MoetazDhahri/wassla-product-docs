import { AuditLog } from '@wassla/audit';
import type { Pool } from 'pg';
import type { OpsOrderRepository, OpsAuditWriter } from './repository.js';
import type {
  OpsCurrency,
  OpsLedgerLine,
  OpsLedgerPosting,
  OpsOrderDetail,
  OpsOrderEvent,
  OpsOrderFilter,
  OpsOrderPage,
  OpsOrderState,
  OpsOrderSummary,
  OpsRiskVerdict,
} from './types.js';

interface OrderRow {
  readonly id: string;
  readonly public_ref: string;
  readonly seller_id: string;
  readonly state: OpsOrderState;
  readonly item_title: string;
  readonly total_minor: string | number;
  readonly currency: OpsCurrency;
  readonly risk_verdict: OpsRiskVerdict;
  readonly created_at: Date;
  readonly updated_at: Date;
}

interface EventRow {
  readonly id: string;
  readonly order_seq: number;
  readonly type: string;
  readonly from_state: string | null;
  readonly to_state: string | null;
  readonly actor_type: string;
  readonly actor_id: string | null;
  readonly reason_code: string | null;
  readonly occurred_at: Date;
}

interface PostingRow {
  readonly id: string;
  readonly kind: string;
  readonly debit_total_minor: string | number;
  readonly credit_total_minor: string | number;
  readonly currency: OpsCurrency;
  readonly effective_at: Date;
  readonly direction: 'DEBIT' | 'CREDIT' | null;
  readonly amount_minor: string | number | null;
  readonly account_code: string | null;
}

function minor(value: string | number, field: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid ${field} returned by the database.`);
  }
  return parsed;
}

function toSummary(row: OrderRow): OpsOrderSummary {
  return {
    id: row.id,
    publicRef: row.public_ref,
    sellerId: row.seller_id,
    state: row.state,
    itemTitle: row.item_title,
    totalMinor: minor(row.total_minor, 'total_minor'),
    currency: row.currency,
    riskVerdict: row.risk_verdict,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function whereFor(filter: OpsOrderFilter): { clause: string; values: unknown[] } {
  const values: unknown[] = [];
  const clauses: string[] = [];
  const bind = (value: unknown): string => {
    values.push(value);
    return `$${values.length}`;
  };

  if (filter.state !== undefined) clauses.push(`state = ${bind(filter.state)}`);
  if (filter.sellerId !== undefined) clauses.push(`seller_id = ${bind(filter.sellerId)}`);
  if (filter.minTotalMinor !== undefined) {
    clauses.push(`total_minor >= ${bind(filter.minTotalMinor)}`);
  }
  if (filter.maxTotalMinor !== undefined) {
    clauses.push(`total_minor <= ${bind(filter.maxTotalMinor)}`);
  }
  if (filter.from !== undefined) clauses.push(`created_at >= ${bind(filter.from)}`);
  if (filter.to !== undefined) clauses.push(`created_at <= ${bind(filter.to)}`);

  return {
    clause: clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '',
    values,
  };
}

const ORDER_COLUMNS = `id, public_ref, seller_id, state, item_title, total_minor,
  currency, risk_verdict, created_at, updated_at`;

/** Read-only Ops order queries over the money schema (P2-017). */
export class PgOpsOrderRepository implements OpsOrderRepository {
  private readonly audit: Pick<OpsAuditWriter, 'record'>;

  constructor(
    private readonly pool: Pool,
    audit?: OpsAuditWriter,
  ) {
    this.audit =
      audit ??
      new AuditLog({
        query: (text, values) => this.pool.query(text, values ? [...values] : undefined),
      });
  }

  async list(input: {
    filter: OpsOrderFilter;
    limit: number;
    offset: number;
  }): Promise<OpsOrderPage> {
    const { clause, values } = whereFor(input.filter);
    const count = await this.pool.query(
      `SELECT count(*)::int AS count FROM money.orders ${clause}`,
      values,
    );
    const rows = await this.pool.query(
      `SELECT ${ORDER_COLUMNS}
       FROM money.orders
       ${clause}
       ORDER BY created_at DESC, id DESC
       LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, input.limit, input.offset],
    );

    return {
      items: (rows.rows as OrderRow[]).map(toSummary),
      total: Number((count.rows[0] as { count: number }).count),
      limit: input.limit,
      offset: input.offset,
    };
  }

  async getDetail(input: {
    orderId: string;
    staffId: string;
    traceId?: string | null;
  }): Promise<OpsOrderDetail | null> {
    const orderResult = await this.pool.query(
      `SELECT ${ORDER_COLUMNS} FROM money.orders WHERE id = $1`,
      [input.orderId],
    );
    const order = orderResult.rows[0] as OrderRow | undefined;
    if (!order) return null;

    const eventResult = await this.pool.query(
      `SELECT id, order_seq, type, from_state, to_state, actor_type, actor_id,
              reason_code, occurred_at
       FROM money.order_events
       WHERE order_id = $1
       ORDER BY occurred_at, order_seq`,
      [input.orderId],
    );
    const postingResult = await this.pool.query(
      `SELECT p.id, p.kind, p.debit_total_minor, p.credit_total_minor, p.currency,
              p.effective_at, l.direction, l.amount_minor, a.code AS account_code
       FROM money.ledger_postings p
       LEFT JOIN money.ledger_lines l ON l.posting_id = p.id
       LEFT JOIN money.ledger_accounts a ON a.id = l.account_id
       WHERE p.order_id = $1
       ORDER BY p.effective_at, p.ledger_seq, l.line_no`,
      [input.orderId],
    );

    const postings = new Map<string, OpsLedgerPosting & { lines: OpsLedgerLine[] }>();
    for (const row of postingResult.rows as PostingRow[]) {
      let posting = postings.get(row.id);
      if (!posting) {
        posting = {
          id: row.id,
          kind: row.kind,
          debitTotalMinor: minor(row.debit_total_minor, 'debit_total_minor'),
          creditTotalMinor: minor(row.credit_total_minor, 'credit_total_minor'),
          currency: row.currency,
          effectiveAt: row.effective_at,
          lines: [],
        };
        postings.set(row.id, posting);
      }
      if (row.direction && row.amount_minor !== null && row.account_code) {
        posting.lines.push({
          direction: row.direction,
          amountMinor: minor(row.amount_minor, 'amount_minor'),
          accountCode: row.account_code,
        });
      }
    }

    await this.audit.record({
      actor: { type: 'staff', id: input.staffId },
      action: 'ops.order.viewed',
      subject: { type: 'order', id: order.id },
      outcome: 'success',
      summary: `Viewed order ${order.public_ref}`,
      traceId: input.traceId ?? null,
    });

    const events: OpsOrderEvent[] = (eventResult.rows as EventRow[]).map((row) => ({
      id: row.id,
      orderSeq: row.order_seq,
      type: row.type,
      fromState: row.from_state,
      toState: row.to_state,
      actorType: row.actor_type,
      actorId: row.actor_id,
      reasonCode: row.reason_code,
      occurredAt: row.occurred_at,
    }));

    return {
      ...toSummary(order),
      events,
      postings: [...postings.values()],
    };
  }
}
