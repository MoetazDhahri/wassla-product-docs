/** Validates the optional From and To dates the seller types, as `YYYY-MM-DD`. */
export type DateRangeError = 'format' | 'order';

export type DateRangeResult =
  | { ok: true; from?: string; to?: string }
  | { ok: false; field: 'from' | 'to'; error: DateRangeError };

/** True for a real calendar date such as 2026-02-28, false for 2026-02-30. */
export function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

export function validateDateRange(fromText: string, toText: string): DateRangeResult {
  const from = fromText.trim();
  const to = toText.trim();
  if (from !== '' && !isRealDate(from)) return { ok: false, field: 'from', error: 'format' };
  if (to !== '' && !isRealDate(to)) return { ok: false, field: 'to', error: 'format' };
  if (from !== '' && to !== '' && from > to) return { ok: false, field: 'to', error: 'order' };
  return { ok: true, ...(from !== '' ? { from } : {}), ...(to !== '' ? { to } : {}) };
}
