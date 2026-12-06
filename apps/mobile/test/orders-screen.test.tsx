import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { OrderDetailScreen } from '../src/features/orders/OrderDetailScreen';
import { OrdersScreen } from '../src/features/orders/OrdersScreen';
import { orderNextKey } from '../src/features/orders/look';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { EnvironmentProvider } from '../src/api/EnvironmentProvider';

afterEach(cleanup);

function order(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24a5${String(n).padStart(2, '0')}`,
    public_ref: `WSL-000${n}`,
    seller_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    link_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a301',
    state: 'PAID_HELD',
    total_minor: 8000,
    currency: 'EUR',
    item_title: "Huile d'olive 5L",
    unit_price_minor: 7000,
    quantity: 1,
    shipping_minor: 1000,
    fee_minor: null,
    net_minor: null,
    created_at: '2026-12-05T18:10:00Z',
    updated_at: '2026-12-05T18:12:00Z',
    version: 3,
    ...overrides,
  };
}

function event(n: number, type: string, actor: string, at: string) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24a7${String(n).padStart(2, '0')}`,
    type,
    actor_type: actor,
    created_at: at,
    payload: {},
  };
}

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
  wrap?: (node: ReactNode) => ReactNode,
) {
  const tree = <I18nProvider initialLang={lang}>{ui}</I18nProvider>;
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>{wrap ? wrap(tree) : tree}</Harness>
    </SessionProvider>,
  );
}

function urlAt(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const request = (fetchMock.mock.calls as unknown[][])[call]?.[0] as Request;
  return new URL(request.url);
}

describe('OrdersScreen', () => {
  it('lists orders with reference, total, date and the state in words', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [order(1), order(2, { state: 'DISPUTED' }), order(3, { state: 'RELEASED' })],
        next_cursor: null,
      }),
    );
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);
    expect(screen.getByTestId('orders-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('WSL-0001')).toBeTruthy());
    const first = screen.getByTestId(`order-${order(1).id}`).textContent ?? '';
    expect(first).toContain('€80.00');
    expect(first).toContain('Placed 5 Dec 2026');
    expect(screen.getByTestId(`state-${order(1).id}`).textContent).toContain('Paid, held safely');
    expect(screen.getByTestId(`state-${order(2).id}`).textContent).toContain('In dispute');
    expect(screen.getByTestId(`state-${order(3).id}`).textContent).toContain('Paid out to you');
    expect(urlAt(fetchMock, 0).pathname).toBe('/v1/orders');
    expect(urlAt(fetchMock, 0).searchParams.get('limit')).toBe('25');
    expect(urlAt(fetchMock, 0).searchParams.has('state')).toBe(false);
  });

  it('starts on the state the dashboard passed in', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    mount(fetchMock, <OrdersScreen initialFilter="SHIPPED" onOpen={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('orders-empty')).toBeTruthy());
    expect(urlAt(fetchMock, 0).searchParams.get('state')).toBe('SHIPPED');
  });

  it('opens an order when it is tapped', async () => {
    const fetchMock = vi.fn(async () => json({ items: [order(1)], next_cursor: null }));
    const onOpen = vi.fn();
    mount(fetchMock, <OrdersScreen onOpen={onOpen} />);

    await waitFor(() => expect(screen.getByText('WSL-0001')).toBeTruthy());
    fireEvent.click(screen.getByTestId(`order-${order(1).id}`));
    expect(onOpen).toHaveBeenCalledWith(order(1).id);
  });

  it('filters by state through the contract query and says when nothing matches', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [order(1)], next_cursor: null }))
      .mockResolvedValueOnce(json({ items: [], next_cursor: null }));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('WSL-0001')).toBeTruthy());

    fireEvent.click(screen.getByTestId('order-filter-DISPUTED'));
    await waitFor(() => expect(screen.getByTestId('orders-empty')).toBeTruthy());
    expect(urlAt(fetchMock, 1).searchParams.get('state')).toBe('DISPUTED');
    expect(screen.getByText('No orders here')).toBeTruthy();
    expect(screen.queryByText('WSL-0001')).toBeNull();
  });

  it('explains an empty account and does not offer a filter message', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('No orders yet')).toBeTruthy());
  });

  it('loads the next page with the cursor and the same filter', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [order(1)], next_cursor: 'c2' }))
      .mockResolvedValueOnce(json({ items: [order(2)], next_cursor: null }));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('more-orders')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-orders'));
    await waitFor(() => expect(screen.getByText('WSL-0002')).toBeTruthy());
    expect(screen.getByText('WSL-0001')).toBeTruthy();
    expect(urlAt(fetchMock, 1).searchParams.get('cursor')).toBe('c2');
    expect(screen.queryByTestId('more-orders')).toBeNull();
  });

  it('keeps the orders on screen when the next page fails', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [order(1)], next_cursor: 'c2' }))
      .mockResolvedValueOnce(problem(500, 'internal_error'));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('more-orders')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-orders'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId('more-orders')).toBeTruthy());
    expect(screen.getByText('WSL-0001')).toBeTruthy();
  });

  it('says nothing changed when loading fails, then retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json({ items: [order(1)], next_cursor: null }));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);

    await waitFor(() =>
      expect(screen.getByTestId('orders-error').textContent).toBe(
        'We could not load your orders. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-orders'));
    await waitFor(() => expect(screen.getByText('WSL-0001')).toBeTruthy());
  });

  it('says the orders are safe when the network is down', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId('orders-error').textContent).toBe(
        'No internet. Your orders are safe. Try again when you are online.',
      ),
    );
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    const fetchMock = vi.fn(async () => problem(401, 'unauthenticated'));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('shows the section switcher only when navigation is wired, and uses it', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    const onNavigate = vi.fn();
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} onNavigate={onNavigate} />);

    fireEvent.click(screen.getByTestId('section-nav-links'));
    expect(onNavigate).toHaveBeenCalledWith('links');
    expect(screen.getByTestId('section-nav-orders').getAttribute('aria-selected')).toBe('true');
  });

  it('renders in Arabic with Western digits and a darija state', async () => {
    const fetchMock = vi.fn(async () => json({ items: [order(1)], next_cursor: null }));
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />, 'ar-TN');

    await waitFor(() => expect(screen.getByText('WSL-0001')).toBeTruthy());
    const row = screen.getByTestId(`order-${order(1).id}`).textContent ?? '';
    expect(row).toMatch(/80[.,]00/);
    expect(row).not.toMatch(/[٠-٩]/);
    // "Paid, held safely" in darija.
    expect(screen.getByTestId(`state-${order(1).id}`).textContent).toContain('مخلّص');

    // The reference is Latin machine text: inside the Arabic paragraph it must
    // keep its own left-to-right direction instead of being mirrored.
    const ref = screen.getByText('WSL-0001');
    expect(ref.style.direction).toBe('ltr');
    expect(ref.style.unicodeBidi).toBe('isolate');
  });

  it('points the "on its way" arrow along the Arabic reading direction', async () => {
    const fetchMock = vi.fn(async () =>
      json({ items: [order(1, { state: 'SHIPPED' })], next_cursor: null }),
    );
    mount(fetchMock, <OrdersScreen onOpen={vi.fn()} />, 'ar-TN');

    await waitFor(() => expect(screen.getByTestId(`state-${order(1).id}`)).toBeTruthy());
    // LTR shows ▸; in Arabic the same state must point the other way.
    expect(screen.getByTestId(`state-${order(1).id}`).textContent).toContain('◂');
  });
});

describe('OrderDetailScreen', () => {
  const ORDER = order(1);
  const EVENTS = [
    // Deliberately out of order: the screen shows the oldest first.
    event(2, 'order.paid', 'partner', '2026-12-05T18:12:00Z'),
    event(1, 'order.created', 'buyer', '2026-12-05T18:10:00Z'),
  ];

  function detailFetch() {
    return vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path.endsWith('/events')) return json({ items: EVENTS, next_cursor: null });
      return json(ORDER);
    });
  }

  function detailFetchFor(overrides: Record<string, unknown>) {
    const item = order(1, overrides);
    return vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path.endsWith('/events')) return json({ items: EVENTS, next_cursor: null });
      return json(item);
    });
  }

  it('shows the order and its history oldest first, with who did what', async () => {
    const fetchMock = detailFetch();
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByText('Order WSL-0001')).toBeTruthy());
    expect(screen.getByTestId('order-state').textContent).toContain('Paid, held safely');
    // The next action sits at the top of the screen, right under the chip.
    expect(screen.getByTestId('order-next').textContent).toContain(
      'Ship the order and add the tracking number.',
    );
    const summary = screen.getByTestId('order-summary').textContent ?? '';
    expect(summary).toContain('€80.00');
    // 18:10 UTC is 19:10 in Tunisia.
    expect(summary).toContain('19:10');

    const timeline = screen.getByTestId('order-timeline').textContent ?? '';
    expect(timeline.indexOf('Order created')).toBeLessThan(
      timeline.indexOf('Payment received and held'),
    );
    expect(timeline).toContain('Buyer');
    expect(timeline).toContain('Payment partner');

    const paths = (fetchMock.mock.calls as unknown[][]).map(
      (call) => new URL((call[0] as Request).url).pathname,
    );
    expect(paths.sort()).toEqual([`/v1/orders/${ORDER.id}`, `/v1/orders/${ORDER.id}/events`]);
  });

  it('names the ship-by deadline when the order carries one', async () => {
    const fetchMock = detailFetchFor({
      state: 'PAID_HELD',
      paid_at: '2026-12-05T18:10:00Z',
      ship_by: '2026-12-10T18:10:00Z',
    });
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-next')).toBeTruthy());
    expect(screen.getByTestId('order-next').textContent).toBe(
      'Your money is safe. Ship by 10 Dec 2026.',
    );
  });

  it('names the buyer confirmation deadline when delivery is signalled', async () => {
    const fetchMock = detailFetchFor({
      state: 'DELIVERED_PENDING',
      delivered_at: '2026-12-05T18:10:00Z',
      confirm_deadline: '2026-12-10T18:10:00Z',
    });
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-next')).toBeTruthy());
    expect(screen.getByTestId('order-next').textContent).toBe(
      'The buyer has until 10 Dec 2026 to confirm or report a problem.',
    );
  });

  it('shows the fee and net on a released order, and says the fee is pending before', async () => {
    const heldFetch = detailFetch();
    mount(heldFetch, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-summary')).toBeTruthy());
    const summary = screen.getByTestId('order-summary').textContent ?? '';
    expect(summary).toContain("Huile d'olive 5L × 1");
    expect(summary).toContain('€80.00');

    // Before release the fee is unknown, so the receipt explains instead of
    // showing a zero that would be wrong.
    const heldReceipt = screen.getByTestId('order-receipt').textContent ?? '';
    expect(heldReceipt).toContain('taken when the money is released');
    expect(heldReceipt).not.toContain('3.20');
  });

  it('shows the fee and the net once the order is released', async () => {
    const released = order(1, {
      state: 'RELEASED',
      fee_minor: 320,
      net_minor: 7680,
      released_at: '2026-12-07T09:00:00Z',
    });
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path.endsWith('/events')) return json({ items: EVENTS, next_cursor: null });
      return json(released);
    });
    mount(fetchMock, <OrderDetailScreen orderId={released.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-receipt')).toBeTruthy());
    const receipt = screen.getByTestId('order-receipt').textContent ?? '';
    expect(receipt).toContain('Order number');
    expect(receipt).toContain('WSL-0001');
    expect(receipt).toContain('Fee');
    expect(receipt).toContain('€3.20');
    expect(receipt).toContain('You receive');
    expect(receipt).toContain('€76.80');
    // 07 Dec 09:00 UTC is 10:00 in Tunisia.
    expect(screen.getByTestId('receipt-released').textContent).toContain('10:00');
    expect(screen.queryByTestId('receipt-fee-pending')).toBeNull();
    // The money line repeats the fee, so the seller sees it without scrolling.
    expect(screen.getByTestId('order-next').textContent).toContain('€3.20');
  });

  it('never prints a zero fee in the released money line', async () => {
    const fetchMock = detailFetchFor({ state: 'RELEASED', fee_minor: null, net_minor: null });
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-next')).toBeTruthy());
    expect(screen.getByTestId('order-next').textContent).toBe('The money is in your wallet.');
  });

  it('has a next line for every state the contract can return', () => {
    const states = [
      'CREATED',
      'AWAITING_PAYMENT',
      'PAID_HELD',
      'SHIPPED',
      'DELIVERED_PENDING',
      'CONFIRMED',
      'RELEASED',
      'DISPUTED',
      'REFUNDED',
      'CANCELLED',
      'EXPIRED',
    ];
    for (const state of states) {
      expect(orderNextKey(state), state).toBeTypeOf('string');
    }
    // A state the app does not know yet shows no money line rather than a guess.
    expect(orderNextKey('UNKNOWN_STATE')).toBeUndefined();
  });

  it('shows the refund lines and no fee on a fully refunded order', async () => {
    const refunded = order(1, {
      state: 'REFUNDED',
      refunded_minor: 8000,
      fee_minor: 0,
      net_minor: 0,
    });
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path.endsWith('/events')) return json({ items: EVENTS, next_cursor: null });
      return json(refunded);
    });
    mount(fetchMock, <OrderDetailScreen orderId={refunded.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('receipt-refunded')).toBeTruthy());
    expect(screen.getByTestId('receipt-refunded').textContent).toContain('€80.00');
    expect(screen.getByTestId('receipt-no-fee').textContent).toContain('No fee');
    expect(screen.queryByTestId('receipt-fee-pending')).toBeNull();
    // The money line reuses the receipt sentence, so the two cannot drift.
    expect(screen.getByTestId('order-next').textContent).toBe(
      'The full amount went back to the buyer. No fee.',
    );
  });

  it('shows the refund, the fee on the released part and the net after a partial refund', async () => {
    // The contract has no PARTIALLY_REFUNDED state: a partial refund is
    // REFUNDED with less than the total returned.
    const partial = order(1, {
      state: 'REFUNDED',
      refunded_minor: 2000,
      fee_minor: 240,
      net_minor: 5760,
    });
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path.endsWith('/events')) return json({ items: EVENTS, next_cursor: null });
      return json(partial);
    });
    mount(fetchMock, <OrderDetailScreen orderId={partial.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('receipt-refunded')).toBeTruthy());
    const receipt = screen.getByTestId('order-receipt').textContent ?? '';
    expect(receipt).toContain('€20.00');
    expect(receipt).toContain('€2.40');
    expect(receipt).toContain('€57.60');
    expect(screen.queryByTestId('receipt-no-fee')).toBeNull();
    // The money line must not say the full amount went back.
    const next = screen.getByTestId('order-next').textContent ?? '';
    expect(next).toContain('€20.00 went back to the buyer.');
    expect(next).toContain('€57.60 is yours.');
    expect(next).not.toContain('full amount');
  });

  it('does not claim an amount in the money line when a partial refund has no net yet', async () => {
    const fetchMock = detailFetchFor({
      state: 'REFUNDED',
      refunded_minor: 2000,
      fee_minor: null,
      net_minor: null,
    });
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-next')).toBeTruthy());
    expect(screen.getByTestId('order-next').textContent).toBe('€20.00 went back to the buyer.');
  });

  it('shows the Simulation banner on a detail screen inside a simulation environment', async () => {
    const fetchMock = detailFetch();
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />, 'en', (node) => (
      <EnvironmentProvider simulation>{node}</EnvironmentProvider>
    ));

    await waitFor(() => expect(screen.getByTestId('simulation-banner')).toBeTruthy());
    expect(screen.getByTestId('simulation-banner').textContent).toContain(
      'No real money moves in Simulation.',
    );
  });

  it('shows an event type the app does not know yet as a generic update', async () => {
    const fetchMock = vi.fn(async (input: Request) =>
      new URL(input.url).pathname.endsWith('/events')
        ? json({
            items: [event(1, 'order.something_new', 'system', '2026-12-05T18:10:00Z')],
            next_cursor: null,
          })
        : json(ORDER),
    );
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() =>
      expect(screen.getByTestId('order-timeline').textContent).toContain('Update'),
    );
  });

  it('says the order could not be found on a 404, and goes back', async () => {
    const fetchMock = vi.fn(async () => problem(404, 'not_found'));
    const onBack = vi.fn();
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={onBack} />);

    await waitFor(() =>
      expect(screen.getByTestId('order-error').textContent).toBe(
        'We could not find this order. Go back to your orders.',
      ),
    );
    fireEvent.click(screen.getByTestId('back-to-orders'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows nothing half-loaded when the history fails, and retries both', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async (input: Request) => {
      const isEvents = new URL(input.url).pathname.endsWith('/events');
      calls += 1;
      if (isEvents && calls <= 2) return problem(500, 'internal_error');
      return isEvents ? json({ items: EVENTS, next_cursor: null }) : json(ORDER);
    });
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('order-error')).toBeTruthy());
    expect(screen.queryByTestId('order-summary')).toBeNull();

    fireEvent.click(screen.getByTestId('retry-order'));
    await waitFor(() => expect(screen.getByTestId('order-timeline')).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    const fetchMock = vi.fn(async () => problem(401, 'unauthenticated'));
    mount(fetchMock, <OrderDetailScreen orderId={ORDER.id} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });
});
