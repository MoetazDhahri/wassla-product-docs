import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScoreExplanationScreen } from '../src/features/scores/ScoreExplanationScreen';
import { ScoresScreen } from '../src/features/scores/ScoresScreen';
import { buildPlan, indicatorActionKeys } from '../src/features/scores/indicators';
import { levelWord } from '../src/features/scores/level';
import {
  PASSPORT_NOT_READY,
  PASSPORT_READY,
  json,
  mountScreen,
  problem,
  type Lang,
} from './passport-helpers';

afterEach(cleanup);

/** The BHS fixture of 01-business-logic/08-passport-and-scores.md section 10 (weights as percents). */
const SCORES = {
  business_health: {
    value: 81,
    level: 'HIGH',
    indicators: [
      { code: 'income_regularity', weight_pct: 30, value: 69.4, tip_key: 'scores.tip.a' },
      { code: 'expense_control', weight_pct: 25, value: 100, tip_key: 'scores.tip.b' },
      { code: 'record_completeness', weight_pct: 25, value: 71.7, tip_key: 'scores.tip.c' },
      { code: 'collection_discipline', weight_pct: 20, value: 85.7, tip_key: 'scores.tip.d' },
    ],
  },
  financing_readiness: {
    value: 69,
    level: 'MEDIUM',
    indicators: [
      { code: 'activity_duration', weight_pct: 25, value: 66.7, tip_key: 'scores.tip.e' },
      { code: 'proof_quality', weight_pct: 25, value: 66, tip_key: 'scores.tip.f' },
      { code: 'business_health', weight_pct: 20, value: 80.9, tip_key: 'scores.tip.g' },
      { code: 'declared_commitments', weight_pct: 15, value: 61.7, tip_key: 'scores.tip.h' },
      { code: 'file_completeness', weight_pct: 15, value: 71.4, tip_key: 'scores.tip.i' },
    ],
  },
  updated_at: '2026-12-05T19:40:00Z',
  disclaimer_key: 'scores.disclaimer',
};

function api(options: { scores?: () => Response; passport?: () => Response }) {
  return vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (path === '/v1/passport') return (options.passport ?? (() => json(PASSPORT_READY)))();
    return (options.scores ?? (() => json(SCORES)))();
  });
}

function mountScores(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
  const onOpenScore = vi.fn();
  mountScreen(fetchMock, <ScoresScreen onOpenScore={onOpenScore} />, lang);
  return { onOpenScore };
}

describe('level words', () => {
  it('follow the rounded number (BR-SCR-04)', () => {
    expect(levelWord(39.49)).toBe('start');
    expect(levelWord(39.5)).toBe('improving');
    expect(levelWord(59.5)).toBe('strong');
    expect(levelWord(79.5)).toBe('excellent');
  });
});

describe('improvement plan (BR-SCR-05)', () => {
  it('picks the two largest improvable gaps and sets time-only aside (fixture 10.3)', () => {
    const bhs = buildPlan(SCORES.business_health.indicators);
    expect(bhs.steps.map((s) => s.indicator.code)).toEqual([
      'income_regularity',
      'record_completeness',
    ]);
    expect(bhs.steps[0]?.gap).toBeCloseTo(9.18, 1);

    const frs = buildPlan(SCORES.financing_readiness.indicators);
    expect(frs.steps.map((s) => s.indicator.code)).toEqual([
      'proof_quality',
      'declared_commitments',
    ]);
    expect(frs.timeOnly.map((s) => s.indicator.code)).toEqual(['activity_duration']);
    expect(indicatorActionKeys('activity_duration')).toEqual([]);
    expect(indicatorActionKeys('something_new')).toEqual([]);
  });
});

describe('ScoresScreen', () => {
  it('shows both gauges with number and level word, the fixed sentence and no partial tag', async () => {
    mountScores(api({}));
    await waitFor(() => expect(screen.getByTestId('gauge-business_health')).toBeTruthy());

    expect(screen.getByTestId('gauge-business_health-number').textContent).toBe('81');
    expect(screen.getByTestId('gauge-business_health-level').textContent).toContain('Excellent');
    expect(screen.getByTestId('gauge-financing_readiness-number').textContent).toBe('69');
    expect(screen.getByTestId('gauge-financing_readiness-level').textContent).toContain('Strong');
    expect(screen.getByTestId('frs-disclaimer').textContent).toBe(
      'Readiness indicator, not a financing decision.',
    );
    expect(screen.getByTestId('scores-updated').textContent).toContain('5 Dec 2026');
    expect(screen.queryByTestId('gauge-business_health-partial')).toBeNull();
    expect(screen.getByTestId('gauge-business_health').getAttribute('aria-label')).toBe(
      'Business Health: 81 out of 100, Excellent',
    );
  });

  it('opens the explanation of the chosen score', async () => {
    const { onOpenScore } = mountScores(api({}));
    await waitFor(() => expect(screen.getByTestId('explain-financing_readiness')).toBeTruthy());
    fireEvent.click(screen.getByTestId('explain-financing_readiness'));
    expect(onOpenScore).toHaveBeenCalledWith('financing_readiness');
  });

  it('shows Not enough data with what is missing, never 0, when activity is short', async () => {
    mountScores(api({ passport: () => json(PASSPORT_NOT_READY) }));
    await waitFor(() => expect(screen.getByTestId('score-business_health-nodata')).toBeTruthy());

    const bhs = screen.getByTestId('score-business_health-nodata').textContent ?? '';
    expect(bhs).toContain('Not enough data');
    expect(bhs).toContain('3 more weeks');
    expect(bhs).toContain('9 more transactions');
    const frs = screen.getByTestId('score-financing_readiness-nodata').textContent ?? '';
    expect(frs).toContain('7 more weeks');
    expect(frs).toContain('Business Health must be ready first.');
    expect(screen.queryByTestId('gauge-business_health')).toBeNull();
    expect(screen.queryByTestId('gauge-financing_readiness')).toBeNull();
    // The fixed sentence stays wherever the readiness indicator appears.
    expect(screen.getByTestId('frs-disclaimer')).toBeTruthy();
  });

  it('needs 12 weeks for Financing Readiness even when Business Health is ready', async () => {
    mountScores(api({ passport: () => json({ ...PASSPORT_READY, weeks_active: 10 }) }));
    await waitFor(() => expect(screen.getByTestId('gauge-business_health')).toBeTruthy());
    expect(screen.getByTestId('score-financing_readiness-nodata').textContent).toContain(
      '2 more weeks',
    );
  });

  it('shows Not enough data instead of 0 when the value is not a usable number', async () => {
    mountScores(
      api({
        scores: () =>
          json({ ...SCORES, business_health: { ...SCORES.business_health, value: null } }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('score-business_health-nodata')).toBeTruthy());
    expect(screen.queryByTestId('gauge-business_health-number')).toBeNull();
  });

  it('shows an error with retry and an offline message', async () => {
    let fail = true;
    const fetchMock = vi.fn(async (input: Request) => {
      if (fail) throw new TypeError('network');
      return new URL(input.url).pathname === '/v1/passport' ? json(PASSPORT_READY) : json(SCORES);
    });
    mountScores(fetchMock);
    await waitFor(() => expect(screen.getByTestId('scores-error')).toBeTruthy());
    expect(screen.getByTestId('scores-error').textContent).toContain('No internet');
    fail = false;
    fireEvent.click(screen.getByTestId('scores-retry'));
    await waitFor(() => expect(screen.getByTestId('gauge-business_health')).toBeTruthy());
  });

  it('shows a server error with a way to retry', async () => {
    mountScores(api({ scores: () => problem(500, 'internal_error') }));
    await waitFor(() => expect(screen.getByTestId('scores-error')).toBeTruthy());
    expect(screen.queryByTestId('scores-loading')).toBeNull();
  });

  it('renders in French and darija with the fixed sentence, and RTL for darija', async () => {
    mountScores(api({}), 'fr');
    await waitFor(() => expect(screen.getByTestId('gauge-business_health')).toBeTruthy());
    expect(screen.getByTestId('gauge-business_health-level').textContent).toContain('Excellent');
    expect(screen.getByTestId('gauge-financing_readiness-level').textContent).toContain('Fort');
    expect(screen.getByTestId('frs-disclaimer').textContent).toBe(
      'Indicateur de préparation, pas une décision de financement.',
    );
    cleanup();

    mountScores(api({}), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('gauge-business_health')).toBeTruthy());
    expect(screen.getByTestId('gauge-financing_readiness-level').textContent).toContain('قوي');
    expect(screen.getByTestId('frs-disclaimer').textContent).toBe('مؤشر جاهزية، موش قرار تمويل.');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('gauge-business_health').getAttribute('aria-label')).toContain('81');
  });
});

describe('ScoreExplanationScreen', () => {
  function mountExplain(fetchMock: ReturnType<typeof vi.fn>, id: string, lang: Lang = 'en') {
    const onBack = vi.fn();
    mountScreen(fetchMock, <ScoreExplanationScreen scoreId={id} onBack={onBack} />, lang);
    return { onBack };
  }

  it('lists indicators with weight, value and points, and the two biggest steps with actions', async () => {
    const { onBack } = mountExplain(api({}), 'business_health');
    await waitFor(() => expect(screen.getByTestId('explain-plan')).toBeTruthy());

    const regularity = screen.getByTestId('indicator-income_regularity').textContent ?? '';
    expect(regularity).toContain('Income regularity');
    expect(regularity).toContain('30%');
    expect(regularity).toContain('69.4 out of 100');
    expect(regularity).toContain('20.8');
    expect(screen.getByTestId('step-income_regularity').textContent).toContain(
      'Up to 9.2 points to gain',
    );
    expect(screen.getByTestId('step-income_regularity').textContent).toContain(
      'Share your payment link every week.',
    );
    expect(screen.getByTestId('step-record_completeness').textContent).toContain(
      'Up to 7.1 points to gain',
    );
    expect(screen.queryByTestId('step-expense_control')).toBeNull();
    expect(screen.queryByTestId('step-collection_discipline')).toBeNull();
    expect(screen.queryByTestId('explain-disclaimer')).toBeNull();

    fireEvent.click(screen.getByTestId('back-to-scores'));
    expect(onBack).toHaveBeenCalled();
  });

  it('explains time-only indicators without offering them as actions, and repeats the fixed sentence', async () => {
    mountExplain(api({}), 'financing_readiness');
    await waitFor(() => expect(screen.getByTestId('explain-plan')).toBeTruthy());

    expect(screen.getByTestId('explain-disclaimer').textContent).toBe(
      'Readiness indicator, not a financing decision.',
    );
    expect(screen.getByTestId('step-proof_quality')).toBeTruthy();
    expect(screen.getByTestId('step-declared_commitments')).toBeTruthy();
    expect(screen.queryByTestId('step-activity_duration')).toBeNull();
    expect(screen.getByTestId('time-activity_duration').textContent).toBe('Activity duration');
    expect(screen.getByTestId('explain-time').textContent).toContain('grows with the months');
    // Still explained in the list of indicators, with its weight and value.
    expect(screen.getByTestId('indicator-activity_duration').textContent).toContain(
      '66.7 out of 100',
    );
  });

  it('degrades an unknown indicator code to a neutral label', async () => {
    mountExplain(
      api({
        scores: () =>
          json({
            ...SCORES,
            business_health: {
              ...SCORES.business_health,
              indicators: [{ code: 'brand_new', weight_pct: 100, value: 50, tip_key: 'x' }],
            },
          }),
      }),
      'business_health',
    );
    await waitFor(() => expect(screen.getByTestId('indicator-brand_new')).toBeTruthy());
    expect(screen.getByTestId('indicator-brand_new').textContent).toContain('Other indicator');
  });

  it('says so for an unknown score id, without calling a crash', async () => {
    mountExplain(api({}), 'credit_score');
    expect(screen.getByTestId('explain-not-found').textContent).toContain('not available');
  });

  it('shows error with retry, offline copy, and French and darija text', async () => {
    let fail = true;
    const fetchMock = vi.fn(async () => {
      if (fail) throw new TypeError('network');
      return json(SCORES);
    });
    mountExplain(fetchMock, 'business_health', 'fr');
    await waitFor(() => expect(screen.getByTestId('explain-error')).toBeTruthy());
    expect(screen.getByTestId('explain-error').textContent).toContain('Pas d’internet');
    fail = false;
    fireEvent.click(screen.getByTestId('explain-retry'));
    await waitFor(() => expect(screen.getByTestId('explain-plan')).toBeTruthy());
    expect(screen.getByTestId('explain-plan').textContent).toContain('Vos deux plus grands pas');
    cleanup();

    mountExplain(api({}), 'business_health', 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('explain-plan')).toBeTruthy());
    expect(screen.getByTestId('explain-plan').textContent).toContain('أكبر خطوتين ليك');
  });
});
