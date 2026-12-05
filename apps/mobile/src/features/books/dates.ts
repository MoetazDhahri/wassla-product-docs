/**
 * Calendar days in the seller's Tunis calendar, as `YYYY-MM-DD`. Arithmetic is done on the day
 * number, never on clock time, so a daylight-saving change cannot move a day.
 */

const TUNIS = 'Africa/Tunis';

export type Period = 'week' | 'month';

/** Today's date in Tunis. */
export function tunisToday(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TUNIS,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** The hour of day (0 to 23) in Tunis. */
export function tunisHour(now: Date): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    timeZone: TUNIS,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(now);
  return Number(hour);
}

function toUtc(day: string): Date {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date));
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, delta: number): string {
  const date = toUtc(day);
  date.setUTCDate(date.getUTCDate() + delta);
  return toDay(date);
}

/** The week is the last seven days including today; the month is the calendar month so far. */
export function periodRange(period: Period, now: Date): { from: string; to: string } {
  const today = tunisToday(now);
  if (period === 'week') return { from: addDays(today, -6), to: today };
  return { from: `${today.slice(0, 7)}-01`, to: today };
}

/** True for a real calendar date written as `YYYY-MM-DD`. */
export function isRealDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  return toDay(toUtc(text)) === text;
}

/** An instant at midday UTC on that day, which falls on the same day in Tunis all year. */
export function dayInstant(day: string): string {
  return `${day}T12:00:00Z`;
}
