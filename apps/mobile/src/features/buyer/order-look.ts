import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

interface BuyerStateLook {
  tone: ChipTone;
  glyph: string;
  stateKey: MessageKey;
  nextKey: MessageKey;
}

/**
 * How the buyer sees each order state: a symbol and plain words, never colour
 * alone. The wording is the buyer's own (what happens to my money), not the
 * seller's. A state this app does not know yet is shown neutrally, not hidden.
 */
const LOOK: Record<string, BuyerStateLook> = {
  CREATED: {
    tone: 'neutral',
    glyph: '○',
    stateKey: 'buyer.state.CREATED',
    nextKey: 'buyer.next.CREATED',
  },
  AWAITING_PAYMENT: {
    tone: 'warning',
    glyph: '◷',
    stateKey: 'buyer.state.AWAITING_PAYMENT',
    nextKey: 'buyer.next.AWAITING_PAYMENT',
  },
  PAID_HELD: {
    tone: 'success',
    glyph: '●',
    stateKey: 'buyer.state.PAID_HELD',
    nextKey: 'buyer.next.PAID_HELD',
  },
  SHIPPED: {
    tone: 'success',
    glyph: '▸',
    stateKey: 'buyer.state.SHIPPED',
    nextKey: 'buyer.next.SHIPPED',
  },
  DELIVERED_PENDING: {
    tone: 'warning',
    glyph: '◷',
    stateKey: 'buyer.state.DELIVERED_PENDING',
    nextKey: 'buyer.next.DELIVERED_PENDING',
  },
  CONFIRMED: {
    tone: 'success',
    glyph: '✓',
    stateKey: 'buyer.state.CONFIRMED',
    nextKey: 'buyer.next.CONFIRMED',
  },
  RELEASED: {
    tone: 'success',
    glyph: '✓',
    stateKey: 'buyer.state.RELEASED',
    nextKey: 'buyer.next.RELEASED',
  },
  DISPUTED: {
    tone: 'danger',
    glyph: '!',
    stateKey: 'buyer.state.DISPUTED',
    nextKey: 'buyer.next.DISPUTED',
  },
  REFUNDED: {
    tone: 'neutral',
    glyph: '↺',
    stateKey: 'buyer.state.REFUNDED',
    nextKey: 'buyer.next.REFUNDED',
  },
  CANCELLED: {
    tone: 'neutral',
    glyph: '✕',
    stateKey: 'buyer.state.CANCELLED',
    nextKey: 'buyer.next.CANCELLED',
  },
  EXPIRED: {
    tone: 'neutral',
    glyph: '◷',
    stateKey: 'buyer.state.EXPIRED',
    nextKey: 'buyer.next.EXPIRED',
  },
};

const UNKNOWN: BuyerStateLook = {
  tone: 'neutral',
  glyph: '○',
  stateKey: 'buyer.state.UNKNOWN',
  nextKey: 'buyer.next.UNKNOWN',
};

export function buyerStateLook(state: string): BuyerStateLook {
  return LOOK[state] ?? UNKNOWN;
}

/** The buyer may say "it arrived" once the order is on its way. */
export function canConfirmArrival(state: string): boolean {
  return state === 'SHIPPED' || state === 'DELIVERED_PENDING';
}

/** The buyer may report a problem while the money is still held. After release it is a support matter. */
export function canReportProblem(state: string): boolean {
  return state === 'PAID_HELD' || state === 'SHIPPED' || state === 'DELIVERED_PENDING';
}
