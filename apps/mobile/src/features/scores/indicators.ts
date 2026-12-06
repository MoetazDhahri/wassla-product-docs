import type { MessageKey } from '../../i18n/messages';
import type { ScoreIndicator } from './scores-api';

/**
 * Indicator codes the app has copy for. The contract types `code` as a free string, so an
 * unknown code degrades to a neutral name and reason with no actions, never a crash.
 */
const KNOWN = {
  orders_completed: 2,
  income_regularity: 3,
  expense_control: 2,
  record_completeness: 2,
  collection_discipline: 2,
  activity_duration: 0,
  proof_quality: 2,
  business_health: 1,
  declared_commitments: 1,
  file_completeness: 2,
} as const;

type KnownCode = keyof typeof KNOWN;

/** Indicators that improve only with time are explained but never offered as actions (BR-SCR-05). */
const TIME_ONLY: ReadonlySet<string> = new Set(['activity_duration']);

function isKnown(code: string): code is KnownCode {
  return Object.prototype.hasOwnProperty.call(KNOWN, code);
}

export function isTimeOnly(code: string): boolean {
  return TIME_ONLY.has(code);
}

export function indicatorNameKey(code: string): MessageKey {
  return isKnown(code)
    ? (`passport.indicator.${code}.name` as MessageKey)
    : 'passport.indicator.unknown.name';
}

export function indicatorReasonKey(code: string): MessageKey {
  return isKnown(code)
    ? (`passport.indicator.${code}.reason` as MessageKey)
    : 'passport.indicator.unknown.reason';
}

/** Up to three concrete actions for an indicator; none for time-only or unknown ones. */
export function indicatorActionKeys(code: string): MessageKey[] {
  if (!isKnown(code) || isTimeOnly(code)) return [];
  return Array.from(
    { length: KNOWN[code] },
    (_, index) => `passport.indicator.${code}.action${index + 1}` as MessageKey,
  );
}

export interface IndicatorView {
  indicator: ScoreIndicator;
  /** The value kept between 0 and 100. */
  value: number;
  /** weight x value / 100: what this indicator adds to the score. */
  points: number;
  /** weight x (100 - value) / 100: the most it could still add (BR-SCR-05). */
  gap: number;
}

export function viewOf(indicator: ScoreIndicator): IndicatorView | null {
  if (!Number.isFinite(indicator.value) || !Number.isFinite(indicator.weight_pct)) return null;
  const value = Math.max(0, Math.min(100, indicator.value));
  const weight = Math.max(0, indicator.weight_pct);
  return { indicator, value, points: (weight * value) / 100, gap: (weight * (100 - value)) / 100 };
}

/**
 * BR-SCR-05: the two largest gaps among indicators that action can improve. Time-only
 * indicators are returned apart, to be explained as "improves as time passes".
 */
export function buildPlan(indicators: readonly ScoreIndicator[]): {
  all: IndicatorView[];
  steps: IndicatorView[];
  timeOnly: IndicatorView[];
} {
  const all = indicators.map(viewOf).filter((view): view is IndicatorView => view !== null);
  const steps = all
    .filter((view) => !isTimeOnly(view.indicator.code) && view.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 2);
  const timeOnly = all.filter((view) => isTimeOnly(view.indicator.code));
  return { all, steps, timeOnly };
}
