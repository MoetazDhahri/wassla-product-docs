import type { CurrencyCode } from '@wassla/domain';
import type { MessageKey } from '../../i18n/messages';
import { parseAmount } from './amount';
import { isRealDay } from './dates';

export type EntryField = 'amount' | 'category' | 'date' | 'title' | 'note';
export type EntryErrors = Partial<Record<EntryField, MessageKey>>;

export interface EntryValues {
  amount: string;
  category: string;
  date: string;
  title: string;
  note: string;
}

/** Checks one field. `today` is the Tunis calendar day; an entry cannot be dated after it. */
export function validateEntryField(
  field: EntryField,
  values: EntryValues,
  currency: CurrencyCode,
  today: string,
): MessageKey | null {
  switch (field) {
    case 'amount': {
      const parsed = parseAmount(values.amount, currency);
      if (parsed.ok) return null;
      return parsed.reason === 'empty'
        ? 'books.entry.error.amountRequired'
        : 'books.entry.error.amountInvalid';
    }
    case 'category':
      return values.category === '' ? 'books.entry.error.categoryRequired' : null;
    case 'date':
      if (!isRealDay(values.date)) return 'books.entry.error.dateInvalid';
      return values.date > today ? 'books.entry.error.dateFuture' : null;
    case 'title':
      return values.title.length > 120 ? 'books.entry.error.titleLong' : null;
    case 'note':
      return values.note.length > 500 ? 'books.entry.error.noteLong' : null;
  }
}

const FIELDS: EntryField[] = ['amount', 'category', 'date', 'title', 'note'];

export function validateEntry(
  values: EntryValues,
  currency: CurrencyCode,
  today: string,
): EntryErrors {
  const errors: EntryErrors = {};
  for (const field of FIELDS) {
    const error = validateEntryField(field, values, currency, today);
    if (error) errors[field] = error;
  }
  return errors;
}
