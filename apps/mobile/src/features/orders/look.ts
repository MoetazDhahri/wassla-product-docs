import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

interface StateLook {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

/** How each order state is shown: a symbol and plain words, on a tint. Never colour alone. */
const ORDER_STATE: Record<string, StateLook> = {
  CREATED: { tone: 'neutral', glyph: '○', labelKey: 'orders.state.CREATED' },
  AWAITING_PAYMENT: { tone: 'warning', glyph: '◷', labelKey: 'orders.state.AWAITING_PAYMENT' },
  PAID_HELD: { tone: 'success', glyph: '●', labelKey: 'orders.state.PAID_HELD' },
  SHIPPED: { tone: 'success', glyph: '▸', labelKey: 'orders.state.SHIPPED' },
  DELIVERED_PENDING: { tone: 'warning', glyph: '◷', labelKey: 'orders.state.DELIVERED_PENDING' },
  CONFIRMED: { tone: 'success', glyph: '✓', labelKey: 'orders.state.CONFIRMED' },
  RELEASED: { tone: 'success', glyph: '✓', labelKey: 'orders.state.RELEASED' },
  DISPUTED: { tone: 'danger', glyph: '!', labelKey: 'orders.state.DISPUTED' },
  REFUNDED: { tone: 'neutral', glyph: '↺', labelKey: 'orders.state.REFUNDED' },
  CANCELLED: { tone: 'neutral', glyph: '✕', labelKey: 'orders.state.CANCELLED' },
  EXPIRED: { tone: 'neutral', glyph: '◷', labelKey: 'orders.state.EXPIRED' },
};

const UNKNOWN_STATE: StateLook = {
  tone: 'neutral',
  glyph: '○',
  labelKey: 'orders.state.CREATED',
};

/** A state the app does not know yet (the contract may grow) is shown neutral, not hidden. */
export function orderStateLook(state: string): StateLook {
  return ORDER_STATE[state] ?? UNKNOWN_STATE;
}

/**
 * The money line under the chip (`BR-UX-02`, P3-014): what happens next, in one
 * sentence. The catalog sentences for some states carry a deadline, but the
 * seller `Order` carries no ship-by or confirmation deadline yet, so those
 * clauses are left out rather than invented. REFUNDED reuses the receipt
 * sentence so the two can never drift.
 */
const NEXT_LINE: Record<string, MessageKey> = {
  CREATED: 'orders.detail.next.CREATED',
  AWAITING_PAYMENT: 'orders.detail.next.AWAITING_PAYMENT',
  PAID_HELD: 'orders.detail.next.PAID_HELD',
  SHIPPED: 'orders.detail.next.SHIPPED',
  DELIVERED_PENDING: 'orders.detail.next.DELIVERED_PENDING',
  CONFIRMED: 'orders.detail.next.CONFIRMED',
  RELEASED: 'orders.detail.next.RELEASED',
  DISPUTED: 'orders.detail.next.DISPUTED',
  REFUNDED: 'orders.detail.noFee',
  EXPIRED: 'orders.detail.next.EXPIRED',
  CANCELLED: 'orders.detail.next.CANCELLED',
};

export function orderNextKey(state: string): MessageKey | undefined {
  return NEXT_LINE[state];
}

const EVENT_LABEL: Record<string, MessageKey> = {
  'order.created': 'orders.event.created',
  'order.payment.started': 'orders.event.paymentStarted',
  'order.paid': 'orders.event.paid',
  'order.shipped': 'orders.event.shipped',
  'order.delivery.signalled': 'orders.event.deliverySignalled',
  'order.confirmed': 'orders.event.confirmed',
  'order.released': 'orders.event.released',
  'order.cancelled': 'orders.event.cancelled',
  'order.expired': 'orders.event.expired',
  'order.refunded': 'orders.event.refunded',
  'order.disputed': 'orders.event.disputed',
};

export function eventLabelKey(type: string): MessageKey {
  return EVENT_LABEL[type] ?? 'orders.event.unknown';
}

const ACTOR_LABEL: Record<string, MessageKey> = {
  seller: 'orders.actor.seller',
  buyer: 'orders.actor.buyer',
  partner: 'orders.actor.partner',
  staff: 'orders.actor.staff',
  system: 'orders.actor.system',
  agent: 'orders.actor.agent',
};

export function actorLabelKey(actor: string): MessageKey {
  return ACTOR_LABEL[actor] ?? 'orders.actor.system';
}

/** Filters offered on the list. The contract filters by one state at a time. */
export const ORDER_FILTERS = [
  'ALL',
  'PAID_HELD',
  'SHIPPED',
  'DELIVERED_PENDING',
  'RELEASED',
  'DISPUTED',
] as const;

export type OrderFilter = (typeof ORDER_FILTERS)[number];
