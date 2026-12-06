import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { notificationPath } from '../src/features/notifications/deep-link';
import { NotificationsScreen } from '../src/features/notifications/NotificationsScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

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

const ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';

function notification(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24c${String(n).padStart(3, '0')}`,
    template_key: 'order.held.seller',
    notification_id: 'NT-O03',
    priority: 'critical',
    title: 'Payment received',
    body: 'Claire paid for Huile d’olive 5L. Amount: €80.00.',
    deep_link: `wassla://orders/${ORDER_ID}`,
    read_at: null,
    created_at: '2026-12-05T18:10:00Z',
    ...overrides,
  };
}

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

function requests(fetchMock: ReturnType<typeof vi.fn>, method: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method);
}

describe('notificationPath', () => {
  it('turns an order deep link into an app path and rejects everything else', () => {
    expect(notificationPath(`wassla://orders/${ORDER_ID}`)).toBe(`/orders/${ORDER_ID}`);
    expect(notificationPath('wassla://wallet/top-up')).toBeNull();
    expect(notificationPath('https://wassla.example/orders/x')).toBeNull();
    expect(notificationPath(null)).toBeNull();
  });
});

describe('NotificationsScreen', () => {
  it('lists notifications newest first with the unread count and the time in Tunisia', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [notification(1), notification(2, { read_at: '2026-12-05T18:12:00Z' })],
        next_cursor: null,
        unread_count: 1,
      }),
    );
    mount(fetchMock, <NotificationsScreen onBack={vi.fn()} />);
    expect(screen.getByTestId('notifications-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId('notifications-unread')).toBeTruthy());
    expect(screen.getByTestId('notifications-unread').textContent).toBe('1 unread');
    const first = screen.getByTestId(`notification-${notification(1).id}`).textContent ?? '';
    expect(first).toContain('Payment received');
    expect(first).toContain('€80.00');
    // 18:10 UTC is 19:10 in Tunisia.
    expect(first).toContain('19:10');
    expect(screen.getByTestId(`unread-${notification(1).id}`)).toBeTruthy();
    expect(screen.queryByTestId(`unread-${notification(2).id}`)).toBeNull();

    const url = new URL(requests(fetchMock, 'GET')[0]!.url);
    expect(url.pathname).toBe('/v1/notifications');
    expect(url.searchParams.get('limit')).toBe('25');
  });

  it('marks a notification read and opens its order', async () => {
    const onOpen = vi.fn();
    const fetchMock = vi.fn(async (request: Request) => {
      if (request.method === 'POST')
        return json(notification(1, { read_at: '2026-12-05T18:12:00Z' }));
      return json({ items: [notification(1)], next_cursor: null, unread_count: 1 });
    });
    mount(fetchMock, <NotificationsScreen onBack={vi.fn()} onOpen={onOpen} />);
    await waitFor(() =>
      expect(screen.getByTestId(`notification-${notification(1).id}`)).toBeTruthy(),
    );

    fireEvent.click(screen.getByTestId(`notification-${notification(1).id}`));
    expect(onOpen).toHaveBeenCalledWith(`/orders/${ORDER_ID}`);

    await waitFor(() => expect(requests(fetchMock, 'POST')).toHaveLength(1));
    const post = requests(fetchMock, 'POST')[0]!;
    expect(new URL(post.url).pathname).toBe(`/v1/notifications/${notification(1).id}/read`);
    expect(post.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    // The row is read at once, so the badge and the dot go.
    expect(screen.queryByTestId('notifications-unread')).toBeNull();
    expect(screen.queryByTestId(`unread-${notification(1).id}`)).toBeNull();
  });

  it('puts the notification back when marking it read fails', async () => {
    const fetchMock = vi.fn(async (request: Request) => {
      if (request.method === 'POST') return problem(500, 'internal_error');
      return json({ items: [notification(1)], next_cursor: null, unread_count: 1 });
    });
    mount(fetchMock, <NotificationsScreen onBack={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId(`notification-${notification(1).id}`)).toBeTruthy(),
    );

    fireEvent.click(screen.getByTestId(`notification-${notification(1).id}`));
    await waitFor(() => expect(screen.getByTestId('notifications-mark-error')).toBeTruthy());
    expect(screen.getByTestId('notifications-unread').textContent).toBe('1 unread');
  });

  it('offers one next action when the inbox is empty', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null, unread_count: 0 }));
    mount(fetchMock, <NotificationsScreen onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('notifications-empty')).toBeTruthy());
    expect(screen.queryByTestId('notifications-unread')).toBeNull();
  });

  it('explains a failure without raw codes, and retries', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(
        json({ items: [notification(1)], next_cursor: null, unread_count: 1 }),
      );
    mount(fetchMock, <NotificationsScreen onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('notifications-error')).toBeTruthy());
    expect(screen.getByTestId('notifications-error').textContent).not.toContain('internal_error');

    fireEvent.click(screen.getByTestId('retry-notifications'));
    await waitFor(() =>
      expect(screen.getByTestId(`notification-${notification(1).id}`)).toBeTruthy(),
    );
  });
});
