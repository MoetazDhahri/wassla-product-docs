import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { LinksScreen } from '../src/features/links/LinksScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

function link(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24a3${String(n).padStart(2, '0')}`,
    slug: `item-${n}`,
    title: `Article ${n}`,
    amount_minor: 7000,
    currency: 'EUR',
    shipping_minor: 1000,
    quantity_available: 1,
    status: 'ACTIVE',
    created_at: '2026-12-05T18:00:00Z',
    expires_at: '2026-12-12T18:00:00Z',
    share_url: `https://wassla.example/p/item-${n}`,
    ...overrides,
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

function setup(
  fetchMock: ReturnType<typeof vi.fn>,
  { lang = 'en', onCreate = vi.fn() }: { lang?: 'en' | 'fr' | 'ar-TN'; onCreate?: () => void } = {},
) {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <LinksScreen onCreate={onCreate} />
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
  return { onCreate };
}

function requestAt(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  return new URL((fetchMock.mock.calls[call]?.[0] as unknown as Request).url);
}

describe('LinksScreen', () => {
  it('shows a loading state, then each link with price, shipping, expiry and a status in words', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [
          link(1),
          link(2, { shipping_minor: 0, status: 'SOLD_OUT' }),
          link(3, { status: 'EXPIRED' }),
        ],
        next_cursor: null,
      }),
    );
    setup(fetchMock);
    expect(screen.getByTestId('links-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Article 1')).toBeTruthy());
    expect(screen.queryByTestId('links-loading')).toBeNull();

    const first = screen.getByTestId(`link-${link(1).id}`).textContent ?? '';
    expect(first).toContain('€70.00');
    expect(first).toContain('+ €10.00 shipping');
    expect(first).toContain('Expires 12 Dec 2026');
    expect(screen.getByTestId(`status-${link(1).id}`).textContent).toContain('Active');

    expect(screen.getByTestId(`link-${link(2).id}`).textContent).toContain('Free shipping');
    expect(screen.getByTestId(`status-${link(2).id}`).textContent).toContain('Sold out');
    expect(screen.getByTestId(`status-${link(3).id}`).textContent).toContain('Expired');
    // No next page, so no "Show more".
    expect(screen.queryByTestId('more-links')).toBeNull();
  });

  it('asks for the first page with a limit and the language, with the session token', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    setup(fetchMock, { lang: 'fr' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    const url = requestAt(fetchMock, 0);
    expect(url.pathname).toBe('/v1/links');
    expect(url.searchParams.get('limit')).toBe('25');
    expect(url.searchParams.has('cursor')).toBe(false);
    const request = (fetchMock.mock.calls as unknown[][])[0]?.[0] as Request;
    expect(request.headers.get('Accept-Language')).toBe('fr');
    expect(request.headers.get('Authorization')).toBe('Bearer a');
  });

  it('explains an empty list and offers the next step', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    const { onCreate } = setup(fetchMock);

    await waitFor(() => expect(screen.getByTestId('links-empty')).toBeTruthy());
    expect(screen.getByText('No links yet')).toBeTruthy();

    fireEvent.click(screen.getByTestId('new-link'));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('loads the next page with the cursor and appends it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [link(1)], next_cursor: 'cursor-2' }))
      .mockResolvedValueOnce(json({ items: [link(2)], next_cursor: null }));
    setup(fetchMock);

    await waitFor(() => expect(screen.getByTestId('more-links')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-links'));

    await waitFor(() => expect(screen.getByText('Article 2')).toBeTruthy());
    expect(screen.getByText('Article 1')).toBeTruthy();
    expect(requestAt(fetchMock, 1).searchParams.get('cursor')).toBe('cursor-2');
    expect(screen.queryByTestId('more-links')).toBeNull();
  });

  it('keeps the links on screen when the next page fails, and lets the seller retry it', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ items: [link(1)], next_cursor: 'cursor-2' }))
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json({ items: [link(2)], next_cursor: null }));
    setup(fetchMock);

    await waitFor(() => expect(screen.getByTestId('more-links')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-links'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId('more-links')).toBeTruthy());
    expect(screen.getByText('Article 1')).toBeTruthy();

    fireEvent.click(screen.getByTestId('more-links'));
    await waitFor(() => expect(screen.getByText('Article 2')).toBeTruthy());
    expect(requestAt(fetchMock, 2).searchParams.get('cursor')).toBe('cursor-2');
  });

  it('says nothing changed when loading fails, and retries from the start', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json({ items: [link(1)], next_cursor: null }));
    setup(fetchMock);

    await waitFor(() =>
      expect(screen.getByTestId('links-error').textContent).toBe(
        'We could not load your links. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-links'));
    await waitFor(() => expect(screen.getByText('Article 1')).toBeTruthy());
    expect(screen.queryByTestId('links-error')).toBeNull();
  });

  it('says the links are safe when the network is down', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    setup(fetchMock);
    await waitFor(() =>
      expect(screen.getByTestId('links-error').textContent).toBe(
        'No internet. Your links are safe. Try again when you are online.',
      ),
    );
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    const fetchMock = vi.fn(async () => problem(401, 'unauthenticated'));
    setup(fetchMock);
    expect(screen.getByTestId('signed-in').textContent).toBe('yes');
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in Arabic with Western digits and status words', async () => {
    const fetchMock = vi.fn(async () => json({ items: [link(1)], next_cursor: null }));
    setup(fetchMock, { lang: 'ar-TN' });

    await waitFor(() => expect(screen.getByText('Article 1')).toBeTruthy());
    const row = screen.getByTestId(`link-${link(1).id}`).textContent ?? '';
    expect(row).toMatch(/70[.,]00/);
    expect(row).not.toMatch(/[\u0660-\u0669]/);
    // "Active" in darija.
    expect(screen.getByTestId(`status-${link(1).id}`).textContent).toContain(
      '\u062e\u062f\u0651\u0627\u0645',
    );
  });

  it('shows a status the app does not know yet as disabled instead of hiding the link', async () => {
    const fetchMock = vi.fn(async () =>
      json({ items: [link(1, { status: 'ARCHIVED' })], next_cursor: null }),
    );
    setup(fetchMock);

    await waitFor(() => expect(screen.getByText('Article 1')).toBeTruthy());
    expect(screen.getByTestId(`status-${link(1).id}`).textContent).toContain('Disabled');
  });
});
