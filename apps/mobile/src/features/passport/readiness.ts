import type { MessageKey } from '../../i18n/messages';
import type { PassportStatus } from './passport-api';

/** The nine Passport fields (01-business-logic/08-passport-and-scores.md section 4). */
export const PASSPORT_FIELD_KEYS: readonly MessageKey[] = [
  'passport.fields.1',
  'passport.fields.2',
  'passport.fields.3',
  'passport.fields.4',
  'passport.fields.5',
  'passport.fields.6',
  'passport.fields.7',
  'passport.fields.8',
  'passport.fields.9',
];

/** BR-PAS-07: a document older than 90 days is flagged. */
export const OUTDATED_AFTER_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** What is still missing for a Passport (BR-PAS-01), never below zero. */
export function missing(status: PassportStatus): { weeks: number; transactions: number } {
  return {
    weeks: Math.max(0, status.weeks_required - status.weeks_active),
    transactions: Math.max(0, status.transactions_required - status.transactions),
  };
}

export function isOutdated(lastExportAt: string | null, now: Date): boolean {
  if (lastExportAt === null) return false;
  const at = new Date(lastExportAt).getTime();
  if (Number.isNaN(at)) return false;
  return now.getTime() - at > OUTDATED_AFTER_DAYS * DAY_MS;
}

export function moreWeeksKey(count: number): MessageKey {
  return count === 1 ? 'passport.readiness.moreWeeksOne' : 'passport.readiness.moreWeeksOther';
}

export function moreTransactionsKey(count: number): MessageKey {
  return count === 1
    ? 'passport.readiness.moreTransactionsOne'
    : 'passport.readiness.moreTransactionsOther';
}
