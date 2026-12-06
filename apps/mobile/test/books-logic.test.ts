import { describe, expect, it } from 'vitest';
import { amountToText, parseAmount, parseCount } from '../src/features/books/amount';
import {
  FROZEN_CATEGORIES,
  categoriesFor,
  categoryLabelKey,
} from '../src/features/books/categories';
import { KeyedAttempt } from '../src/features/books/core';
import { isRealDay, periodRange, tunisHour, tunisToday } from '../src/features/books/dates';
import { createEntryQueue } from '../src/features/books/entry-queue';
import { validateEntry } from '../src/features/books/entry-validate';
import { gradeLook, sourceLabelKey, stockReasonKey } from '../src/features/books/look';
import { insideSendWindow } from '../src/features/collections/CollectionsScreen';
import { accountLook, amountsDue } from '../src/features/customers/balance';
import { booksArTN, booksEn, booksFr } from '../src/i18n/books-messages';

describe('amounts', () => {
  it('parses euros with two decimals and dinars with three, without floating point', () => {
    expect(parseAmount('45', 'EUR')).toEqual({ ok: true, minor: 4500 });
    expect(parseAmount('45,50', 'EUR')).toEqual({ ok: true, minor: 4550 });
    expect(parseAmount('12.345', 'TND')).toEqual({ ok: true, minor: 12345 });
    expect(parseAmount('0.1', 'EUR')).toEqual({ ok: true, minor: 10 });
  });

  it('refuses empty, zero, too many decimals and letters', () => {
    expect(parseAmount('', 'EUR')).toEqual({ ok: false, reason: 'empty' });
    expect(parseAmount('0', 'EUR')).toEqual({ ok: false, reason: 'zero' });
    expect(parseAmount('1.234', 'EUR')).toEqual({ ok: false, reason: 'format' });
    expect(parseAmount('12a', 'EUR')).toEqual({ ok: false, reason: 'format' });
    expect(parseAmount('-5', 'EUR')).toEqual({ ok: false, reason: 'format' });
  });

  it('writes minor units back as text and parses whole counts', () => {
    expect(amountToText(4500, 'EUR')).toBe('45.00');
    expect(amountToText(12345, 'TND')).toBe('12.345');
    expect(parseCount('12')).toBe(12);
    expect(parseCount('0', 1)).toBeNull();
    expect(parseCount('1.5')).toBeNull();
  });
});

describe('dates in the Tunis calendar', () => {
  it('uses the Tunis day, not the UTC day', () => {
    // 23:30 UTC on 5 Dec is already 6 Dec in Tunisia.
    expect(tunisToday(new Date('2026-12-05T23:30:00Z'))).toBe('2026-12-06');
    expect(tunisHour(new Date('2026-12-05T18:00:00Z'))).toBe(19);
  });

  it('gives the last seven days for a week and the month so far for a month', () => {
    const now = new Date('2026-12-05T10:00:00Z');
    expect(periodRange('week', now)).toEqual({ from: '2026-11-29', to: '2026-12-05' });
    expect(periodRange('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-05' });
  });

  it('accepts only real calendar days', () => {
    expect(isRealDay('2026-12-31')).toBe(true);
    expect(isRealDay('2026-02-30')).toBe(false);
    expect(isRealDay('31/12/2026')).toBe(false);
  });
});

describe('entry validation', () => {
  const values = { amount: '45', category: 'EXP-PACK', date: '2026-12-04', title: '', note: '' };

  it('passes a good entry and flags each bad field', () => {
    expect(validateEntry(values, 'EUR', '2026-12-05')).toEqual({});
    const bad = validateEntry(
      { ...values, amount: '', category: '', date: '2026-12-06' },
      'EUR',
      '2026-12-05',
    );
    expect(bad).toEqual({
      amount: 'books.entry.error.amountRequired',
      category: 'books.entry.error.categoryRequired',
      date: 'books.entry.error.dateFuture',
    });
  });
});

describe('categories, labels and unknown values', () => {
  it('has the frozen list with a label for each code', () => {
    expect(FROZEN_CATEGORIES).toHaveLength(23);
    expect(categoriesFor(FROZEN_CATEGORIES, 'income')).toHaveLength(4);
    for (const { code } of FROZEN_CATEGORIES) {
      expect(categoryLabelKey(code)).toBe(`books.category.${code}`);
    }
  });

  it('degrades an unknown code, source or reason to a neutral label', () => {
    expect(categoryLabelKey('EXP-NEW')).toBe('books.category.unknown');
    expect(sourceLabelKey('telepathy')).toBe('books.source.other');
    expect(stockReasonKey('MAGIC')).toBe('books.stock.reason.other');
    expect(gradeLook(9).labelKey).toBe('books.grade.1');
  });

  it('has the same keys in English, French and darija, none empty', () => {
    const keys = Object.keys(booksEn);
    expect(Object.keys(booksFr).sort()).toEqual([...keys].sort());
    expect(Object.keys(booksArTN).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      expect((booksFr as Record<string, string>)[key]).not.toBe('');
      expect((booksArTN as Record<string, string>)[key]).not.toBe('');
    }
  });
});

describe('offline queue', () => {
  const body = {
    kind: 'expense' as const,
    amount_minor: 100,
    currency: 'EUR' as const,
    category_code: 'EXP-PACK',
    occurred_on: '2026-12-04',
  };

  it('keeps entries across a restart when a store exists, and tells listeners', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    };
    const queue = createEntryQueue(store);
    let calls = 0;
    queue.subscribe(() => (calls += 1));
    queue.add({ clientEntryId: 'a', body, queuedAt: 'x', rejected: false });
    queue.markRejected('a');
    expect(calls).toBe(2);
    expect(createEntryQueue(store).list()).toEqual([
      { clientEntryId: 'a', body, queuedAt: 'x', rejected: true },
    ]);
    queue.remove('a');
    expect(queue.list()).toEqual([]);
  });
});

describe('idempotency keys per payload', () => {
  it('reuses the key for the same payload and renews it for a changed one', () => {
    let n = 0;
    const attempt = new KeyedAttempt(() => `key-${++n}`);
    expect(attempt.keyFor({ a: 1 })).toBe('key-1');
    expect(attempt.keyFor({ a: 1 })).toBe('key-1');
    expect(attempt.keyFor({ a: 2 })).toBe('key-2');
    attempt.clear();
    expect(attempt.keyFor({ a: 2 })).toBe('key-3');
  });
});

describe('collections send window and customer balances', () => {
  it('is open from 08:00 up to 20:00 Tunis time', () => {
    expect(insideSendWindow(new Date('2026-12-05T06:59:00Z'))).toBe(false); // 07:59
    expect(insideSendWindow(new Date('2026-12-05T07:00:00Z'))).toBe(true); // 08:00
    expect(insideSendWindow(new Date('2026-12-05T18:59:00Z'))).toBe(true); // 19:59
    expect(insideSendWindow(new Date('2026-12-05T19:00:00Z'))).toBe(false); // 20:00
  });

  it('keeps currencies apart and never reads an overpayment as a debt', () => {
    const balances = [
      { currency: 'EUR' as const, amount_minor: 3000 },
      { currency: 'TND' as const, amount_minor: -500 },
    ];
    expect(amountsDue(balances)).toEqual([{ currency: 'EUR', amountMinor: 3000 }]);
    expect(accountLook(balances).labelKey).toBe('books.customers.chip.due');
    expect(accountLook([]).labelKey).toBe('books.customers.chip.clear');
    expect(accountLook([{ currency: 'EUR', amount_minor: -1 }]).labelKey).toBe(
      'books.customers.chip.over',
    );
  });
});
