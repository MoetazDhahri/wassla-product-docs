/**
 * Read model types, `P4-012` and `P4-013`.
 *
 * The read model is a pure fold over the order event log (`P1-017`): the same
 * events always produce the same rows and the same totals, and replaying the
 * log into an empty model is identical to the live one. That is the acceptance
 * property of `P4-026`.
 *
 * Only types are imported from `@wassla/domain`. They are erased at compile
 * time, so this package never loads another package at runtime.
 */

import type { CurrencyCode, OrderEvent, OrderState } from '@wassla/domain';

export type { OrderEvent, OrderState };

/** The domain's `CurrencyCode`, named for this package's API. */
export type Currency = CurrencyCode;

/** The immutable facts an order starts with, carried on `order.created`. */
export interface OrderSnapshot {
  orderId: string;
  /** Short human reference, 10 characters (`BL11` §6). */
  publicRef: string;
  sellerId: string;
  currency: Currency;
  unitPriceMinor: number;
  quantity: number;
  shippingMinor: number;
  /** Price × quantity + shipping (`BR-ORD-10`). */
  totalMinor: number;
  /** First name only: the seller never sees the full buyer identity (`BL12` §4). */
  buyerFirstName: string;
  createdAt: Date;
}

/**
 * One row of the append-only order event log, as P1 writes it.
 *
 * `sequence` is per order and monotonic. The fold sorts by it, so an event that
 * arrives out of order is placed correctly instead of corrupting the totals.
 */
export interface OrderEventRecord {
  orderId: string;
  sequence: number;
  event: OrderEvent;
  /** The state after the event, as recorded by the writer. */
  state: OrderState;
  occurredAt: Date;
  /** Present on `order.created`. */
  order?: OrderSnapshot;
  /** Gross amount released, on `order.released`. */
  releasedAmountMinor?: number;
  /** Fee and net, on `order.released`. */
  feeMinor?: number;
  netMinor?: number;
  /** The cumulative refunded amount at the time of the event. */
  refundedTotalMinor?: number;
}

/** The current state of one order, folded from its events. */
export interface OrderProjection {
  order: OrderSnapshot;
  state: OrderState;
  lastSequence: number;
  updatedAt: Date;
  /** Cumulative refunded amount; never above the total. */
  refundedMinor: number;
  /** Fee taken at release, when the order was released. */
  feeMinor?: number;
  /** Net credited to the seller at release. */
  netMinor?: number;
  releasedAt?: Date;
}

/** One row of `GET /v1/transactions`. */
export interface TransactionRow {
  orderId: string;
  publicRef: string;
  state: OrderState;
  totalMinor: number;
  /** Null until the order is released. */
  feeMinor: number | null;
  /** Null until the order is released. */
  netMinor: number | null;
  currency: Currency;
  buyerFirstName: string;
  createdAt: Date;
  updatedAt: Date;
  releasedAt?: Date;
  receiptUrl: string;
}

/** `GET /v1/dashboard`, for one currency. */
export interface DashboardSummary {
  currency: Currency;
  /** Paid, confirmed or disputed: the partner still holds the money. */
  heldMinor: number;
  /** Shipped or delivered: the money is held and on its way. */
  inTransitMinor: number;
  /** Released to the seller, net of refunds. */
  releasedMinor: number;
  countsByState: Partial<Record<OrderState, number>>;
  updatedAt: Date;
}

/** The receipt fields of `P4-019`. */
export interface ReceiptData {
  orderId: string;
  publicRef: string;
  state: OrderState;
  currency: Currency;
  unitPriceMinor: number;
  quantity: number;
  shippingMinor: number;
  totalMinor: number;
  feeMinor: number | null;
  netMinor: number | null;
  refundedMinor: number;
  createdAt: Date;
  releasedAt?: Date;
}

/** Raised on an event log that cannot be folded. */
export class ReadModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReadModelError';
  }
}
