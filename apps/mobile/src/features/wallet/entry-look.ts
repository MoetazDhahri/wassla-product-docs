import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { WalletEntry, WalletEntryKind } from './wallet-api';

/**
 * The movement types a seller can filter by. The contract filters by one `kind`, so each
 * chip is one kind. Chargebacks and adjustments show under "All".
 */
export const TYPE_FILTERS = [
  'ALL',
  'payment_held',
  'release',
  'refund',
  'fee_return',
  'payout',
  'payout_failed',
  'topup',
  'card_settlement',
  'conversion',
] as const satisfies readonly ('ALL' | WalletEntryKind)[];
export type TypeFilter = (typeof TYPE_FILTERS)[number];

interface EntryLook {
  labelKey: MessageKey;
}

const KIND_LABEL: Record<WalletEntryKind, MessageKey> = {
  payment_held: 'wallet.kind.payment_held',
  release: 'wallet.kind.release',
  refund: 'wallet.kind.refund',
  payout: 'wallet.kind.payout',
  payout_failed: 'wallet.kind.payout_failed',
  topup: 'wallet.kind.topup',
  conversion: 'wallet.kind.conversion',
  card_hold: 'wallet.kind.card_hold',
  card_settlement: 'wallet.kind.card_settlement',
  card_release: 'wallet.kind.card_release',
  card_refund: 'wallet.kind.card_refund',
  chargeback: 'wallet.kind.chargeback',
  fee_return: 'wallet.kind.fee_return',
  adjustment: 'wallet.kind.adjustment',
};

/** A kind the app does not know yet (the contract may grow) is shown neutral, not hidden. */
export function entryLook(kind: string): EntryLook {
  return { labelKey: KIND_LABEL[kind as WalletEntryKind] ?? 'wallet.kind.unknown' };
}

/** Status in words and a glyph, never colour alone. */
export function entryStatus(entry: WalletEntry): {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
} {
  if (entry.kind === 'payout_failed' || entry.kind === 'chargeback') {
    return { tone: 'danger', glyph: '!', labelKey: 'wallet.entry.status.failed' };
  }
  return entry.direction === 'credit'
    ? { tone: 'success', glyph: '↓', labelKey: 'wallet.entry.direction.credit' }
    : { tone: 'neutral', glyph: '↑', labelKey: 'wallet.entry.direction.debit' };
}
