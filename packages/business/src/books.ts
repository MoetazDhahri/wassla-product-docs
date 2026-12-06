import { randomUUID } from 'node:crypto';

import { isCategoryFor, merchantCategory } from './categories.ts';
import type {
  BookEntry,
  CardSpendEvent,
  CreateManualEntryInput,
  Currency,
  MonthlySummary,
  OrderReleaseEvent,
  SectorMode,
} from './types.ts';

function assertMinor(amount: number, label: string): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error(`${label} must be a positive integer in minor units`);
  }
}

function sameMonth(date: Date, year: number, month: number): boolean {
  return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month;
}

function gradeFor(attachments: readonly string[]): 1 | 2 {
  return attachments.length > 0 ? 2 : 1;
}

export class BooksError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BooksError';
    this.code = code;
  }
}

export class BooksService {
  private readonly entries = new Map<string, BookEntry>();
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date());
  }

  createManualEntry(input: CreateManualEntryInput): BookEntry {
    assertMinor(input.amountMinor, 'amount');
    if (!isCategoryFor(input.category, input.type)) {
      throw new BooksError('category', 'category is not in the fixed list for this entry type');
    }
    const now = input.now ?? this.now();
    if (input.occurredAt.getTime() > now.getTime()) {
      throw new BooksError('future_date', 'entry date cannot be in the future');
    }
    if (input.clientId) {
      const existing = [...this.entries.values()].find(
        (entry) =>
          entry.sellerId === input.sellerId &&
          entry.clientId === input.clientId &&
          entry.source !== 'order' &&
          entry.source !== 'card',
      );
      if (existing) return structuredClone(existing);
    }
    const attachments = input.attachments ?? [];
    const entry: BookEntry = {
      id: randomUUID(),
      sellerId: input.sellerId,
      type: input.type,
      category: input.category,
      amountMinor: input.amountMinor,
      currency: input.currency,
      occurredAt: new Date(input.occurredAt),
      createdAt: new Date(now),
      attachments: [...attachments],
      grade: gradeFor(attachments),
      source: input.source ?? 'manual',
      status: 'saved',
    };
    if (input.product) entry.product = input.product;
    if (input.counterparty) entry.counterparty = input.counterparty;
    if (input.note) entry.note = input.note;
    if (input.clientId) entry.clientId = input.clientId;
    this.entries.set(entry.id, entry);
    return structuredClone(entry);
  }

  editEntry(
    entryId: string,
    changes: {
      category?: string;
      amountMinor?: number;
      occurredAt?: Date;
      product?: string;
      counterparty?: string;
      note?: string;
    },
  ): BookEntry {
    const entry = this.require(entryId);
    if (entry.source === 'order' || entry.source === 'card' || entry.source === 'system') {
      throw new BooksError('immutable', 'system entries can only be annotated');
    }
    if (entry.status === 'voided') {
      throw new BooksError('voided', 'a voided entry cannot be edited');
    }
    if (changes.amountMinor !== undefined) assertMinor(changes.amountMinor, 'amount');
    if (changes.category && !isCategoryFor(changes.category, entry.type)) {
      throw new BooksError('category', 'category is not in the fixed list for this entry type');
    }
    if (changes.occurredAt && changes.occurredAt.getTime() > this.now().getTime()) {
      throw new BooksError('future_date', 'entry date cannot be in the future');
    }
    if (changes.category) entry.category = changes.category;
    if (changes.amountMinor !== undefined) entry.amountMinor = changes.amountMinor;
    if (changes.occurredAt) entry.occurredAt = new Date(changes.occurredAt);
    if (changes.product !== undefined) entry.product = changes.product;
    if (changes.counterparty !== undefined) entry.counterparty = changes.counterparty;
    if (changes.note !== undefined) entry.note = changes.note;
    return structuredClone(entry);
  }

  attachEvidence(entryId: string, attachment: string): BookEntry {
    const entry = this.require(entryId);
    if (entry.source === 'order' || entry.source === 'card' || entry.source === 'system') {
      throw new BooksError('immutable', 'system entries are already third-party verified');
    }
    entry.attachments = [...entry.attachments, attachment];
    if (entry.grade === 1) entry.grade = 2;
    return structuredClone(entry);
  }

  voidEntry(entryId: string, reason: string): BookEntry {
    const entry = this.require(entryId);
    if (entry.source === 'order' || entry.source === 'card' || entry.source === 'system') {
      throw new BooksError('immutable', 'system entries cannot be deleted');
    }
    if (entry.status === 'voided') return structuredClone(entry);
    entry.status = 'voided';
    entry.note = [entry.note, `void: ${reason}`].filter(Boolean).join(' ');
    return structuredClone(entry);
  }

  annotateEntry(entryId: string, note: string): BookEntry {
    const entry = this.require(entryId);
    entry.note = [entry.note, note].filter(Boolean).join(' ');
    return structuredClone(entry);
  }

  applyOrderRelease(event: OrderReleaseEvent): readonly BookEntry[] {
    const existing = this.findByLink(event.orderId);
    if (existing.length > 0) return existing;
    assertMinor(event.grossMinor, 'gross');
    assertMinor(event.feeMinor, 'fee');
    if (event.netMinor !== event.grossMinor - event.feeMinor) {
      throw new BooksError('totals', 'net must equal gross minus fee');
    }
    const income: BookEntry = {
      id: randomUUID(),
      sellerId: event.sellerId,
      type: 'income',
      category: 'INC-PROD',
      amountMinor: event.grossMinor,
      currency: event.currency,
      occurredAt: new Date(event.releasedAt),
      createdAt: this.now(),
      attachments: [],
      grade: 3,
      source: 'order',
      status: 'saved',
      link: { kind: 'order', id: event.orderId },
    };
    if (event.product) income.product = event.product;
    if (event.counterparty) income.counterparty = event.counterparty;
    const fee: BookEntry = {
      id: randomUUID(),
      sellerId: event.sellerId,
      type: 'expense',
      category: 'EXP-FEE-W',
      amountMinor: event.feeMinor,
      currency: event.currency,
      occurredAt: new Date(event.releasedAt),
      createdAt: this.now(),
      attachments: [],
      grade: 3,
      source: 'system',
      status: 'saved',
      link: { kind: 'order', id: event.orderId },
    };
    this.entries.set(income.id, income);
    this.entries.set(fee.id, fee);
    return [structuredClone(income), structuredClone(fee)];
  }

  applyOrderRefund(
    orderId: string,
    sellerId: string,
    refundedAt: Date,
    currency: Currency,
  ): readonly BookEntry[] {
    const originals = this.findByLink(orderId).filter(
      (entry) =>
        entry.sellerId === sellerId && (entry.source === 'order' || entry.source === 'system'),
    );
    if (originals.length === 0) return [];
    const existingReversal = [...this.entries.values()].find(
      (entry) => entry.link?.kind === 'refund' && entry.link.id === orderId,
    );
    if (existingReversal) return [];
    return originals.map((original) => {
      const reversal: BookEntry = {
        id: randomUUID(),
        sellerId,
        type: original.type === 'income' ? 'expense' : 'income',
        category: original.category,
        amountMinor: original.amountMinor,
        currency,
        occurredAt: new Date(refundedAt),
        createdAt: this.now(),
        attachments: [],
        grade: original.grade,
        source: 'refund',
        status: 'saved',
        link: { kind: 'refund', id: orderId },
      };
      this.entries.set(reversal.id, reversal);
      return structuredClone(reversal);
    });
  }

  applyCardSpend(event: CardSpendEvent): BookEntry {
    const existing = [...this.entries.values()].find(
      (entry) => entry.link?.kind === 'card' && entry.link.id === event.transactionId,
    );
    if (existing) return structuredClone(existing);
    assertMinor(event.amountMinor, 'amount');
    const mapped = merchantCategory(
      event.merchantGroup,
      event.sectorMode as SectorMode | undefined,
    );
    if (mapped.blocked) {
      throw new BooksError('blocked_merchant', 'this merchant category is blocked');
    }
    const entry: BookEntry = {
      id: randomUUID(),
      sellerId: event.sellerId,
      type: 'expense',
      category: mapped.category,
      amountMinor: event.amountMinor,
      currency: event.currency,
      occurredAt: new Date(event.settledAt),
      createdAt: this.now(),
      attachments: [],
      grade: 3,
      source: 'card',
      status: 'saved',
      link: { kind: 'card', id: event.transactionId },
    };
    this.entries.set(entry.id, entry);
    return structuredClone(entry);
  }

  applyCardReversal(transactionId: string, sellerId: string, at: Date): BookEntry | undefined {
    const original = [...this.entries.values()].find(
      (entry) =>
        entry.sellerId === sellerId &&
        entry.link?.kind === 'card' &&
        entry.link.id === transactionId,
    );
    if (!original) return undefined;
    const existing = [...this.entries.values()].find(
      (entry) => entry.link?.kind === 'refund' && entry.link.id === transactionId,
    );
    if (existing) return structuredClone(existing);
    const reversal: BookEntry = {
      ...original,
      id: randomUUID(),
      type: 'income',
      source: 'refund',
      occurredAt: new Date(at),
      createdAt: this.now(),
      link: { kind: 'refund', id: transactionId },
    };
    this.entries.set(reversal.id, reversal);
    return structuredClone(reversal);
  }

  importEntry(
    input: Omit<BookEntry, 'id' | 'attachments'> & {
      id?: string;
      attachments?: readonly string[];
    },
  ): BookEntry {
    assertMinor(input.amountMinor, 'amount');
    if (!isCategoryFor(input.category, input.type)) {
      throw new BooksError('category', 'category is not in the fixed list for this entry type');
    }
    const entry: BookEntry = {
      ...input,
      id: input.id ?? randomUUID(),
      occurredAt: new Date(input.occurredAt),
      createdAt: new Date(input.createdAt),
      attachments: [...(input.attachments ?? [])],
    };
    this.entries.set(entry.id, entry);
    return structuredClone(entry);
  }

  listEntries(sellerId: string): readonly BookEntry[] {
    return [...this.entries.values()]
      .filter((entry) => entry.sellerId === sellerId)
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
      .map((entry) => structuredClone(entry));
  }

  monthlySummary(
    sellerId: string,
    currency: Currency,
    year: number,
    month: number,
  ): MonthlySummary {
    const entries = [...this.entries.values()].filter(
      (entry) =>
        entry.sellerId === sellerId &&
        entry.currency === currency &&
        entry.status === 'saved' &&
        sameMonth(entry.occurredAt, year, month),
    );
    let incomeMinor = 0;
    let expensesMinor = 0;
    const byGrade = { grade1: 0, grade2: 0, grade3: 0 };
    for (const entry of entries) {
      if (entry.type === 'income') incomeMinor += entry.amountMinor;
      else expensesMinor += entry.amountMinor;
      byGrade[`grade${entry.grade}`] += 1;
    }
    return {
      sellerId,
      currency,
      year,
      month,
      incomeMinor,
      expensesMinor,
      netMinor: incomeMinor - expensesMinor,
      entryCount: entries.length,
      byGrade,
    };
  }

  topProducts(
    sellerId: string,
    limit = 3,
  ): readonly { product: string; amountMinor: number; sales: number }[] {
    const totals = new Map<string, { amountMinor: number; sales: number }>();
    for (const entry of this.entries.values()) {
      if (
        entry.sellerId !== sellerId ||
        entry.type !== 'income' ||
        entry.status !== 'saved' ||
        !entry.product
      ) {
        continue;
      }
      const current = totals.get(entry.product) ?? { amountMinor: 0, sales: 0 };
      current.amountMinor += entry.amountMinor;
      current.sales += 1;
      totals.set(entry.product, current);
    }
    return [...totals.entries()]
      .map(([product, value]) => ({ product, ...value }))
      .sort(
        (left, right) =>
          right.amountMinor - left.amountMinor ||
          right.sales - left.sales ||
          left.product.localeCompare(right.product),
      )
      .slice(0, limit);
  }

  gradeShares(sellerId: string): { grade3: number; grade2: number; grade1: number } {
    const income = [...this.entries.values()].filter(
      (entry) => entry.sellerId === sellerId && entry.type === 'income' && entry.status === 'saved',
    );
    const total = income.reduce((sum, entry) => sum + entry.amountMinor, 0);
    if (total === 0) return { grade3: 0, grade2: 0, grade1: 0 };
    const byGrade = { 3: 0, 2: 0, 1: 0 };
    for (const entry of income) byGrade[entry.grade] += entry.amountMinor;
    return {
      grade3: byGrade[3] / total,
      grade2: byGrade[2] / total,
      grade1: byGrade[1] / total,
    };
  }

  private findByLink(id: string): readonly BookEntry[] {
    return [...this.entries.values()]
      .filter((entry) => entry.link?.id === id)
      .map((entry) => structuredClone(entry));
  }

  private require(entryId: string): BookEntry {
    const entry = this.entries.get(entryId);
    if (!entry) throw new BooksError('not_found', 'entry not found');
    return entry;
  }
}
