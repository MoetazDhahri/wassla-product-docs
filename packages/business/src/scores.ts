import type { BhsInput, FrsInput, ImprovementItem, ScoreIndicator, ScoreResult } from './types.ts';

const FIXED_SENTENCE = 'Readiness indicator, not a financing decision.' as const;
const BHS_WEIGHTS = { I1: 0.3, I2: 0.25, I3: 0.25, I4: 0.2 };
const FRS_WEIGHTS = { R1: 0.25, R2: 0.25, R3: 0.2, R4: 0.15, R5: 0.15 };

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function level(score: number): ScoreResult['level'] {
  if (score >= 80) return 'Excellent';
  if (score >= 60) return 'Strong';
  if (score >= 40) return 'Improving';
  return 'Start';
}

function rounding(value: number): number {
  return Math.round(value);
}

function weighted(
  values: Record<string, number | undefined>,
  weights: Record<string, number>,
): { raw: number; partial: boolean; rescaled: Record<string, number>; missing: string[] } {
  const present = Object.entries(values).filter(([, value]) => value !== undefined);
  const missing = Object.entries(values)
    .filter(([, value]) => value === undefined)
    .map(([key]) => key);
  const totalWeight = present.reduce((sum, [key]) => sum + (weights[key] ?? 0), 0);
  const rescaled: Record<string, number> = {};
  let raw = 0;
  for (const [key, value] of present) {
    const weight = (weights[key] ?? 0) / totalWeight;
    rescaled[key] = weight;
    raw += (value as number) * weight;
  }
  return { raw, partial: missing.length > 0, rescaled, missing };
}

function indicator(key: string, value: number, weight: number, rescaled: number): ScoreIndicator {
  return { key, value, weight, points: value * rescaled };
}

export function computeBhs(input: BhsInput): ScoreResult {
  if (input.weeklyIncomeMinor.length !== 12) {
    throw new Error('BHS needs exactly 12 weekly income values');
  }
  const mean = input.weeklyIncomeMinor.reduce((sum, value) => sum + value, 0) / 12;
  const variance =
    input.weeklyIncomeMinor.reduce((sum, value) => sum + (value - mean) ** 2, 0) / 12;
  const standardDeviation = Math.sqrt(variance);
  const cv = mean === 0 ? 0 : standardDeviation / mean;
  const i1 = mean === 0 ? 0 : clamp(100 * (1 - cv / 1.5));

  const totalIncome = mean * 12;
  const margin = totalIncome === 0 ? undefined : (totalIncome - input.expensesMinor) / totalIncome;
  const i2 = margin === undefined ? undefined : clamp((100 * margin) / 0.3);
  const i3 = clamp(0.5 * ((input.weeksWithEntry / 12) * 100) + 0.5 * (input.grade23Share * 100));
  const i4 =
    input.paymentsDue === 0 ? undefined : clamp((input.paymentsOnTime / input.paymentsDue) * 100);

  const values: Record<string, number | undefined> = { I1: i1, I2: i2, I3: i3, I4: i4 };
  const result = weighted(values, BHS_WEIGHTS);
  const rawScore = result.raw;
  const displayed = result.partial ? Math.min(59, rounding(rawScore)) : rounding(rawScore);
  const indicators: ScoreIndicator[] = [
    indicator('I1', i1, BHS_WEIGHTS.I1, result.rescaled.I1 ?? 0),
  ];
  if (i2 !== undefined) {
    indicators.push(indicator('I2', i2, BHS_WEIGHTS.I2, result.rescaled.I2 ?? 0));
  }
  indicators.push(indicator('I3', i3, BHS_WEIGHTS.I3, result.rescaled.I3 ?? 0));
  if (i4 !== undefined) {
    indicators.push(indicator('I4', i4, BHS_WEIGHTS.I4, result.rescaled.I4 ?? 0));
  }

  return {
    available: true,
    partial: result.partial,
    rawScore,
    score: displayed,
    level: level(displayed),
    indicators,
    missing: result.missing,
    fixedSentence: FIXED_SENTENCE,
  };
}

export function bhsNotEnoughData(input: { weeks: number; transactions: number }): ScoreResult {
  const missing: string[] = [];
  if (input.weeks < 8) missing.push(`${8 - input.weeks} more week(s)`);
  if (input.transactions < 30) missing.push(`${30 - input.transactions} more transaction(s)`);
  return {
    available: false,
    partial: false,
    rawScore: 0,
    score: 0,
    level: 'Start',
    indicators: [],
    missing: ['BHS requires 8 weeks and 30 transactions', ...missing],
    fixedSentence: FIXED_SENTENCE,
  };
}

export function computeFrs(input: FrsInput): ScoreResult {
  if (!input.bhs.available) {
    return {
      available: false,
      partial: false,
      rawScore: 0,
      score: 0,
      level: 'Start',
      indicators: [],
      missing: ['FRS requires a BHS and 12 weeks of activity'],
      fixedSentence: FIXED_SENTENCE,
    };
  }
  const r1 = clamp((Math.min(1, input.monthsSinceFirstEntry / 12) || 0) * 100);
  const r2 = clamp(
    100 * (1.0 * input.shares.grade3 + 0.6 * input.shares.grade2 + 0.2 * input.shares.grade1),
  );
  const r3 = input.bhs.rawScore;
  const r4 =
    input.averageMonthlyProfitMinor <= 0
      ? 0
      : input.declaredInstallmentsMinor === 0
        ? 100
        : clamp(
            100 * (1 - input.declaredInstallmentsMinor / input.averageMonthlyProfitMinor / 0.5),
          );
  const r5 = clamp((input.fileItemsCompleted / 7) * 100);
  const values = { R1: r1, R2: r2, R3: r3, R4: r4, R5: r5 };
  const result = weighted(values, FRS_WEIGHTS);
  const displayed =
    result.partial || input.bhs.partial ? Math.min(59, rounding(result.raw)) : rounding(result.raw);
  return {
    available: true,
    partial: result.partial || input.bhs.partial,
    rawScore: result.raw,
    score: displayed,
    level: level(displayed),
    indicators: Object.entries(values).map(([key, value]) =>
      indicator(
        key,
        value,
        FRS_WEIGHTS[key as keyof typeof FRS_WEIGHTS],
        result.rescaled[key] ?? 0,
      ),
    ),
    missing: input.bhs.partial ? ['partial BHS'] : [],
    fixedSentence: FIXED_SENTENCE,
  };
}

export function improvementPlan(
  result: ScoreResult,
  options: { exclude?: readonly string[] } = {},
): readonly ImprovementItem[] {
  const exclude = new Set(options.exclude ?? []);
  return result.indicators
    .filter((item) => !exclude.has(item.key))
    .map((item) => ({
      indicator: item.key,
      currentValue: item.value,
      potentialPoints: item.weight * (100 - item.value),
      actions: actionsFor(item.key),
    }))
    .sort((left, right) => right.potentialPoints - left.potentialPoints)
    .slice(0, 2);
}

function actionsFor(indicator: string): readonly string[] {
  const actions: Record<string, readonly string[]> = {
    I1: [
      'Share your payment link every week',
      'Plan the weeks that were empty',
      'Record each sale on the day',
    ],
    I2: [
      'Check the three biggest expense categories',
      'Record every expense so the margin is true',
    ],
    I3: ['Record something every week', 'Attach a photo of the invoice or receipt to each entry'],
    I4: ['Set due dates on credit sales', 'Use payment reminders earlier'],
    R2: ['Sell through Wassla Pay', 'Attach documents to manual entries'],
    R3: ['Follow the BHS plan'],
    R4: [
      'The ratio of declared installments to monthly profit is the driver. This is a factual statement, not borrowing advice.',
    ],
    R5: ['Add the missing file items'],
  };
  return actions[indicator] ?? [];
}
