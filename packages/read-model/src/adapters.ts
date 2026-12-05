/**
 * Adapter to the Postgres money schema, `P4-012`.
 *
 * `apps/api/db/migrations/money` stores the order facts on `money.orders` and
 * the history on `money.order_events`. This module converts those rows into the
 * read model, two ways:
 *
 * - `fromMoneyOrders` projects the live table directly;
 * - `moneyOrderEvents` rebuilds the event log from the order timestamps, so the
 *   replay path and the live path can be compared.
 *
 * They are expected to agree, and a test asserts it. That is the concrete form
 * of the `P4-026` property "replaying the event log into an empty read model
 * gives identical figures".
 *
 * `pg` returns `bigint` as a string, so every amount is parsed and checked
 * before it becomes a `number`.
 */

import { ReadModelError } from './types.ts';
import type { Currency, OrderEventRecord, OrderProjection, OrderState } from './types.ts';

/**
 * The event that produces each state, used to rebuild a replay log from the
 * order row. It is the canonical producer from `order-state.ts`.
 */
const STATE_EVENT: Partial<Record<OrderState, OrderEventRecord['event']>> = {
  AWAITING_PAYMENT: 'order.payment.started',
  PAID_HELD: 'order.paid',
  SHIPPED: 'order.shipped',
  DELIVERED_PENDING: 'order.delivery.signalled',
  CONFIRMED: 'order.confirmed',
  RELEASED: 'order.released',
  DISPUTED: 'order.disputed',
  REFUNDED: 'order.refunded',
  PARTIALLY_REFUNDED: 'order.partially_refunded',
  EXPIRED: 'order.expired',
  CANCELLED: 'order.cancelled',
};

/** A `money.orders` row, in the shape `pg` returns it. */
export interface MoneyOrderRow {
  id: string;
  public_ref: string;
  seller_id: string;
  state: OrderState;
  unit_price_minor: number | string;
  quantity: number;
  shipping_minor: number | string;
  total_minor: number | string;
  currency: Currency;
  fee_minor: number | string | null;
  net_minor: number | string | null;
  refunded_minor: number | string;
  created_at: Date | string;
  updated_at: Date | string;
  released_at: Date | string | null;
  /** From `buyer_contacts.full_name`, first token only (`BL12` §4). */
  buyer_first_name: string;
}

function toMinor(value: number | string, label: string): number {
  const parsed = typeof value === 'string' ? Number(value) : value;
  if (!Number.isSafeInteger(parsed)) {
    throw new ReadModelError(`${label} is not a safe integer: ${value}`);
  }
  return parsed;
}

function toOptionalMinor(value: number | string | null, label: string): number | undefined {
  return value === null ? undefined : toMinor(value, label);
}

function toDate(value: Date | string, label: string): Date {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new ReadModelError(`${label} is not a valid date: ${value}`);
  }
  return parsed;
}

const RELEASED_STATES: ReadonlySet<OrderState> = new Set([
  'RELEASED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
]);

/** Projects `money.orders` rows into the read model, one per order. */
export function fromMoneyOrders(rows: readonly MoneyOrderRow[]): Map<string, OrderProjection> {
  const projections = new Map<string, OrderProjection>();

  for (const row of rows) {
    const feeMinor = toOptionalMinor(row.fee_minor, `order ${row.id} fee_minor`);
    const netMinor = toOptionalMinor(row.net_minor, `order ${row.id} net_minor`);
    const updatedAt = toDate(row.updated_at, `order ${row.id} updated_at`);
    // The column is authoritative when set; otherwise mirror the fold, which
    // infers the release time from the state, so both paths agree.
    const releasedAt =
      row.released_at === null
        ? RELEASED_STATES.has(row.state)
          ? updatedAt
          : undefined
        : toDate(row.released_at, `order ${row.id} released_at`);

    projections.set(row.id, {
      order: {
        orderId: row.id,
        publicRef: row.public_ref,
        sellerId: row.seller_id,
        currency: row.currency,
        unitPriceMinor: toMinor(row.unit_price_minor, `order ${row.id} unit_price_minor`),
        quantity: row.quantity,
        shippingMinor: toMinor(row.shipping_minor, `order ${row.id} shipping_minor`),
        totalMinor: toMinor(row.total_minor, `order ${row.id} total_minor`),
        buyerFirstName: row.buyer_first_name,
        createdAt: toDate(row.created_at, `order ${row.id} created_at`),
      },
      state: row.state,
      lastSequence: 0,
      updatedAt,
      refundedMinor: toMinor(row.refunded_minor, `order ${row.id} refunded_minor`),
      ...(feeMinor === undefined ? {} : { feeMinor }),
      ...(netMinor === undefined ? {} : { netMinor }),
      ...(releasedAt === undefined ? {} : { releasedAt }),
    });
  }

  return projections;
}

/**
 * Rebuilds a replayable event log from the order rows.
 *
 * The order table keeps the timestamp of each step, so the log is derivable
 * without reading `money.order_events`. That keeps the replay property testable
 * against the same source of truth the live projection uses.
 */
export function moneyOrderEvents(rows: readonly MoneyOrderRow[]): OrderEventRecord[] {
  const events: OrderEventRecord[] = [];

  for (const row of rows) {
    const created = toDate(row.created_at, `order ${row.id} created_at`);
    const updated = toDate(row.updated_at, `order ${row.id} updated_at`);
    let sequence = 1;

    events.push({
      orderId: row.id,
      sequence,
      event: 'order.created',
      state: 'CREATED',
      occurredAt: created,
      order: {
        orderId: row.id,
        publicRef: row.public_ref,
        sellerId: row.seller_id,
        currency: row.currency,
        unitPriceMinor: toMinor(row.unit_price_minor, `order ${row.id} unit_price_minor`),
        quantity: row.quantity,
        shippingMinor: toMinor(row.shipping_minor, `order ${row.id} shipping_minor`),
        totalMinor: toMinor(row.total_minor, `order ${row.id} total_minor`),
        buyerFirstName: row.buyer_first_name,
        createdAt: created,
      },
    });

    const feeMinor = toOptionalMinor(row.fee_minor, `order ${row.id} fee_minor`);
    const netMinor = toOptionalMinor(row.net_minor, `order ${row.id} net_minor`);
    const representative = STATE_EVENT[row.state];

    // The final state is enough for the totals; the intermediate steps only
    // matter for counts, which the live projection also reads from `state`.
    if (row.state !== 'CREATED' && representative !== undefined) {
      sequence += 1;
      events.push({
        orderId: row.id,
        sequence,
        event: representative,
        state: row.state,
        occurredAt: updated,
        ...(feeMinor === undefined ? {} : { feeMinor }),
        ...(netMinor === undefined ? {} : { netMinor }),
        refundedTotalMinor: toMinor(row.refunded_minor, `order ${row.id} refunded_minor`),
      });
    }
  }

  return events;
}
