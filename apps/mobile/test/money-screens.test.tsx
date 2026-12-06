import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { HomeScreen } from '../src/features/home/HomeScreen';
import { TransactionsScreen } from '../src/features/transactions/TransactionsScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const DASHBOARD = {
  currency: 'EUR',
  held_minor: 15200,
  released_minor: 7680,
  in_transit_minor: 5600,
  counts_by_state: { PAID_HELD: 1, SHIPPED: 1, RELEASED: 1, DISPUTED: 0 },
  updated_at: '2026-12-05T18:00:05Z',
};

function tx(n: number, overrides: Record<string, unknown> = {}) {
  return {
    order_id: `018f0f47-6a1e-7c55-9f31-3f0a4f24a5${String(n).padStart(2, '0')}`,
    public_ref: `WS-000${n}`,
    state: 'PAID_HELD',
    total_minor: 15200,
    fee_minor: null,
    net_minor: null,
    currency: 'EUR',
    counterparty_first_name: 'Sami',
    created_at: '2026-12-04T09:00:00Z',
    updated_at: '2026-12-04T09:00:00Z',
    ...overrides,
  };
}

const RELEASED_TX = (n: number) =>
  tx(n, {
    state: 'RELEASED',
    total_minor: 8000,
    fee_minor: 320,
    net_minor: 7680,
    counterparty_first_name: 'Claire',
    released_at: '2026-12-05T18:00:00Z',
    receipt_url: 'https://wassla.example/r/WS-8F2K1Q',
  });

const TOKENS = {
  access_token: 'a',
  refresh_token: 'r'.repeat(20),
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L1' as const,
    language: 'en' as const,
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function problem(status: number, code: string) {
  return json({ type: 'x', code, status, message_key: `error.${code}`, trace_id: 't-1' }, status);
}

function Harness({ fetchMock, children }: { fetchMock: unknown; children: ReactNode }) {
  const { getAccessToken, session } = useSession();
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: getAccessToken,
    fetch: fetchMock as typeof fetch,
  });
  return (
    <ApiProvider client={client}>
      <span data-testid="signed-in">{session ? 'yes' : 'no'}</span>
      {children}
    </ApiProvider>
  );
}

function mount(
  fetchMock: ReturnType<typeof vi.fn>,
  ui: ReactNode,
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

/** Answers the dashboard and the transactions list separately. */
function api(options: { dashboard?: () => Response; transactions?: (url: URL) => Response }) {
  return vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    if (url.pathname === '/v1/dashboard') return (options.dashboard ?? (() => json(DASHBOARD)))();
    return (
      options.transactions ?? (() => json({ items: [tx(1), RELEASED_TX(2)], next_cursor: null }))
    )(url);
  });
}

function urls(fetchMock: ReturnType<typeof vi.fn>, path: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => new URL((call[0] as Request).url))
    .filter((url) => url.pathname === path);
}

describe('HomeScreen', () => {
  const home = (
    extra: Partial<{
      onCreate: () => void;
      onSeeAll: () => void;
      onOpenOrders: (filter: string) => void;
    }> = {},
  ) => (
    <HomeScreen
      onCreate={extra.onCreate ?? vi.fn()}
      onSeeAll={extra.onSeeAll ?? vi.fn()}
      {...(extra.onOpenOrders === undefined ? {} : { onOpenOrders: extra.onOpenOrders })}
    />
  );

  it('shows held, on its way and paid out, in the seller currency', async () => {
    const fetchMock = api({});
    mount(fetchMock, home());

    await waitFor(() => expect(screen.getByTestId('money-held')).toBeTruthy());
    expect(screen.getByTestId('money-held').textContent).toContain('€152.00');
    expect(screen.getByTestId('money-held').textContent).toContain('Held safely');
    expect(screen.getByTestId('money-in-transit').textContent).toContain('€56.00');
    expect(screen.getByTestId('money-released').textContent).toContain('€76.80');
    // 18:00:05 UTC is 19:00 in Tunisia.
    expect(screen.getByTestId('dashboard-updated').textContent).toContain('19:00');
    expect(urls(fetchMock, '/v1/dashboard')).toHaveLength(1);
  });

  it('shows how many orders are in each state, leaving out states with none', async () => {
    mount(api({}), home());
    await waitFor(() => expect(screen.getByTestId('order-counts')).toBeTruthy());

    expect(screen.getByTestId('count-PAID_HELD').textContent).toContain('Paid, held safely');
    expect(screen.getByTestId('count-SHIPPED').textContent).toContain('1');
    expect(screen.queryByTestId('count-DISPUTED')).toBeNull();
  });

  it('opens the filtered order list from a count when the shell provides a handler', async () => {
    const onOpenOrders = vi.fn();
    mount(api({}), home({ onOpenOrders }));
    await waitFor(() => expect(screen.getByTestId('order-counts')).toBeTruthy());

    fireEvent.click(screen.getByTestId('count-PAID_HELD'));
    expect(onOpenOrders).toHaveBeenCalledWith('PAID_HELD');
  });

  it('shows the five most recent transactions, with fee and net once paid out', async () => {
    const fetchMock = api({});
    mount(fetchMock, home());

    await waitFor(() => expect(screen.getByText('WS-0002')).toBeTruthy());
    expect(urls(fetchMock, '/v1/transactions')[0]?.searchParams.get('limit')).toBe('5');
    const released =
      screen.getByTestId(`transaction-net-${RELEASED_TX(2).order_id}`).textContent ?? '';
    expect(released).toContain('Fee €3.20');
    expect(released).toContain('You received €76.80');
    expect(screen.getByTestId(`transaction-pending-${tx(1).order_id}`).textContent).toContain(
      'once the order is paid out',
    );
    expect(screen.getByText('From Claire · 4 Dec 2026')).toBeTruthy();
  });

  it('suggests sharing a link when there are no transactions and no orders', async () => {
    mount(
      api({
        dashboard: () => json({ ...DASHBOARD, counts_by_state: {}, held_minor: 0 }),
        transactions: () => json({ items: [], next_cursor: null }),
      }),
      home(),
    );
    await waitFor(() => expect(screen.getByTestId('recent-empty')).toBeTruthy());
    expect(screen.getByTestId('counts-empty')).toBeTruthy();
  });

  it('shows the dashboard even when recent transactions fail, and retries only those', async () => {
    let calls = 0;
    const fetchMock = api({
      transactions: () =>
        ++calls === 1
          ? problem(500, 'internal_error')
          : json({ items: [tx(1)], next_cursor: null }),
    });
    mount(fetchMock, home());

    await waitFor(() => expect(screen.getByTestId('recent-error')).toBeTruthy());
    expect(screen.getByTestId('money-held')).toBeTruthy();
    fireEvent.click(screen.getByTestId('retry-recent'));
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());
    expect(urls(fetchMock, '/v1/dashboard')).toHaveLength(1);
  });

  it('says nothing changed when the dashboard fails, then retries', async () => {
    let calls = 0;
    mount(
      api({ dashboard: () => (++calls === 1 ? problem(500, 'internal_error') : json(DASHBOARD)) }),
      home(),
    );

    await waitFor(() =>
      expect(screen.getByTestId('dashboard-error').textContent).toBe(
        'We could not load your money. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-dashboard'));
    await waitFor(() => expect(screen.getByTestId('money-held')).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(api({ dashboard: () => problem(401, 'unauthenticated') }), home());
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('offers the next steps', async () => {
    const onCreate = vi.fn();
    const onSeeAll = vi.fn();
    mount(api({}), home({ onCreate, onSeeAll }));
    await waitFor(() => expect(screen.getByTestId('money-held')).toBeTruthy());

    fireEvent.click(screen.getByTestId('home-new-link'));
    fireEvent.click(screen.getByTestId('see-all-transactions'));
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onSeeAll).toHaveBeenCalledTimes(1);
  });

  it('shows a TND balance in millimes, never mixed with euros', async () => {
    mount(
      api({
        dashboard: () => json({ ...DASHBOARD, currency: 'TND', held_minor: 51680 }),
        transactions: () => json({ items: [], next_cursor: null }),
      }),
      home(),
    );
    await waitFor(() => expect(screen.getByTestId('money-held')).toBeTruthy());
    const held = screen.getByTestId('money-held').textContent ?? '';
    expect(held).toContain('51.680');
    expect(held).not.toContain('€');
  });

  it('renders in Arabic with Western digits', async () => {
    mount(api({}), home(), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('money-held')).toBeTruthy());
    const money = screen.getByTestId('money-cards').textContent ?? '';
    expect(money).toMatch(/152[.,]00/);
    expect(money).not.toMatch(/[٠-٩]/);
  });
});

describe('TransactionsScreen', () => {
  const list = () => <TransactionsScreen initialView="orders" />;

  it('lists transactions newest first from the API with a page size', async () => {
    const fetchMock = api({});
    mount(fetchMock, list());

    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());
    const first = urls(fetchMock, '/v1/transactions')[0];
    expect(first?.searchParams.get('limit')).toBe('25');
    expect(first?.searchParams.has('state')).toBe(false);
    expect(first?.searchParams.has('from')).toBe(false);
    expect(
      screen.getByTestId(`transaction-receipt-${RELEASED_TX(2).order_id}`).textContent,
    ).toContain('https://wassla.example/r/WS-8F2K1Q');
  });

  it('filters by state through the contract query', async () => {
    const fetchMock = api({});
    mount(fetchMock, list());
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());

    fireEvent.click(screen.getByTestId('transaction-filter-RELEASED'));
    await waitFor(() =>
      expect(urls(fetchMock, '/v1/transactions').at(-1)?.searchParams.get('state')).toBe(
        'RELEASED',
      ),
    );
  });

  it('applies a date range only when asked, sending from and to', async () => {
    const fetchMock = api({});
    mount(fetchMock, list());
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());
    const before = urls(fetchMock, '/v1/transactions').length;

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByTestId('date-to'), { target: { value: '2026-12-31' } });
    // Typing alone does not reload.
    expect(urls(fetchMock, '/v1/transactions')).toHaveLength(before);

    fireEvent.click(screen.getByTestId('apply-dates'));
    await waitFor(() =>
      expect(urls(fetchMock, '/v1/transactions').at(-1)?.searchParams.get('from')).toBe(
        '2026-12-01',
      ),
    );
    expect(urls(fetchMock, '/v1/transactions').at(-1)?.searchParams.get('to')).toBe('2026-12-31');
  });

  it('does not call the API for a bad date, and says what format to use', async () => {
    const fetchMock = api({});
    mount(fetchMock, list());
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());
    const before = urls(fetchMock, '/v1/transactions').length;

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '01/12/2026' } });
    fireEvent.click(screen.getByTestId('apply-dates'));
    expect(screen.getByText('Use the format YYYY-MM-DD, for example 2026-12-31.')).toBeTruthy();
    expect(urls(fetchMock, '/v1/transactions')).toHaveLength(before);

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '2026-12-31' } });
    fireEvent.change(screen.getByTestId('date-to'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByTestId('apply-dates'));
    expect(screen.getByText('The start date must not be after the end date.')).toBeTruthy();
  });

  it('clears the dates and goes back to everything', async () => {
    const fetchMock = api({});
    mount(fetchMock, list());
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());

    fireEvent.change(screen.getByTestId('date-from'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByTestId('apply-dates'));
    await waitFor(() =>
      expect(urls(fetchMock, '/v1/transactions').at(-1)?.searchParams.has('from')).toBe(true),
    );
    fireEvent.click(screen.getByTestId('clear-dates'));
    await waitFor(() =>
      expect(urls(fetchMock, '/v1/transactions').at(-1)?.searchParams.has('from')).toBe(false),
    );
    expect((screen.getByTestId('date-from') as HTMLInputElement).value).toBe('');
  });

  it('explains an empty result differently when filters are on', async () => {
    mount(api({ transactions: () => json({ items: [], next_cursor: null }) }), list());
    await waitFor(() =>
      expect(
        screen.getByText('No transactions yet. Share a link to get your first order.'),
      ).toBeTruthy(),
    );

    fireEvent.click(screen.getByTestId('transaction-filter-DISPUTED'));
    await waitFor(() => expect(screen.getByText('No transactions here')).toBeTruthy());
    expect(
      screen.getByText('Nothing matches these filters. Try other dates or another state.'),
    ).toBeTruthy();
  });

  it('loads the next page with the cursor and the same filters', async () => {
    let page = 0;
    const fetchMock = api({
      transactions: () =>
        ++page === 1
          ? json({ items: [tx(1)], next_cursor: 'c2' })
          : json({ items: [tx(2)], next_cursor: null }),
    });
    mount(fetchMock, list());

    await waitFor(() => expect(screen.getByTestId('more-transactions')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-transactions'));
    await waitFor(() => expect(screen.getByText('WS-0002')).toBeTruthy());
    expect(screen.getByText('WS-0001')).toBeTruthy();
    expect(urls(fetchMock, '/v1/transactions')[1]?.searchParams.get('cursor')).toBe('c2');
  });

  it('keeps the transactions on screen when the next page fails', async () => {
    let page = 0;
    const fetchMock = api({
      transactions: () =>
        ++page === 1 ? json({ items: [tx(1)], next_cursor: 'c2' }) : problem(500, 'internal_error'),
    });
    mount(fetchMock, list());

    await waitFor(() => expect(screen.getByTestId('more-transactions')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-transactions'));
    await waitFor(() => expect(urls(fetchMock, '/v1/transactions')).toHaveLength(2));
    await waitFor(() => expect(screen.getByTestId('more-transactions')).toBeTruthy());
    expect(screen.getByText('WS-0001')).toBeTruthy();
  });

  it('says the transactions are safe when the network is down, then retries', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (input: Request) => {
      if (++calls === 1) throw new TypeError('fetch failed');
      void input;
      return json({ items: [tx(1)], next_cursor: null });
    });
    mount(fetchMock, list());

    await waitFor(() =>
      expect(screen.getByTestId('transactions-error').textContent).toBe(
        'No internet. Your transactions are safe. Try again when you are online.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-transactions'));
    await waitFor(() => expect(screen.getByText('WS-0001')).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(api({ transactions: () => problem(401, 'unauthenticated') }), list());
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });
});
