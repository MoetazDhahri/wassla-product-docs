/**
 * Wire shapes, matching `openapi/wassla-v1.yaml`.
 *
 * The read model uses camelCase internally; these mappers produce exactly the
 * JSON the contract describes, so a handler can `JSON.stringify` the result
 * without a second translation layer and without drifting from the schema.
 */

import type { Currency, DashboardSummary, OrderState, TransactionRow } from './types.ts';
import type { Page } from './transactions.ts';

/** `components.schemas.Transaction`. */
export interface TransactionView {
  order_id: string;
  public_ref: string;
  state: OrderState;
  total_minor: number;
  fee_minor: number | null;
  net_minor: number | null;
  currency: Currency;
  counterparty_first_name: string;
  created_at: string;
  updated_at: string;
  released_at?: string;
  receipt_url: string;
}

/** `components.schemas.TransactionList`. */
export interface TransactionListView {
  items: TransactionView[];
  next_cursor: string | null;
}

/** `components.schemas.Dashboard`. */
export interface DashboardView {
  currency: Currency;
  held_minor: number;
  released_minor: number;
  in_transit_minor: number;
  counts_by_state: Partial<Record<OrderState, number>>;
  updated_at: string;
}

export function toTransactionView(row: TransactionRow): TransactionView {
  return {
    order_id: row.orderId,
    public_ref: row.publicRef,
    state: row.state,
    total_minor: row.totalMinor,
    fee_minor: row.feeMinor,
    net_minor: row.netMinor,
    currency: row.currency,
    counterparty_first_name: row.buyerFirstName,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
    ...(row.releasedAt === undefined ? {} : { released_at: row.releasedAt.toISOString() }),
    receipt_url: row.receiptUrl,
  };
}

export function toTransactionListView(page: Page<TransactionRow>): TransactionListView {
  return {
    items: page.items.map(toTransactionView),
    next_cursor: page.nextCursor,
  };
}

export function toDashboardView(summary: DashboardSummary): DashboardView {
  return {
    currency: summary.currency,
    held_minor: summary.heldMinor,
    released_minor: summary.releasedMinor,
    in_transit_minor: summary.inTransitMinor,
    counts_by_state: summary.countsByState,
    updated_at: summary.updatedAt.toISOString(),
  };
}
