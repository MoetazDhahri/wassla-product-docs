import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { DisputeState } from './fulfilment-api';

interface StateLook {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

/** How each problem state is shown: a symbol and plain words. Never colour alone. */
const DISPUTE_STATE: Record<string, StateLook> = {
  OPEN: { tone: 'danger', glyph: '!', labelKey: 'fulfilment.state.OPEN' },
  SELLER_RESPONDED: { tone: 'warning', glyph: '◷', labelKey: 'fulfilment.state.SELLER_RESPONDED' },
  UNDER_REVIEW: { tone: 'warning', glyph: '◷', labelKey: 'fulfilment.state.UNDER_REVIEW' },
  DECIDED: { tone: 'neutral', glyph: '●', labelKey: 'fulfilment.state.DECIDED' },
  APPEALED: { tone: 'warning', glyph: '↺', labelKey: 'fulfilment.state.APPEALED' },
  CLOSED: { tone: 'neutral', glyph: '✓', labelKey: 'fulfilment.state.CLOSED' },
};

/** A state the app does not know yet is shown neutral, not hidden. */
export function disputeStateLook(state: string): StateLook {
  return (
    DISPUTE_STATE[state] ?? {
      tone: 'neutral',
      glyph: '○',
      labelKey: 'fulfilment.state.unknown',
    }
  );
}

const REASONS = ['NOT_RECEIVED', 'NOT_AS_DESCRIBED', 'DAMAGED', 'OTHER'] as const;

export function reasonKey(reason: string): MessageKey {
  return (
    (REASONS as readonly string[]).includes(reason)
      ? `fulfilment.reason.${reason}`
      : 'fulfilment.reason.unknown'
  ) as MessageKey;
}

/** The default outcomes for a reason (the decision table), as one paragraph. */
export function mayHappenKey(reason: string): MessageKey {
  return (
    (REASONS as readonly string[]).includes(reason)
      ? `fulfilment.dispute.mayHappen.${reason}`
      : 'fulfilment.dispute.mayHappen.OTHER'
  ) as MessageKey;
}

const EVENT: Record<string, MessageKey> = {
  'dispute.opened': 'fulfilment.dispute.event.opened',
  'dispute.seller_responded': 'fulfilment.dispute.event.sellerResponded',
  'dispute.under_review': 'fulfilment.dispute.event.underReview',
  'dispute.decided': 'fulfilment.dispute.event.decided',
  'dispute.appealed': 'fulfilment.dispute.event.appealed',
  'dispute.closed': 'fulfilment.dispute.event.closed',
};

export function disputeEventKey(type: string): MessageKey {
  return EVENT[type] ?? 'fulfilment.dispute.event.unknown';
}

export const DISPUTE_FILTERS = ['ALL', 'OPEN', 'UNDER_REVIEW', 'DECIDED'] as const;
export type DisputeFilter = (typeof DISPUTE_FILTERS)[number];

export function filterState(filter: DisputeFilter): DisputeState | undefined {
  return filter === 'ALL' ? undefined : filter;
}
