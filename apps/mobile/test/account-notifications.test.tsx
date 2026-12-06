import { cleanup, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { EnvironmentProvider } from '../src/api/EnvironmentProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { useUnreadCount } from '../src/features/notifications';
import { notificationPath } from '../src/features/notifications/look';
import { NotificationsScreen } from '../src/features/notifications/NotificationsScreen';
import { ENVIRONMENT, TOKENS, json, mount, problem, requests, type Lang } from './account-harness';

afterEach(cleanup);

const ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';

function note(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f1a00-0000-7000-8000-00000000087${n}`,
    kind: 'ORDER_PAID',
    title_key: 'notify.order_paid.title',
    body_key: 'notify.order_paid.body',
    params: { ref: `WSL-000${n}`, amount: '80.00 EUR' },
    target: { screen: 'SC-16', id: ORDER_ID },
    read: false,
    created_at: '2026-12-05T19:40:00Z',
    ...overrides,
  };
}

function list(items: unknown[], extra: Record<string, unknown> = {}) {
  return json({ items, next_cursor: null, unread_count: items.length, ...extra });
}

function api(options: {
  notifications?: (url: URL) => Response;
  read?: (id: string) => Response;
  readAll?: () => Response;
}) {
  return vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    if (url.pathname === '/v1/meta/environment') return json(ENVIRONMENT);
    if (url.pathname === '/v1/notifications/read-all') {
      return (options.readAll ?? (() => json({ marked: 2 })))();
    }
    if (url.pathname.endsWith('/read')) {
      const id = url.pathname.split('/')[3] ?? '';
      return (options.read ?? ((i) => json(note(1, { id: i, read: true }))))(id);
    }
    return (options.notifications ?? (() => list([note(1)])))(url);
  });
}

function show(
  fetchMock: ReturnType<typeof vi.fn>,
  lang: Lang = 'en',
  props: { onOpenPath?: (p: string) => void; onCreateLink?: () => void } = {},
) {
  return mount(
    fetchMock,
    <EnvironmentProvider simulation>
      <NotificationsScreen {...props} />
    </EnvironmentProvider>,
    lang,
  );
}

describe('NotificationsScreen', () => {
  it('groups items with what needs action first, and shows the money state and the Simulation tag', async () => {
    const items = [
      note(1),
      note(2, { kind: 'SHIP_BY', target: { screen: 'SC-17', id: ORDER_ID } }),
      note(3, { kind: 'KYC_RESULT', target: { screen: 'SC-05', id: null }, params: {} }),
    ];
    show(api({ notifications: () => list(items) }));
    await waitFor(() => expect(screen.getByTestId('notifications-group-money')).toBeTruthy());

    const action = screen.getByTestId('notifications-group-action');
    const money = screen.getByTestId('notifications-group-money');
    expect(action.textContent).toContain('Ship your order');
    expect(money.textContent).toContain('WSL-0001 was paid');
    expect(money.textContent).toContain('Amount: 80.00 EUR');
    expect(screen.getByTestId('notifications-group-account')).toBeTruthy();
    expect(screen.getByTestId(`money-chip-${items[0]?.id}`).textContent).toContain('Held safely');
    await waitFor(() => expect(screen.getByTestId(`simulation-${items[0]?.id}`)).toBeTruthy());
    expect(screen.getByTestId(`unread-${items[0]?.id}`).textContent).toContain('New');
    expect(screen.getByTestId('notifications-unread').textContent).toBe('3 unread');
  });

  it('opens the order, marks the item read with an idempotency key and lowers the unread count', async () => {
    const onOpenPath = vi.fn();
    const fetchMock = api({});
    show(fetchMock, 'en', { onOpenPath });
    const item = note(1);
    await waitFor(() => expect(screen.getByTestId(`notification-${item.id}`)).toBeTruthy());

    fireEvent.click(screen.getByTestId(`notification-${item.id}`));
    expect(onOpenPath).toHaveBeenCalledWith(`/orders/${ORDER_ID}`);
    await waitFor(() => expect(screen.queryByTestId(`unread-${item.id}`)).toBeNull());

    const post = requests(fetchMock).find((r) =>
      r.url.endsWith(`/v1/notifications/${item.id}/read`),
    );
    expect(post?.method).toBe('POST');
    expect(post?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(screen.queryByTestId('notifications-unread')).toBeNull();
  });

  it('only marks read when the screen is unknown, and degrades an unknown kind', async () => {
    const onOpenPath = vi.fn();
    const item = note(1, {
      kind: 'FUTURE_THING',
      target: { screen: 'SC-99', id: ORDER_ID },
      params: {},
    });
    show(api({ notifications: () => list([item]) }), 'en', { onOpenPath });
    await waitFor(() => expect(screen.getByTestId(`notification-${item.id}`)).toBeTruthy());
    expect(screen.getByTestId(`notification-${item.id}`).textContent).toContain(
      'Message from Wassla',
    );

    fireEvent.click(screen.getByTestId(`notification-${item.id}`));
    await waitFor(() => expect(screen.queryByTestId(`unread-${item.id}`)).toBeNull());
    expect(onOpenPath).not.toHaveBeenCalled();
  });

  it('maps target screens to routes', () => {
    expect(notificationPath({ screen: 'SC-16', id: 'a' })).toBe('/orders/a');
    expect(notificationPath({ screen: 'SC-18', id: 'a' })).toBe('/disputes/a');
    expect(notificationPath({ screen: 'SC-14', id: 'a' })).toBe('/links/a');
    expect(notificationPath({ screen: 'SC-05', id: null })).toBe('/verification');
    expect(notificationPath({ screen: 'SC-16', id: null })).toBeNull();
    expect(notificationPath({ screen: 'SC-77', id: 'a' })).toBeNull();
  });

  it('marks all as read, reusing the same key when the first try fails', async () => {
    let calls = 0;
    const fetchMock = api({
      readAll: () => (++calls === 1 ? problem(500, 'internal_error') : json({ marked: 1 })),
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('mark-all-read')).toBeTruthy());

    fireEvent.click(screen.getByTestId('mark-all-read'));
    await waitFor(() =>
      expect(screen.getByTestId('notifications-mark-error').textContent).toBe(
        'We could not mark this as read. Nothing was changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('mark-all-read'));
    await waitFor(() => expect(screen.getByTestId('notifications-all-marked')).toBeTruthy());

    const posts = requests(fetchMock).filter((r) => r.url.endsWith('/read-all'));
    expect(posts).toHaveLength(2);
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'));
  });

  it('asks the server for unread only when filtered', async () => {
    const fetchMock = api({});
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('notifications-filter-unread')).toBeTruthy());
    fireEvent.click(screen.getByTestId('notifications-filter-unread'));
    await waitFor(() =>
      expect(
        requests(fetchMock).some((r) => new URL(r.url).searchParams.get('unread') === 'true'),
      ).toBe(true),
    );
  });

  it('shows the empty state with a way to create a link', async () => {
    const onCreateLink = vi.fn();
    show(api({ notifications: () => list([]) }), 'en', { onCreateLink });
    await waitFor(() => expect(screen.getByTestId('notifications-empty')).toBeTruthy());
    expect(screen.getByTestId('notifications-empty').textContent).toContain('No notifications yet');
    fireEvent.click(screen.getByTestId('notifications-create-link'));
    expect(onCreateLink).toHaveBeenCalled();
  });

  it('says what failed and retries', async () => {
    let calls = 0;
    show(
      api({
        notifications: () => (++calls === 1 ? problem(500, 'internal_error') : list([note(1)])),
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('notifications-error').textContent).toBe(
        'We could not load your notifications. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-notifications'));
    await waitFor(() => expect(screen.getByTestId('notifications-group-money')).toBeTruthy());
  });

  it('shows the offline message when the request cannot be sent', async () => {
    const fetchMock = vi.fn(async (input: Request) => {
      if (new URL(input.url).pathname === '/v1/meta/environment') return json(ENVIRONMENT);
      throw new TypeError('network down');
    });
    show(fetchMock);
    await waitFor(() =>
      expect(screen.getByTestId('notifications-error').textContent).toContain('No internet'),
    );
  });

  it('returns to sign-in when the token is refused', async () => {
    show(api({ notifications: () => problem(401, 'unauthenticated') }));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French and in Arabic with a right-to-left tree', async () => {
    const view = show(api({}), 'fr');
    await waitFor(() => expect(screen.getByText('Paiement reçu')).toBeTruthy());
    expect(screen.getByText('Tout marquer comme lu')).toBeTruthy();
    view.unmount();

    show(api({}), 'ar-TN');
    await waitFor(() => expect(screen.getByText('وصلك دفع')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByRole('tablist').getAttribute('aria-label')).toBe('فلتر الإشعارات');
  });
});

describe('useUnreadCount', () => {
  function wrapper(fetchMock: ReturnType<typeof vi.fn>) {
    return function Wrapper({ children }: { children: ReactNode }) {
      const client = createWasslaClient({
        baseUrl: 'http://api.test',
        accessToken: 'x',
        fetch: fetchMock as typeof fetch,
      });
      return (
        <SessionProvider initial={TOKENS}>
          <ApiProvider client={client}>
            <I18nProvider>{children}</I18nProvider>
          </ApiProvider>
        </SessionProvider>
      );
    };
  }

  it('returns the unread total from a one-item unread request', async () => {
    const fetchMock = vi.fn(async () => list([note(1)], { unread_count: 7 }));
    const { result } = renderHook(() => useUnreadCount(), { wrapper: wrapper(fetchMock) });
    await waitFor(() => expect(result.current).toBe(7));
    const url = new URL(requests(fetchMock)[0]?.url ?? '');
    expect(url.searchParams.get('unread')).toBe('true');
    expect(url.searchParams.get('limit')).toBe('1');
    expect(requests(fetchMock)[0]?.headers.get('Accept-Language')).toBe('en');
  });

  it('is 0 when the request fails or the network is down', async () => {
    const failing = vi.fn(async () => problem(500, 'internal_error'));
    const first = renderHook(() => useUnreadCount(), { wrapper: wrapper(failing) });
    await waitFor(() => expect(failing).toHaveBeenCalled());
    expect(first.result.current).toBe(0);

    const down = vi.fn(async () => {
      throw new TypeError('offline');
    });
    const second = renderHook(() => useUnreadCount(), { wrapper: wrapper(down) });
    await waitFor(() => expect(down).toHaveBeenCalled());
    expect(second.result.current).toBe(0);
  });
});
