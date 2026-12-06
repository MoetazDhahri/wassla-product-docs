import { BooksError } from './books.ts';
import type { BooksService } from './books.ts';
import { isCategoryFor } from './categories.ts';
import type { BookEntry, CreateManualEntryInput } from './types.ts';

export interface OfflineEntryInput extends CreateManualEntryInput {
  clientId: string;
  createdAt: Date;
}

export interface OfflineRejection {
  clientId: string;
  reason: string;
}

export interface OfflineSyncResult {
  accepted: readonly BookEntry[];
  rejected: readonly OfflineRejection[];
}

function isMoneyMoving(input: OfflineEntryInput): boolean {
  const code = input.category.trim().toUpperCase();
  return (
    code.startsWith('MOVE-') ||
    code.startsWith('PAY-') ||
    code.startsWith('WITHDRAW') ||
    code.startsWith('REFUND-') ||
    !isCategoryFor(input.category, input.type)
  );
}

export class OfflineSyncService {
  private readonly books: BooksService;

  constructor(books: BooksService) {
    this.books = books;
  }

  sync(entries: readonly OfflineEntryInput[]): OfflineSyncResult {
    const accepted: BookEntry[] = [];
    const rejected: OfflineRejection[] = [];

    for (const entry of entries) {
      if (isMoneyMoving(entry)) {
        rejected.push({
          clientId: entry.clientId,
          reason: 'offline queue accepts Books entries only, not money movement',
        });
        continue;
      }
      try {
        accepted.push(
          this.books.createManualEntry({
            ...entry,
            now: entry.createdAt,
          }),
        );
      } catch (error) {
        rejected.push({
          clientId: entry.clientId,
          reason: error instanceof BooksError ? error.message : 'entry could not be saved',
        });
      }
    }

    return { accepted, rejected };
  }
}
