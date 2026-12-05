import type { MessageKey } from '../../i18n/messages';
import type { ConsentField } from './consents-api';

/** The fields a seller can share, in the order they are listed. */
export const SHARE_FIELDS: readonly ConsentField[] = ['PASSPORT', 'TRANSACTION_SUMMARY', 'SCORES'];

export const DURATIONS = ['30', '90', '180'] as const;
export type Duration = (typeof DURATIONS)[number];

/** A field's name in words; an unknown field degrades to a neutral label. */
export function fieldLabelKey(field: string): MessageKey {
  switch (field) {
    case 'PASSPORT':
      return 'passport.share.field.PASSPORT';
    case 'TRANSACTION_SUMMARY':
      return 'passport.share.field.TRANSACTION_SUMMARY';
    case 'SCORES':
      return 'passport.share.field.SCORES';
    default:
      return 'passport.share.field.unknown';
  }
}

export const DAY_MS = 24 * 60 * 60 * 1000;
