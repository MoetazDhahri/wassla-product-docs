/** BR-DSP-03: a decision is due within five working days. */
export const DECISION_WORKING_DAYS = 5;

const ONE_DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Adds working days in UTC and skips Saturday/Sunday. Public holidays are not
 * modelled yet; the value is the deadline shown to Ops, not a legal promise.
 */
export function addWorkingDays(from: Date, days: number): Date {
  if (!Number.isInteger(days) || days < 0) {
    throw new RangeError('working days must be a non-negative integer');
  }
  let value = from.getTime();
  let remaining = days;
  while (remaining > 0) {
    value += ONE_DAY_MS;
    const weekday = new Date(value).getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  return new Date(value);
}

export function decisionDeadline(openedAt: Date): Date {
  return addWorkingDays(openedAt, DECISION_WORKING_DAYS);
}

export function isDecisionOverdue(openedAt: Date, now: Date): boolean {
  return now.getTime() > decisionDeadline(openedAt).getTime();
}
