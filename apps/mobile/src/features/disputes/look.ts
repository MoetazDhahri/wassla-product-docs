import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

interface DisputeLook {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

const DISPUTE_STATE: Record<string, DisputeLook> = {
  OPEN: { tone: 'warning', glyph: '!', labelKey: 'disputes.state.OPEN' },
  SELLER_RESPONDED: { tone: 'neutral', glyph: '✓', labelKey: 'disputes.state.SELLER_RESPONDED' },
  UNDER_REVIEW: { tone: 'warning', glyph: '◷', labelKey: 'disputes.state.UNDER_REVIEW' },
  DECIDED: { tone: 'neutral', glyph: '✓', labelKey: 'disputes.state.DECIDED' },
  APPEALED: { tone: 'warning', glyph: '↺', labelKey: 'disputes.state.APPEALED' },
  CLOSED: { tone: 'success', glyph: '✓', labelKey: 'disputes.state.CLOSED' },
};

const UNKNOWN_STATE: DisputeLook = {
  tone: 'neutral',
  glyph: '○',
  labelKey: 'disputes.state.UNDER_REVIEW',
};

/** A state the app does not know yet is shown neutral, never hidden. */
export function disputeStateLook(state: string): DisputeLook {
  return DISPUTE_STATE[state] ?? UNKNOWN_STATE;
}

const REASON: Record<string, MessageKey> = {
  NOT_RECEIVED: 'disputes.reason.NOT_RECEIVED',
  NOT_AS_DESCRIBED: 'disputes.reason.NOT_AS_DESCRIBED',
  DAMAGED: 'disputes.reason.DAMAGED',
  OTHER: 'disputes.reason.OTHER',
};

export function disputeReasonKey(reason: string): MessageKey {
  return REASON[reason] ?? 'disputes.reason.OTHER';
}

/** The seller can answer only while the case is waiting for them. */
export function canReply(state: string): boolean {
  return state === 'OPEN';
}
