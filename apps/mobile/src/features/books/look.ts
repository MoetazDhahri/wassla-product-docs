import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import { booksEn } from '../../i18n/books-messages';

export type Grade = 1 | 2 | 3;

export interface GradeLook {
  labelKey: MessageKey;
  tone: ChipTone;
  glyph: string;
}

/** Evidence grade in words and a glyph: 1 Declared, 2 Document, 3 Third-party verified. */
export function gradeLook(grade: number): GradeLook {
  if (grade === 3) return { labelKey: 'books.grade.3', tone: 'success', glyph: '●' };
  if (grade === 2) return { labelKey: 'books.grade.2', tone: 'warning', glyph: '◑' };
  return { labelKey: 'books.grade.1', tone: 'neutral', glyph: '○' };
}

function known(prefix: string, value: string, fallback: string): MessageKey {
  const key = `${prefix}.${value}`;
  return (key in booksEn ? key : fallback) as MessageKey;
}

/** Where an entry came from. An unknown source degrades to a neutral word. */
export function sourceLabelKey(source: string): MessageKey {
  return known('books.source', source, 'books.source.other');
}

export function stockReasonKey(reason: string): MessageKey {
  return known('books.stock.reason', reason, 'books.stock.reason.other');
}

export function channelKey(channel: string): MessageKey {
  return known('books.collections.channel', channel, 'books.collections.channel.other');
}

export function batchStateKey(state: string): MessageKey {
  return known('books.collections.state', state, 'books.collections.state.other');
}
