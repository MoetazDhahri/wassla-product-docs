import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TransactionsScreen } from '../src/features/transactions/TransactionsScreen';
import { clearReceiptCache, recallEntry } from '../src/features/wallet/receipt-cache';
import { api, calls, entry, json, mount, on, problem } from './wallet-helpers';

afterEach(() => {
  cleanup();
  clearReceiptCache();
});

function handlers(
  answer: (url: URL) => Response = () =>
    json({
      items: [
        entry(1),
        entry(2, { kind: 'payout', direction: 'debit', currency: 'TND', amount_minor: 20000 }),
      ],
      next_cursor: null,
    }),
) {
  return api(on('GET', '/v1/wallet/transactions', (_request, url) => answer(url)));
}

const lastQuery = (fetchMock: ReturnType<typeof vi.fn>) =>
  new URL(calls(fetchMock, 'GET', '/v1/wallet/transactions').at(-1)?.url ?? 'http://x')
    .searchParams;

describe('TransactionsScreen wallet history', () => {
  it('lists every movement newest first with signed, per-currency amounts', async () => {
    const fetchMock = handlers();
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());
    expect(lastQuery(fetchMock).get('limit')).toBe('25');
    expect(screen.getByTestId(`wallet-entry-amount-${entry(1).id}`).textContent).toContain(
      '+ €76.80',
    );
    expect(screen.getByTestId(`wallet-entry-amount-${entry(2).id}`).textContent).toContain(
      '20.000',
    );
    expect(recallEntry(entry(1).id)).toBeTruthy();
  });

  it('opens the receipt when a row is pressed', async () => {
    const onOpenReceipt = vi.fn();
    mount(handlers(), <TransactionsScreen onOpenReceipt={onOpenReceipt} />);
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(2).id}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`wallet-entry-${entry(2).id}`));
    expect(onOpenReceipt).toHaveBeenCalledWith(entry(2).id);
  });

  it('filters by type and by currency through the contract query', async () => {
    const fetchMock = handlers();
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());

    fireEvent.click(screen.getByTestId('wallet-type-filter-payout'));
    await waitFor(() => expect(lastQuery(fetchMock).get('kind')).toBe('payout'));
    fireEvent.click(screen.getByTestId('wallet-currency-filter-TND'));
    await waitFor(() => expect(lastQuery(fetchMock).get('currency')).toBe('TND'));
    expect(lastQuery(fetchMock).get('kind')).toBe('payout');
    fireEvent.click(screen.getByTestId('wallet-type-filter-ALL'));
    await waitFor(() => expect(lastQuery(fetchMock).has('kind')).toBe(false));
  });

  it('applies a date range only when asked and validates the format first', async () => {
    const fetchMock = handlers();
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());
    const before = calls(fetchMock, 'GET', '/v1/wallet/transactions').length;

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '01/12/2026' } });
    fireEvent.click(screen.getByTestId('apply-dates'));
    expect(screen.getByText('Use the format YYYY-MM-DD, for example 2026-12-31.')).toBeTruthy();
    expect(calls(fetchMock, 'GET', '/v1/wallet/transactions')).toHaveLength(before);

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByTestId('apply-dates'));
    await waitFor(() => expect(lastQuery(fetchMock).get('from')).toBe('2026-12-01'));
  });

  it('explains an empty result differently when filters are on', async () => {
    mount(
      handlers(() => json({ items: [], next_cursor: null })),
      <TransactionsScreen />,
    );
    await waitFor(() => expect(screen.getByTestId('wallet-history-empty')).toBeTruthy());
    expect(
      screen.getByText('No transactions yet. When someone pays you, it appears here.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByTestId('wallet-type-filter-topup'));
    await waitFor(() => expect(screen.getByText('No transactions here')).toBeTruthy());
    expect(screen.getByText(/Nothing matches these filters/)).toBeTruthy();
  });

  it('loads the next page with the cursor and the same filters', async () => {
    let page = 0;
    const fetchMock = handlers(() =>
      ++page === 1
        ? json({ items: [entry(1)], next_cursor: 'c2' })
        : json({ items: [entry(2)], next_cursor: null }),
    );
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId('more-wallet-history')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-wallet-history'));
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(2).id}`)).toBeTruthy());
    expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy();
    expect(
      new URL(
        calls(fetchMock, 'GET', '/v1/wallet/transactions')[1]?.url ?? 'http://x',
      ).searchParams.get('cursor'),
    ).toBe('c2');
  });

  it('says the transactions are safe offline, then retries', async () => {
    let n = 0;
    const ok = handlers();
    const fetchMock = vi.fn(async (input: Request) => {
      if (++n === 1) throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId('wallet-history-error')).toBeTruthy());
    expect(screen.getByTestId('wallet-history-error').textContent).toContain(
      'Your transactions are safe',
    );
    fireEvent.click(screen.getByTestId('retry-wallet-history'));
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(
      handlers(() => problem(401, 'unauthenticated')),
      <TransactionsScreen />,
    );
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('switches to the per-order view', async () => {
    const fetchMock = api(
      on('GET', '/v1/wallet/transactions', () => json({ items: [], next_cursor: null })),
      on('GET', '/v1/transactions', () => json({ items: [], next_cursor: null })),
    );
    mount(fetchMock, <TransactionsScreen />);
    await waitFor(() => expect(screen.getByTestId('wallet-history-empty')).toBeTruthy());
    fireEvent.click(screen.getByTestId('transactions-view-orders'));
    await waitFor(() => expect(calls(fetchMock, 'GET', '/v1/transactions')).toHaveLength(1));
    expect(screen.getByTestId('transaction-filter')).toBeTruthy();
  });

  it('renders in French and in darija', async () => {
    const fr = mount(handlers(), <TransactionsScreen />, { lang: 'fr' });
    await waitFor(() => expect(screen.getByText('Tout l’argent')).toBeTruthy());
    expect(screen.getByTestId(`wallet-entry-${entry(1).id}`).getAttribute('aria-label')).toContain(
      'Ouvrir le reçu',
    );
    fr.unmount();
    mount(handlers(), <TransactionsScreen />, { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByText('كل الفلوس')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
