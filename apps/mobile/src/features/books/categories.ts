import type { MessageKey } from '../../i18n/messages';
import { booksEn } from '../../i18n/books-messages';

export type EntryKind = 'income' | 'expense';

export interface Category {
  code: string;
  kind: EntryKind;
}

/**
 * The fixed category list, frozen for v1 (BR-AI-06, 01-business-logic/10 section 3). The app shows
 * this list when the server's list cannot be loaded, so an entry can still be written offline.
 */
export const FROZEN_CATEGORIES: readonly Category[] = [
  { code: 'INC-PROD', kind: 'income' },
  { code: 'INC-SERV', kind: 'income' },
  { code: 'INC-SHIP', kind: 'income' },
  { code: 'INC-OTHER', kind: 'income' },
  { code: 'EXP-RAW', kind: 'expense' },
  { code: 'EXP-STOCK', kind: 'expense' },
  { code: 'EXP-PACK', kind: 'expense' },
  { code: 'EXP-SHIP', kind: 'expense' },
  { code: 'EXP-TRANS', kind: 'expense' },
  { code: 'EXP-RENT', kind: 'expense' },
  { code: 'EXP-UTIL', kind: 'expense' },
  { code: 'EXP-PHONE', kind: 'expense' },
  { code: 'EXP-TOOLS', kind: 'expense' },
  { code: 'EXP-LABOR', kind: 'expense' },
  { code: 'EXP-MKT', kind: 'expense' },
  { code: 'EXP-FEE-W', kind: 'expense' },
  { code: 'EXP-FEE-B', kind: 'expense' },
  { code: 'EXP-TAX', kind: 'expense' },
  { code: 'EXP-OFF', kind: 'expense' },
  { code: 'EXP-SOFT', kind: 'expense' },
  { code: 'EXP-MEAL', kind: 'expense' },
  { code: 'EXP-REP', kind: 'expense' },
  { code: 'EXP-OTHER', kind: 'expense' },
];

/** The words for a category code. A code this app does not know degrades to a neutral label. */
export function categoryLabelKey(code: string): MessageKey {
  const key = `books.category.${code}`;
  return (key in booksEn ? key : 'books.category.unknown') as MessageKey;
}

export function categoriesFor(list: readonly Category[], kind: EntryKind): Category[] {
  return list.filter((category) => category.kind === kind);
}
