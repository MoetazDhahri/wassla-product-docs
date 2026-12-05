import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BooksScreen } from '../src/features/books/BooksScreen';
import { createEntryQueue } from '../src/features/books/entry-queue';
import { NOW, bodyOf, callsTo, entry, fakeApi, json, mount, problem } from './books-harness';

afterEach(cleanup);

const SUMMARY = {
  currency: 'EUR',
  from: '2026-11-29',
  to: '2026-12-05',
  income_minor: 7680,
  expense_minor: 4500,
  net_minor: 3180,
  entry_count: 2,
  by_grade: { grade_1: 1, grade_2: 0, grade_3: 1 },
  by_category: [
    { category_code: 'INC-PROD', kind: 'income', total_minor: 7680 },
    { category_code: 'EXP-PACK', kind: 'expense', total_minor: 4500 },
  ],
  disclaimer_key: 'books.disclaimer',
};

const SALE = entry({
  id: '018f1a00-0000-7000-8000-000000000082',
  kind: 'income',
  amount_minor: 7680,
  category_code: 'INC-PROD',
  title: 'Huile 5 L',
  evidence_grade: 3,
  source: 'order',
  read_only: true,
});

function api(overrides: Record<string, () => Response> = {}) {
  return fakeApi({
    'GET /v1/books/summary': () => json(SUMMARY),
    'GET /v1/books/entries': () => json({ items: [entry(), SALE], next_cursor: null }),
    ...overrides,
  });
}

function show(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  const onOpenEntry = vi.fn();
  const onVoice = vi.fn();
  const queue = createEntryQueue();
  mount(
    fetchMock,
    <BooksScreen onOpenEntry={onOpenEntry} onVoice={onVoice} now={NOW} queue={queue} />,
    lang,
  );
  return { onOpenEntry, onVoice, queue };
}

describe('BooksScreen (SC-28)', () => {
  it('shows income, expenses, net, the evidence split, categories and recent entries', async () => {
    const fetchMock = api();
    show(fetchMock);

    await waitFor(() => expect(screen.getByTestId('books-summary')).toBeTruthy());
    expect(screen.getByTestId('sum-income').textContent).toBe('€76.80');
    expect(screen.getByTestId('sum-expense').textContent).toBe('€45.00');
    expect(screen.getByTestId('sum-net').textContent).toBe('€31.80');
    expect(screen.getByTestId('grade-count-1').textContent).toBe('1');
    expect(screen.getByTestId('grade-count-3').textContent).toBe('1');
    expect(screen.getByTestId('books-grades').textContent).toContain(
      'Grade 3: Third-party verified',
    );
    expect(screen.getByTestId('books-categories').textContent).toContain('Packaging');
    expect(screen.getByTestId('books-disclaimer').textContent).toContain('Estimated, not official');

    await waitFor(() => expect(screen.getByTestId(`entry-${entry().id}`)).toBeTruthy());
    expect(screen.getByTestId(`entry-${entry().id}`).textContent).toContain('-€45.00');
    expect(screen.getByTestId(`entry-${SALE.id}`).textContent).toContain('+€76.80');
    // Grade is a chip with words, not only a colour.
    expect(screen.getByTestId(`grade-${entry().id}`).textContent).toContain('Declared');
  });

  it('asks for the period and currency chosen, in the Tunis calendar', async () => {
    const fetchMock = api();
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('books-summary')).toBeTruthy());

    const first = new URL(callsTo(fetchMock, 'GET', '/v1/books/summary')[0]!.url).searchParams;
    expect(first.get('currency')).toBe('EUR');
    expect(first.get('from')).toBe('2026-11-29');
    expect(first.get('to')).toBe('2026-12-05');

    fireEvent.click(screen.getByTestId('books-period-month'));
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/v1/books/summary')).toHaveLength(2));
    const second = new URL(callsTo(fetchMock, 'GET', '/v1/books/summary')[1]!.url).searchParams;
    expect(second.get('from')).toBe('2026-12-01');

    fireEvent.click(screen.getByTestId('books-currency-TND'));
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/v1/books/summary')).toHaveLength(3));
    expect(
      new URL(callsTo(fetchMock, 'GET', '/v1/books/summary')[2]!.url).searchParams.get('currency'),
    ).toBe('TND');
  });

  it('opens an entry, the blank form and voice capture', async () => {
    const { onOpenEntry, onVoice } = show(api());
    await waitFor(() => expect(screen.getByTestId(`entry-${entry().id}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`entry-${entry().id}`));
    expect(onOpenEntry).toHaveBeenCalledWith(entry().id);
    fireEvent.click(screen.getByTestId('books-add'));
    expect(onOpenEntry).toHaveBeenCalledWith('new');
    fireEvent.click(screen.getByTestId('books-voice'));
    expect(onVoice).toHaveBeenCalled();
  });

  it('shows the empty state with a way to add the first sale', async () => {
    const { onOpenEntry } = show(
      api({
        'GET /v1/books/summary': () =>
          json({
            ...SUMMARY,
            income_minor: 0,
            expense_minor: 0,
            net_minor: 0,
            entry_count: 0,
            by_grade: { grade_1: 0, grade_2: 0, grade_3: 0 },
            by_category: [],
          }),
        'GET /v1/books/entries': () => json({ items: [], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('books-empty')).toBeTruthy());
    expect(screen.getByTestId('books-empty').textContent).toContain(
      'No entries yet. Record your first sale.',
    );
    fireEvent.click(screen.getByTestId('books-empty-add'));
    expect(onOpenEntry).toHaveBeenCalledWith('new');
  });

  it('shows a failed block with its own retry while the other block stays usable', async () => {
    let fail = true;
    const fetchMock = api({
      'GET /v1/books/summary': () => (fail ? problem(500, 'internal') : json(SUMMARY)),
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('books-summary-error')).toBeTruthy());
    expect(screen.getByTestId('books-summary-error').textContent).toContain('Nothing changed');
    // The entries block loaded on its own.
    await waitFor(() => expect(screen.getByTestId(`entry-${entry().id}`)).toBeTruthy());

    fail = false;
    fireEvent.click(screen.getByTestId('retry-summary'));
    await waitFor(() => expect(screen.getByTestId('books-summary')).toBeTruthy());
  });

  it('says there is no internet instead of spinning forever', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('books-summary-error')).toBeTruthy());
    expect(screen.getByTestId('books-summary-error').textContent).toContain('No internet');
    await waitFor(() => expect(screen.getByTestId('books-entries-error')).toBeTruthy());
    expect(screen.queryByTestId('books-summary-loading')).toBeNull();
  });

  it('sends entries written offline in one batch and drops them from the waiting list', async () => {
    const queued = {
      clientEntryId: '018f1a00-0000-7000-8000-0000000000aa',
      body: {
        client_entry_id: '018f1a00-0000-7000-8000-0000000000aa',
        kind: 'expense' as const,
        amount_minor: 2500,
        currency: 'EUR' as const,
        category_code: 'EXP-PACK',
        occurred_on: '2026-12-04',
      },
      queuedAt: '2026-12-05T17:00:00Z',
      rejected: false,
    };
    const fetchMock = api({
      'POST /v1/books/sync': () =>
        json({
          items: [
            {
              client_entry_id: queued.clientEntryId,
              status: 'CREATED',
              entry: entry({ id: 'x1' }),
              error: null,
            },
          ],
        }),
    });
    const queue = createEntryQueue();
    queue.add(queued);
    mount(fetchMock, <BooksScreen onOpenEntry={vi.fn()} now={NOW} queue={queue} />);

    await waitFor(() => expect(callsTo(fetchMock, 'POST', '/v1/books/sync')).toHaveLength(1));
    const request = callsTo(fetchMock, 'POST', '/v1/books/sync')[0]!;
    expect(request.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    expect(await bodyOf(request)).toEqual({
      items: [{ ...queued.body, client_entry_id: queued.clientEntryId }],
    });
    await waitFor(() => expect(queue.list()).toHaveLength(0));
    expect(screen.queryByTestId('books-waiting')).toBeNull();
  });

  it('lists waiting entries while offline and keeps a refused one until it is removed', async () => {
    const id = '018f1a00-0000-7000-8000-0000000000bb';
    const queue = createEntryQueue();
    queue.add({
      clientEntryId: id,
      body: {
        kind: 'expense',
        amount_minor: 900,
        currency: 'EUR',
        category_code: 'EXP-OTHER',
        occurred_on: '2026-12-04',
      },
      queuedAt: 'x',
      rejected: false,
    });
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    mount(fetchMock, <BooksScreen onOpenEntry={vi.fn()} now={NOW} queue={queue} />);
    await waitFor(() => expect(screen.getByTestId('books-waiting')).toBeTruthy());
    expect(screen.getByTestId('books-waiting').textContent).toContain('Waiting to send');
    expect(screen.getByTestId('books-waiting').textContent).toContain('€9.00');
    // Offline: the entry stays queued.
    expect(queue.list()).toHaveLength(1);

    queue.markRejected(id);
    await waitFor(() => expect(screen.getByTestId(`remove-waiting-${id}`)).toBeTruthy());
    expect(screen.getByTestId('books-waiting').textContent).toContain('Not accepted');
    fireEvent.click(screen.getByTestId(`remove-waiting-${id}`));
    await waitFor(() => expect(screen.queryByTestId('books-waiting')).toBeNull());
  });

  it('renders in French and in darija with the right direction', async () => {
    show(api(), 'fr');
    await waitFor(() => expect(screen.getByTestId('books-summary')).toBeTruthy());
    expect(screen.getByText('Carnet de ventes et dépenses')).toBeTruthy();
    expect(screen.getByTestId('books-grades').textContent).toContain('Déclaré');
    cleanup();

    show(api(), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('books-summary')).toBeTruthy());
    expect(screen.getByText('دفتر البيع و المصروف')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    // Digits stay Western.
    expect(screen.getByTestId('sum-income').textContent).toMatch(/76[.,]80/);
    // Period chips are tabs with a selected state.
    expect(screen.getByTestId('books-period').getAttribute('role')).toBe('tablist');
    expect(screen.getByTestId('books-period-week').getAttribute('aria-selected')).toBe('true');
  });
});
