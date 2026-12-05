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
