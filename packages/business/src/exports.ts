import { createHash } from 'node:crypto';

import type { BooksService } from './books.ts';
import type { BookEntry, Currency, MonthlySummary } from './types.ts';

export interface PrivateExport {
  content: string;
  mimeType: string;
  hash: string;
  expiresAt: Date;
  private: true;
}

export interface MonthlyStatement {
  sellerId: string;
  currency: Currency;
  year: number;
  month: number;
  summary: MonthlySummary;
  topProducts: readonly { product: string; amountMinor: number; sales: number }[];
  entries: readonly BookEntry[];
  simulation: boolean;
  disclaimer: 'From your own records. Estimated, not official accounts.';
}

export interface InvoiceLine {
  description: string;
  amountMinor: number;
}

export interface Invoice {
  orderId: string;
  seller: { name: string; address?: string };
  buyer: { name: string; address?: string };
  lines: readonly InvoiceLine[];
  totalMinor: number;
  feeMinor: number;
  netMinor: number;
  currency: Currency;
  paymentLink?: string;
  simulation: boolean;
  legalNote: 'Not a legal e-invoice unless produced by an approved provider.';
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

export function toCsv(entries: readonly BookEntry[]): string {
  const header = [
    'id',
    'type',
    'category',
    'amountMinor',
    'currency',
    'date',
    'grade',
    'source',
    'status',
    'product',
    'counterparty',
  ];
  const lines = entries.map((entry) =>
    [
      entry.id,
      entry.type,
      entry.category,
      String(entry.amountMinor),
      entry.currency,
      entry.occurredAt.toISOString(),
      String(entry.grade),
      entry.source,
      entry.status,
      entry.product ?? '',
      entry.counterparty ?? '',
    ]
      .map(csvCell)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}

export function createPrivateExport(
  content: string,
  options: { mimeType?: string; now?: Date; ttlMinutes?: number } = {},
): PrivateExport {
  const now = options.now ?? new Date();
  return {
    content,
    mimeType: options.mimeType ?? 'text/csv',
    hash: createHash('sha256').update(content).digest('hex'),
    expiresAt: new Date(now.getTime() + (options.ttlMinutes ?? 10) * 60_000),
    private: true,
  };
}

export function buildMonthlyStatement(input: {
  books: BooksService;
  sellerId: string;
  currency: Currency;
  year: number;
  month: number;
  simulation?: boolean;
}): MonthlyStatement {
  const summary = input.books.monthlySummary(
    input.sellerId,
    input.currency,
    input.year,
    input.month,
  );
  const entries = input.books
    .listEntries(input.sellerId)
    .filter(
      (entry) =>
        entry.currency === input.currency &&
        entry.occurredAt.getUTCFullYear() === input.year &&
        entry.occurredAt.getUTCMonth() + 1 === input.month,
    );
  return {
    sellerId: input.sellerId,
    currency: input.currency,
    year: input.year,
    month: input.month,
    summary,
    topProducts: input.books.topProducts(input.sellerId),
    entries,
    simulation: input.simulation ?? true,
    disclaimer: 'From your own records. Estimated, not official accounts.',
  };
}

export function buildInvoice(input: {
  orderId: string;
  seller: Invoice['seller'];
  buyer: Invoice['buyer'];
  lines: readonly InvoiceLine[];
  feeMinor: number;
  currency: Currency;
  paymentLink?: string;
  simulation?: boolean;
}): Invoice {
  const totalMinor = input.lines.reduce((sum, line) => sum + line.amountMinor, 0);
  if (!Number.isInteger(input.feeMinor) || input.feeMinor < 0) {
    throw new Error('fee must be a non-negative integer');
  }
  if (input.feeMinor > totalMinor) throw new Error('fee cannot exceed the total');
  const invoice: Invoice = {
    orderId: input.orderId,
    seller: input.seller,
    buyer: input.buyer,
    lines: input.lines,
    totalMinor,
    feeMinor: input.feeMinor,
    netMinor: totalMinor - input.feeMinor,
    currency: input.currency,
    simulation: input.simulation ?? true,
    legalNote: 'Not a legal e-invoice unless produced by an approved provider.',
  };
  if (input.paymentLink) invoice.paymentLink = input.paymentLink;
  return invoice;
}
