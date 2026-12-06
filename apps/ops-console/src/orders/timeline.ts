import type { OpsOrderEvent, OpsOrderState } from './types.js';

/** Every event in the order's real sequence, oldest first (P2-017). */
export function orderTimeline(events: readonly OpsOrderEvent[]): OpsOrderEvent[] {
  return [...events].sort(
    (left, right) =>
      left.occurredAt.getTime() - right.occurredAt.getTime() || left.orderSeq - right.orderSeq,
  );
}

export function actorLabel(event: OpsOrderEvent): string {
  return event.actorId ? `${event.actorType} ${event.actorId}` : event.actorType;
}

export function transitionLabel(fromState: string | null, toState: string | null): string {
  if (fromState && toState) return `${fromState} -> ${toState}`;
  return toState ?? fromState ?? '';
}

export function isKnownOrderState(value: string): value is OpsOrderState {
  return [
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
  ].includes(value);
}
