import type { BooksService } from './books.ts';
import type { InventoryService } from './inventory.ts';
import type { Currency, MonthlySummary } from './types.ts';

export interface MonthComparison {
  current: MonthlySummary;
  previous: MonthlySummary;
  incomeDeltaMinor: number;
  expenseDeltaMinor: number;
  netDeltaMinor: number;
}

export interface Goal {
  id: string;
  sellerId: string;
  metric: 'income' | 'expenses' | 'net';
  targetMinor: number;
  currency: Currency;
  start: Date;
  end: Date;
}

export interface GoalProgress {
  goal: Goal;
  currentMinor: number;
  progress: number;
}

export interface PeerComparison {
  value: number;
  peerAverage: number;
  peerGroupSize: number;
  available: true;
}

export class GrowthService {
  private readonly books: BooksService;
  private readonly inventory: InventoryService;

  constructor(books: BooksService, inventory: InventoryService) {
    this.books = books;
    this.inventory = inventory;
  }

  monthComparison(input: {
    sellerId: string;
    currency: Currency;
    year: number;
    month: number;
  }): MonthComparison {
    const previousDate = new Date(Date.UTC(input.year, input.month - 2, 1));
    const current = this.books.monthlySummary(
      input.sellerId,
      input.currency,
      input.year,
      input.month,
    );
    const previous = this.books.monthlySummary(
      input.sellerId,
      input.currency,
      previousDate.getUTCFullYear(),
      previousDate.getUTCMonth() + 1,
    );
    return {
      current,
      previous,
      incomeDeltaMinor: current.incomeMinor - previous.incomeMinor,
      expenseDeltaMinor: current.expensesMinor - previous.expensesMinor,
      netDeltaMinor: current.netMinor - previous.netMinor,
    };
  }

  goalProgress(goal: Goal): GoalProgress {
    const entries = this.books
      .listEntries(goal.sellerId)
      .filter(
        (entry) =>
          entry.currency === goal.currency &&
          entry.status === 'saved' &&
          entry.occurredAt.getTime() >= goal.start.getTime() &&
          entry.occurredAt.getTime() <= goal.end.getTime(),
      );
    const income = entries
      .filter((entry) => entry.type === 'income')
      .reduce((sum, entry) => sum + entry.amountMinor, 0);
    const expenses = entries
      .filter((entry) => entry.type === 'expense')
      .reduce((sum, entry) => sum + entry.amountMinor, 0);
    const currentMinor =
      goal.metric === 'income' ? income : goal.metric === 'expenses' ? expenses : income - expenses;
    return {
      goal,
      currentMinor,
      progress: goal.targetMinor === 0 ? 0 : currentMinor / goal.targetMinor,
    };
  }

  peerComparison(input: {
    value: number;
    peerAverage: number;
    peerGroupSize: number;
  }): PeerComparison | undefined {
    if (input.peerGroupSize < 10) return undefined;
    return {
      value: input.value,
      peerAverage: input.peerAverage,
      peerGroupSize: input.peerGroupSize,
      available: true,
    };
  }

  stockSuggestions(sellerId: string): ReturnType<InventoryService['stockPlan']> {
    return this.inventory.stockPlan(sellerId);
  }
}
