import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { CardTransaction } from './card-api';

export interface Look {
  labelKey: MessageKey;
  tone: ChipTone;
  /** A short symbol before the words: status is never colour alone. */
  glyph: string;
}

const CARD_STATE: Record<string, Look> = {
  REQUESTED: { labelKey: 'cards.state.REQUESTED', tone: 'neutral', glyph: '…' },
  ACTIVE: { labelKey: 'cards.state.ACTIVE', tone: 'success', glyph: '✓' },
  FROZEN: { labelKey: 'cards.state.FROZEN', tone: 'warning', glyph: '❄' },
  BLOCKED: { labelKey: 'cards.state.BLOCKED', tone: 'danger', glyph: '!' },
  TERMINATED: { labelKey: 'cards.state.TERMINATED', tone: 'neutral', glyph: '✕' },
};

const UNKNOWN_STATE: Look = { labelKey: 'cards.state.unknown', tone: 'neutral', glyph: '?' };

/** The chip for a card state. An unknown state degrades to a neutral label. */
export function cardStateLook(state: string): Look {
  return CARD_STATE[state] ?? UNKNOWN_STATE;
}

const TX_STATUS: Record<CardTransaction['status'], Look> = {
  APPROVED: { labelKey: 'cards.txStatus.APPROVED', tone: 'neutral', glyph: '…' },
  SETTLED: { labelKey: 'cards.txStatus.SETTLED', tone: 'success', glyph: '✓' },
  DECLINED: { labelKey: 'cards.txStatus.DECLINED', tone: 'danger', glyph: '✕' },
  EXPIRED: { labelKey: 'cards.txStatus.EXPIRED', tone: 'neutral', glyph: '○' },
  REFUNDED: { labelKey: 'cards.txStatus.REFUNDED', tone: 'neutral', glyph: '↩' },
};

export function txStatusLook(status: string): Look {
  return (TX_STATUS as Record<string, Look>)[status] ?? UNKNOWN_STATE;
}

const DECLINE: Record<string, MessageKey> = {
  LIMIT_TRANSACTION: 'cards.decline.limit',
  LIMIT_MONTH: 'cards.decline.limit',
  INSUFFICIENT_BALANCE: 'cards.decline.balance',
  BLOCKED_CATEGORY: 'cards.decline.category',
  CARD_FROZEN: 'cards.decline.frozen',
};

/** Why a payment was declined, in words. Unknown codes get a neutral message (BR-CRD-02, BR-CRD-07). */
export function declineReasonKey(code: string | null): MessageKey {
  return (code ? DECLINE[code] : undefined) ?? 'cards.decline.other';
}
