import type { FinancingCard, MonthlyPaymentSimulation, ScoreResult } from './types.ts';

export type Locale = 'ar-TN' | 'fr' | 'en';

const NOT_AN_OFFER: Record<Locale, 'not an offer'> = {
  'ar-TN': 'not an offer',
  fr: 'not an offer',
  en: 'not an offer',
};

const CARD_TEXT: Record<Locale, readonly { id: string; title: string; body: string }[]> = {
  en: [
    {
      id: 'working-capital',
      title: 'Working capital',
      body: 'Informational card only. Wassla does not lend or decide credit.',
    },
    {
      id: 'equipment',
      title: 'Equipment',
      body: 'Informational card only. No application or lender connection.',
    },
  ],
  fr: [
    {
      id: 'working-capital',
      title: 'Fonds de roulement',
      body: 'Carte informative uniquement. Wassla ne prête pas et ne décide pas du crédit.',
    },
    {
      id: 'equipment',
      title: 'Équipement',
      body: 'Carte informative uniquement. Aucune demande ni connexion à un prêteur.',
    },
  ],
  'ar-TN': [
    {
      id: 'working-capital',
      title: 'رأس المال المتداول',
      body: 'بطاقة معلوماتية فقط. Wassla ما تقرضش وما تقررش في الائتمان.',
    },
    {
      id: 'equipment',
      title: 'التجهيزات',
      body: 'بطاقة معلوماتية فقط. ما فماش طلب ولا ربط بمقرض.',
    },
  ],
};

export function financingCards(locale: Locale, frs?: ScoreResult): readonly FinancingCard[] {
  if (!frs?.available) return [];
  return CARD_TEXT[locale].map((card) => ({
    ...card,
    disclaimer: NOT_AN_OFFER[locale],
  }));
}

export function simulateMonthlyPayment(input: {
  principalMinor: number;
  months: number;
  annualRateBps: number;
  locale?: Locale;
}): MonthlyPaymentSimulation {
  if (!Number.isInteger(input.principalMinor) || input.principalMinor <= 0) {
    throw new Error('principal must be a positive integer in minor units');
  }
  if (!Number.isInteger(input.months) || input.months <= 0) {
    throw new Error('months must be a positive integer');
  }
  if (!Number.isInteger(input.annualRateBps) || input.annualRateBps < 0) {
    throw new Error('annual rate must be a non-negative integer basis-point value');
  }
  const interestMinor = Math.round(
    (input.principalMinor * input.annualRateBps * input.months) / 120_000,
  );
  const totalMinor = input.principalMinor + interestMinor;
  const monthlyPaymentMinor = Math.ceil(totalMinor / input.months);
  return {
    principalMinor: input.principalMinor,
    months: input.months,
    annualRateBps: input.annualRateBps,
    interestMinor,
    totalMinor,
    monthlyPaymentMinor,
    assumptions: [
      'Equal monthly payments.',
      'Interest is simple and calculated on the full principal.',
      'No fees, insurance or taxes are included.',
      'This is an estimate, not an offer or a credit decision.',
    ],
    disclaimer: NOT_AN_OFFER[input.locale ?? 'en'],
  };
}
