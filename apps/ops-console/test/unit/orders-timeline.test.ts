import { describe, expect, it } from 'vitest';
import { actorLabel, orderTimeline, transitionLabel, type OpsOrderEvent } from '../../src/index.js';

function event(
  orderSeq: number,
  occurredAt: string,
  overrides: Partial<OpsOrderEvent> = {},
): OpsOrderEvent {
  return {
    id: `event-${orderSeq}`,
    orderSeq,
    type: `event.${orderSeq}`,
    fromState: null,
    toState: 'PAID_HELD',
    actorType: 'SYSTEM',
    actorId: null,
    reasonCode: null,
    occurredAt: new Date(occurredAt),
    ...overrides,
  };
}

describe('order timeline', () => {
  it('orders by time and then by the order sequence', () => {
    const events = [
      event(3, '2026-12-01T10:03:00.000Z'),
      event(1, '2026-12-01T10:01:00.000Z'),
      event(2, '2026-12-01T10:01:00.000Z'),
    ];
    expect(orderTimeline(events).map((item) => item.orderSeq)).toEqual([1, 2, 3]);
  });

  it('labels the actor and the transition', () => {
    const actor = event(1, '2026-12-01T10:00:00.000Z', {
      actorType: 'staff',
      actorId: 'staff-1',
    });
    expect(actorLabel(actor)).toBe('staff staff-1');
    expect(transitionLabel('PAID_HELD', 'SHIPPED')).toBe('PAID_HELD -> SHIPPED');
    expect(transitionLabel(null, 'CREATED')).toBe('CREATED');
  });

  it('does not mutate the input', () => {
    const events = [event(2, '2026-12-01T10:02:00.000Z'), event(1, '2026-12-01T10:01:00.000Z')];
    orderTimeline(events);
    expect(events.map((item) => item.orderSeq)).toEqual([2, 1]);
  });
});
