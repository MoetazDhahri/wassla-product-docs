import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

export type LevelWord = 'start' | 'improving' | 'strong' | 'excellent';

/**
 * The level word comes from the rounded number (BR-SCR-04): 0 to 39 Start, 40 to 59
 * Improving, 60 to 79 Strong, 80 to 100 Excellent. The contract's own `level` has only
 * three values (LOW, MEDIUM, HIGH), so it cannot name the four words and is not used.
 */
export function levelWord(value: number): LevelWord {
  const rounded = Math.round(value);
  if (rounded >= 80) return 'excellent';
  if (rounded >= 60) return 'strong';
  if (rounded >= 40) return 'improving';
  return 'start';
}

export const LEVEL_LOOK: Record<
  LevelWord,
  { labelKey: MessageKey; tone: 'neutral' | 'warning' | 'success'; glyph: string }
> = {
  start: { labelKey: 'passport.scores.level.start', tone: 'neutral', glyph: '○' },
  improving: { labelKey: 'passport.scores.level.improving', tone: 'warning', glyph: '◐' },
  strong: { labelKey: 'passport.scores.level.strong', tone: 'success', glyph: '✓' },
  excellent: { labelKey: 'passport.scores.level.excellent', tone: 'success', glyph: '★' },
};

/** A score the API sent as a usable number from 0 to 100, or null (never shown as 0). */
export function usableValue(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, value));
}

const NUMBER_LOCALE = { 'ar-TN': 'ar-TN-u-nu-latn', fr: 'fr-FR', en: 'en-IE' } as const;

/** One decimal at most, Western digits. */
export function formatPoints(points: number, lang: Lang): string {
  return new Intl.NumberFormat(NUMBER_LOCALE[lang], { maximumFractionDigits: 1 }).format(points);
}
