import type { BooksService } from './books.ts';
import { computeBhs, computeFrs } from './scores.ts';
import type { BhsInput, FrsInput, ScoreResult } from './types.ts';

export const HAMDI_SELLER_ID = 'seller-hamdi';
export const NEW_SELLER_ID = 'seller-new';

export const HAMDI_BHS_INPUT: BhsInput = {
  weeklyIncomeMinor: [
    420_000, 380_000, 0, 450_000, 500_000, 470_000, 390_000, 0, 520_000, 480_000, 430_000, 460_000,
  ],
  expensesMinor: 2_150_000,
  weeksWithEntry: 10,
  grade23Share: 0.6,
  paymentsDue: 7,
  paymentsOnTime: 6,
};

export function hamdiScores(): { bhs: ScoreResult; frs: ScoreResult } {
  const bhs = computeBhs(HAMDI_BHS_INPUT);
  const frsInput: FrsInput = {
    bhs,
    monthsSinceFirstEntry: 8,
    shares: { grade3: 0.4, grade2: 0.35, grade1: 0.25 },
    declaredInstallmentsMinor: 150_000,
    averageMonthlyProfitMinor: 783_333,
    fileItemsCompleted: 5,
  };
  return { bhs, frs: computeFrs(frsInput) };
}

export interface DemoSeedResult {
  hamdiEntries: number;
  newSellerEntries: number;
  scores: { bhs: ScoreResult; frs: ScoreResult };
}

export function seedDemo(books: BooksService, now = new Date()): DemoSeedResult {
  const grade3 = Array.from({ length: 10 }, () => 180_000);
  const grade2 = [
    ...Array.from({ length: 5 }, () => 160_000),
    ...Array.from({ length: 5 }, () => 155_000),
  ];
  const grade1 = [
    ...Array.from({ length: 5 }, () => 115_000),
    ...Array.from({ length: 5 }, () => 110_000),
  ];
  const products = ['olive oil', 'dates', 'harissa'];
  const grades: readonly { grade: 1 | 2 | 3; amounts: number[] }[] = [
    { grade: 3, amounts: grade3 },
    { grade: 2, amounts: grade2 },
    { grade: 1, amounts: grade1 },
  ];

  let index = 0;
  for (const group of grades) {
    for (const amountMinor of group.amounts) {
      const occurredAt = new Date(now.getTime() - ((index % 12) * 7 + (index % 5)) * 86_400_000);
      books.importEntry({
        sellerId: HAMDI_SELLER_ID,
        type: 'income',
        category: 'INC-PROD',
        amountMinor,
        currency: 'TND',
        occurredAt,
        createdAt: occurredAt,
        product: products[index % products.length],
        attachments: group.grade === 2 ? ['receipt'] : [],
        grade: group.grade,
        source: group.grade === 3 ? 'order' : 'manual',
        status: 'saved',
        link: group.grade === 3 ? { kind: 'order', id: `seed-order-${index}` } : undefined,
      });
      index += 1;
    }
  }

  const expenseAmounts = [
    ...Array.from({ length: 5 }, () => 250_000),
    ...Array.from({ length: 5 }, () => 180_000),
  ];
  for (const [expenseIndex, amountMinor] of expenseAmounts.entries()) {
    const occurredAt = new Date(
      now.getTime() - ((expenseIndex % 12) * 7 + (expenseIndex % 4)) * 86_400_000,
    );
    books.importEntry({
      sellerId: HAMDI_SELLER_ID,
      type: 'expense',
      category: expenseIndex % 2 === 0 ? 'EXP-PACK' : 'EXP-TRANS',
      amountMinor,
      currency: 'TND',
      occurredAt,
      createdAt: occurredAt,
      attachments: expenseIndex % 2 === 0 ? ['receipt'] : [],
      grade: expenseIndex % 2 === 0 ? 2 : 1,
      source: 'manual',
      status: 'saved',
    });
  }

  for (let i = 0; i < 3; i += 1) {
    const occurredAt = new Date(now.getTime() - (i + 1) * 7 * 86_400_000);
    books.importEntry({
      sellerId: NEW_SELLER_ID,
      type: 'income',
      category: 'INC-PROD',
      amountMinor: 80_000 + i * 10_000,
      currency: 'TND',
      occurredAt,
      createdAt: occurredAt,
      product: 'soap',
      attachments: [],
      grade: 1,
      source: 'manual',
      status: 'saved',
    });
  }

  return { hamdiEntries: 40, newSellerEntries: 3, scores: hamdiScores() };
}
