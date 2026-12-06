import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BooksScreen } from '../src/features/books/BooksScreen';
import { createEntryQueue } from '../src/features/books/entry-queue';
import { systemNow } from '../src/lib/clock';
import { callsTo, entry, fakeApi, json, mount } from './books-harness';

afterEach(cleanup);

describe('default clock', () => {
  it('is one stable function, so screens that omit `now` do not reload in a loop', () => {
    expect(systemNow).toBe(systemNow);
    expect(systemNow()).toBeInstanceOf(Date);
  });

  it('loads the Books overview once, not on every render, when no clock is passed', async () => {
    const fetchMock = fakeApi({
      'GET /v1/books/summary': () =>
        json({
          currency: 'EUR',
          from: '2026-11-30',
          to: '2026-12-06',
          income_minor: 0,
          expense_minor: 0,
          net_minor: 0,
          entry_count: 0,
          by_grade: { grade_1: 0, grade_2: 0, grade_3: 0 },
          by_category: [],
          disclaimer_key: 'books.disclaimer',
        }),
      'GET /v1/books/entries': () => json({ items: [entry()], next_cursor: null }),
    });
    mount(fetchMock, <BooksScreen onOpenEntry={() => undefined} queue={createEntryQueue()} />);
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/v1/books/summary')).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(callsTo(fetchMock, 'GET', '/v1/books/summary')).toHaveLength(1);
    expect(callsTo(fetchMock, 'GET', '/v1/books/entries')).toHaveLength(1);
    expect(screen.queryAllByRole('progressbar')).toHaveLength(0);
  });
});
