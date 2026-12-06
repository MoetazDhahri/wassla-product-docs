import type { ChipTone } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

/** Whole percent of the goal that is pledged. Rounded down so "100" only ever means the goal is met. */
export function percentFunded(pledgedMinor: number, goalMinor: number): number {
  if (goalMinor <= 0 || pledgedMinor <= 0) return 0;
  return Math.floor((pledgedMinor * 100) / goalMinor);
}

/** The bar never overflows its track, even for a campaign that raised more than its goal. */
export function barPercent(pledgedMinor: number, goalMinor: number): number {
  return Math.min(100, percentFunded(pledgedMinor, goalMinor));
}

export type DaysLeft = { kind: 'ended' } | { kind: 'today' } | { kind: 'days'; days: number };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days until the deadline, counting a started day as a day. */
export function daysLeft(deadlineIso: string, now: Date): DaysLeft {
  const deadline = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadline)) return { kind: 'ended' };
  const remaining = deadline - now.getTime();
  if (remaining <= 0) return { kind: 'ended' };
  if (remaining < DAY_MS) return { kind: 'today' };
  return { kind: 'days', days: Math.ceil(remaining / DAY_MS) };
}

export function backersKey(count: number): MessageKey {
  if (count <= 0) return 'crowdfunding.backers.none';
  return count === 1 ? 'crowdfunding.backers.one' : 'crowdfunding.backers.other';
}

interface StateLook {
  tone: ChipTone;
  glyph: string;
  labelKey: MessageKey;
}

const STATE: Record<string, StateLook> = {
  DRAFT: { tone: 'neutral', glyph: '○', labelKey: 'crowdfunding.state.DRAFT' },
  ACTIVE: { tone: 'success', glyph: '●', labelKey: 'crowdfunding.state.ACTIVE' },
  FUNDED: { tone: 'success', glyph: '✓', labelKey: 'crowdfunding.state.FUNDED' },
  SETTLED: { tone: 'success', glyph: '✓', labelKey: 'crowdfunding.state.SETTLED' },
  FAILED: { tone: 'danger', glyph: '!', labelKey: 'crowdfunding.state.FAILED' },
  REFUNDED: { tone: 'neutral', glyph: '↺', labelKey: 'crowdfunding.state.REFUNDED' },
  CANCELLED: { tone: 'neutral', glyph: '✕', labelKey: 'crowdfunding.state.CANCELLED' },
};

/** A state the app does not know yet is shown neutral with a neutral label, never hidden. */
export function campaignStateLook(state: string): StateLook {
  return STATE[state] ?? { tone: 'neutral', glyph: '○', labelKey: 'crowdfunding.state.unknown' };
}

export function isKnownState(state: string): boolean {
  return state in STATE;
}
