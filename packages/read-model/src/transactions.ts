/**
 * Transaction history, filters and receipt data, `P4-012` and `P4-019`.
 *
 * `buildTransactions` turns projections into rows; `filterTransactions` applies
 * the documented filters; `paginateTransactions` slices them with the opaque
 * cursor the contract uses. `receiptFor` returns the fields a receipt needs.
 */

import type { OrderProjection, ReceiptData, TransactionRow } from './types.ts';

export interface ReadModelOptions {
  /** Base for `receiptUrl`; the endpoint itself is `P4-019`. */
  receiptBaseUrl?: string;
}

const DEFAULT_RECEIPT_BASE_URL = 'https://wassla.example/receipts';

function receiptUrl(baseUrl: string, publicRef: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${encodeURIComponent(publicRef)}`;
}

/** One row per order, newest first, with a stable tie-break on the id. */
export function buildTransactions(
  projections: Iterable<OrderProjection>,
  options: ReadModelOptions = {},
): TransactionRow[] {
  const baseUrl = options.receiptBaseUrl ?? DEFAULT_RECEIPT_BASE_URL;

  return [...projections]
    .map((projection): TransactionRow => {
      const { order } = projection;
      return {
        orderId: order.orderId,
        publicRef: order.publicRef,
        state: projection.state,
        totalMinor: order.totalMinor,
        feeMinor: projection.feeMinor ?? null,
        netMinor: projection.netMinor ?? null,
        currency: order.currency,
        buyerFirstName: order.buyerFirstName,
        createdAt: order.createdAt,
        updatedAt: projection.updatedAt,
        ...(projection.releasedAt === undefined ? {} : { releasedAt: projection.releasedAt }),
        receiptUrl: receiptUrl(baseUrl, order.publicRef),
      };
    })
    .sort(
      (left, right) =>
        right.createdAt.getTime() - left.createdAt.getTime() ||
        left.orderId.localeCompare(right.orderId),
    );
}

export interface TransactionFilter {
  state?: TransactionRow['state'];
  /** Only orders created on or after this instant. */
  from?: Date;
  /** Only orders created on or before this instant. */
  to?: Date;
  /** Matches the public reference or the buyer's first name, case-insensitively. */
  search?: string;
}

/** Applies the filters of `GET /v1/transactions` in any combination. */
export function filterTransactions(
  rows: readonly TransactionRow[],
  filter: TransactionFilter,
): TransactionRow[] {
  const search = filter.search?.trim().toLowerCase();

  return rows.filter((row) => {
    if (filter.state !== undefined && row.state !== filter.state) return false;
    if (filter.from !== undefined && row.createdAt.getTime() < filter.from.getTime()) return false;
    if (filter.to !== undefined && row.createdAt.getTime() > filter.to.getTime()) return false;
    if (search !== undefined && search.length > 0) {
      const haystack = `${row.publicRef} ${row.buyerFirstName}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

export interface PageInput {
  /** Defaults to 25, capped at 100 (`BL11` §5 pagination). */
  limit?: number;
  /** The `orderId` of the last row of the previous page. */
  cursor?: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Cursor pagination over an already sorted list. */
export function paginateTransactions(
  rows: readonly TransactionRow[],
  input: PageInput = {},
): Page<TransactionRow> {
  const limit = Math.min(Math.max(input.limit ?? 25, 1), 100);

  let start = 0;
  if (input.cursor !== undefined && input.cursor.length > 0) {
    const index = rows.findIndex((row) => row.orderId === input.cursor);
    start = index === -1 ? 0 : index + 1;
  }

  const items = rows.slice(start, start + limit);
  const hasMore = start + items.length < rows.length;
  const last = items[items.length - 1];

  return {
    items,
    nextCursor: hasMore && last ? last.orderId : null,
  };
}

/**
 * The receipt fields of `P4-019`. A refunded order reports `refundedMinor`, so
 * the receipt can show the refund lines, and the net already reflects the
 * amount the seller kept.
 */
export function receiptFor(projection: OrderProjection): ReceiptData {
  const { order } = projection;

  return {
    orderId: order.orderId,
    publicRef: order.publicRef,
    state: projection.state,
    currency: order.currency,
    unitPriceMinor: order.unitPriceMinor,
    quantity: order.quantity,
    shippingMinor: order.shippingMinor,
    totalMinor: order.totalMinor,
    feeMinor: projection.feeMinor ?? null,
    netMinor: projection.netMinor ?? null,
    refundedMinor: projection.refundedMinor,
    createdAt: order.createdAt,
    ...(projection.releasedAt === undefined ? {} : { releasedAt: projection.releasedAt }),
  };
}
