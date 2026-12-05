import type { MessageKey } from '../../i18n/messages';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Days the seller has to ship before the buyer may cancel (the shipping rule, 5 days). */
export const SHIP_WINDOW_DAYS = 5;

export type TimeLeft =
  { kind: 'passed' } | { kind: 'days' | 'hours'; count: number } | { kind: 'lessThanHour' };

/** Time between `nowMs` and an ISO instant: whole days from 2 days up, whole hours below. */
export function timeLeft(iso: string, nowMs: number): TimeLeft {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return { kind: 'passed' };
  const ms = target - nowMs;
  if (ms <= 0) return { kind: 'passed' };
  if (ms >= 2 * DAY) return { kind: 'days', count: Math.floor(ms / DAY) };
  if (ms >= HOUR) return { kind: 'hours', count: Math.floor(ms / HOUR) };
  return { kind: 'lessThanHour' };
}

export function hasPassed(iso: string, nowMs: number): boolean {
  return timeLeft(iso, nowMs).kind === 'passed';
}

/** "3 days left", "5 hours left", "Less than 1 hour left" or "Time is up". */
export function formatLeft(
  t: (key: MessageKey, values?: Record<string, string | number>) => string,
  iso: string,
  nowMs: number,
): string {
  const left = timeLeft(iso, nowMs);
  if (left.kind === 'passed') return t('fulfilment.left.passed');
  if (left.kind === 'lessThanHour') return t('fulfilment.left.lessThanHour');
  const unit = left.kind === 'days' ? 'days' : 'hours';
  const form = left.count === 1 ? 'one' : 'other';
  return t(`fulfilment.left.${unit}.${form}` as MessageKey, { count: left.count });
}

/** The ship-by instant: the payment time plus the shipping window. Null if payment is unknown. */
export function shipByIso(events: { type: string; created_at: string }[]): string | null {
  const paid = events.find((event) => event.type === 'order.paid');
  if (!paid) return null;
  const start = new Date(paid.created_at).getTime();
  if (Number.isNaN(start)) return null;
  return new Date(start + SHIP_WINDOW_DAYS * DAY).toISOString();
}

/** The appeal window is 48 hours from the decision (the contract gives only `can_appeal`). */
export function appealUntilIso(timeline: { type: string; at: string }[]): string | null {
  const decided = [...timeline].reverse().find((entry) => entry.type === 'dispute.decided');
  if (!decided) return null;
  const start = new Date(decided.at).getTime();
  return Number.isNaN(start) ? null : new Date(start + 48 * HOUR).toISOString();
}

/** Insurance is suggested above this order total (100 euros, in cents). */
export const INSURANCE_ABOVE_MINOR = 10_000;
