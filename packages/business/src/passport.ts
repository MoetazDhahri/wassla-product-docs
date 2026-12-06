import { createHash, randomUUID } from 'node:crypto';

import type { BooksService } from './books.ts';
import type { PassportDocument, PassportSeller, ScoreResult } from './types.ts';

const FIXED_SENTENCE =
  "Document issued by Wassla from the seller's own data; not an official document.";

function weeksBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / (7 * 86_400_000)));
}

function wholeMonths(from: Date, to: Date): number {
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + (to.getUTCMonth() - from.getUTCMonth());
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

function largestRemainder(values: readonly number[], total = 100): number[] {
  const sum = values.reduce((acc, value) => acc + value, 0);
  if (sum === 0) return values.map(() => 0);
  const raw = values.map((value) => (value / sum) * total);
  const floors = raw.map((value) => Math.floor(value));
  let remaining = total - floors.reduce((acc, value) => acc + value, 0);
  const order = raw
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((left, right) => right.remainder - left.remainder);
  for (const item of order) {
    if (remaining <= 0) break;
    floors[item.index] += 1;
    remaining -= 1;
  }
  return floors;
}

export interface PassportIssueInput {
  seller: PassportSeller;
  books: BooksService;
  now?: Date;
  showScores?: boolean;
  scores?: { bhs: ScoreResult; frs: ScoreResult };
}

export interface PassportEligibility {
  eligible: boolean;
  weeks: number;
  transactions: number;
  missing: readonly string[];
}

export class PassportService {
  private readonly documents = new Map<string, PassportDocument>();
  private readonly versions = new Map<string, number>();

  eligibility(sellerId: string, books: BooksService, now = new Date()): PassportEligibility {
    const entries = books.listEntries(sellerId).filter((entry) => entry.status === 'saved');
    const first = entries.at(-1)?.occurredAt;
    const weeks = first ? weeksBetween(first, now) : 0;
    const transactions = entries.filter((entry) => {
      const cutoff = new Date(now.getTime() - 12 * 7 * 86_400_000);
      return entry.occurredAt.getTime() >= cutoff.getTime();
    }).length;
    const missing: string[] = [];
    if (weeks < 8) missing.push(`${8 - weeks} more week(s)`);
    if (transactions < 30) missing.push(`${30 - transactions} more transaction(s)`);
    return { eligible: missing.length === 0, weeks, transactions, missing };
  }

  issue(input: PassportIssueInput): PassportDocument {
    const now = input.now ?? new Date();
    const eligibility = this.eligibility(input.seller.id, input.books, now);
    if (!eligibility.eligible) {
      throw new PassportError(
        'not_enough_data',
        `Not enough data: ${eligibility.missing.join(', ')}`,
      );
    }
    const entries = input.books
      .listEntries(input.seller.id)
      .filter((entry) => entry.status === 'saved');
    const first = entries.at(-1)?.occurredAt ?? now;
    const cutoff = new Date(now.getTime() - 12 * 7 * 86_400_000);
    const windowEntries = entries.filter((entry) => entry.occurredAt.getTime() >= cutoff.getTime());
    const income = windowEntries.filter((entry) => entry.type === 'income');
    const expenses = windowEntries.filter((entry) => entry.type === 'expense');
    const totalIncome = income.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const totalExpenses = expenses.reduce((sum, entry) => sum + entry.amountMinor, 0);
    const gradeTotals = { 3: 0, 2: 0, 1: 0 };
    for (const entry of income) gradeTotals[entry.grade] += entry.amountMinor;
    const percents = largestRemainder([gradeTotals[3], gradeTotals[2], gradeTotals[1]]);
    const scores =
      input.showScores && input.scores
        ? { bhs: input.scores.bhs, frs: input.scores.frs }
        : undefined;

    const version = (this.versions.get(input.seller.id) ?? 0) + 1;
    this.versions.set(input.seller.id, version);
    for (const existing of this.documents.values()) {
      if (existing.sellerId === input.seller.id && existing.status === 'valid') {
        existing.status = 'superseded';
      }
    }

    const fields: PassportDocument['fields'] = {
      identity: {
        name: input.seller.name,
        activityType: input.seller.activityType,
        governorate: input.seller.governorate,
      },
      activityMonths: wholeMonths(first, now),
      transactions: windowEntries.length,
      averageMonthlyIncomeMinor: Math.round(totalIncome / 3),
      averageMonthlyExpensesMinor: Math.round(totalExpenses / 3),
      incomeShares: [
        { grade: 3, percent: percents[0] ?? 0 },
        { grade: 2, percent: percents[1] ?? 0 },
        { grade: 1, percent: percents[2] ?? 0 },
      ],
      topProducts: input.books.topProducts(input.seller.id, 3),
      verificationToken: randomUUID(),
    };
    if (scores) fields.scores = scores;
    const base = {
      id: randomUUID(),
      sellerId: input.seller.id,
      version,
      issuedAt: now,
      status: 'valid' as const,
      fixedSentence: FIXED_SENTENCE,
      scoresVisible: Boolean(scores),
      fields,
    };
    const hash = createHash('sha256').update(JSON.stringify(base.fields)).digest('hex');
    const document: PassportDocument = { ...base, hash };
    this.documents.set(document.id, document);
    return structuredClone(document);
  }

  get(documentId: string): PassportDocument | undefined {
    const document = this.documents.get(documentId);
    return document ? structuredClone(document) : undefined;
  }

  withdraw(documentId: string, sellerId: string): PassportDocument {
    const document = this.documents.get(documentId);
    if (!document || document.sellerId !== sellerId) {
      throw new PassportError('not_found', 'Passport not found');
    }
    document.status = 'withdrawn';
    return structuredClone(document);
  }

  verify(
    documentId: string,
    presentedHash: string,
    now = new Date(),
  ): {
    status: PassportDocument['status'];
    unchanged: boolean;
    olderThan90Days: boolean;
    initials: string;
  } {
    const document = this.documents.get(documentId);
    if (!document) throw new PassportError('not_found', 'Passport not found');
    return {
      status: document.status,
      unchanged: document.hash === presentedHash,
      olderThan90Days: now.getTime() - document.issuedAt.getTime() > 90 * 86_400_000,
      initials: document.fields.identity.name
        .split(/\s+/)
        .map((part) => part[0] ?? '')
        .join('')
        .slice(0, 3),
    };
  }
}

export class PassportError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PassportError';
    this.code = code;
  }
}
