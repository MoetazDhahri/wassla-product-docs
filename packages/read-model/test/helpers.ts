import type { OrderEvent, OrderEventRecord, OrderSnapshot, OrderState } from '../src/index.ts';

export const T0 = new Date('2026-12-01T10:00:00Z');

export function snapshot(overrides: Partial<OrderSnapshot> = {}): OrderSnapshot {
  const orderId = overrides.orderId ?? 'order-1';
  return {
    orderId,
    publicRef: `WS-${orderId
      .replace(/[^a-z0-9]/gi, '')
      .slice(-6)
      .toUpperCase()}`,
    sellerId: 'seller-1',
    currency: 'EUR',
    unitPriceMinor: 7_000,
    quantity: 1,
    shippingMinor: 1_000,
    totalMinor: 8_000,
    buyerFirstName: 'Claire',
    createdAt: T0,
    ...overrides,
  };
}

export function created(order: OrderSnapshot = snapshot()): OrderEventRecord {
  return {
    orderId: order.orderId,
    sequence: 1,
    event: 'order.created',
    state: 'CREATED',
    occurredAt: order.createdAt,
    order,
  };
}

export function step(
  orderId: string,
  sequence: number,
  event: OrderEvent,
  state: OrderState,
  occurredAt: Date,
  extra: Partial<OrderEventRecord> = {},
): OrderEventRecord {
  return { orderId, sequence, event, state, occurredAt, ...extra };
}

export function at(minutes: number): Date {
  return new Date(T0.getTime() + minutes * 60_000);
}

/** created → paid → released, the common demo path. */
export function releasedOrder(orderId = 'order-1'): OrderEventRecord[] {
  const order = snapshot({ orderId });
  return [
    created(order),
    step(orderId, 2, 'order.paid', 'PAID_HELD', at(1)),
    step(orderId, 3, 'order.shipped', 'SHIPPED', at(60)),
    step(orderId, 4, 'order.delivery.signalled', 'DELIVERED_PENDING', at(1_440)),
    step(orderId, 5, 'order.confirmed', 'CONFIRMED', at(1_500)),
    step(orderId, 6, 'order.released', 'RELEASED', at(1_560), {
      releasedAmountMinor: 8_000,
      feeMinor: 320,
      netMinor: 7_680,
    }),
  ];
}

/** Deterministic shuffle so a failure is reproducible. */
export function shuffle<T>(items: readonly T[], seed = 42): T[] {
  const random = (() => {
    let state = seed >>> 0;
    return () => {
      state = (state * 1_664_525 + 1_013_904_223) >>> 0;
      return state / 0x1_0000_0000;
    };
  })();

  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = copy[index] as T;
    copy[index] = copy[swap] as T;
    copy[swap] = current;
  }
  return copy;
}
