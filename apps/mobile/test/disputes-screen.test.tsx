import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { DisputesScreen } from '../src/features/disputes/DisputesScreen';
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

function dispute(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24d${String(n).padStart(3, '0')}`,
    order_id: ORDER_ID,
    state: 'OPEN',
    reason: 'NOT_RECEIVED',
    opened_at: '2026-12-05T18:20:00Z',
    response_due_at: '2026-12-08T18:20:00Z',
    decision_deadline: '2026-12-12T18:20:00Z',
    text: 'The parcel never arrived.',
    seller_response: null,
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

function mount(fetchMock: ReturnType<typeof vi.fn>, ui: ReactNode) {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang="en">{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

function requests(fetchMock: ReturnType<typeof vi.fn>, method: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method);
}

async function bodyOf(request: Request) {
  return JSON.parse(await request.clone().text()) as Record<string, unknown>;
}

describe('DisputesScreen', () => {
  it('lists the seller’s disputes with the reason and the state in words', async () => {
    const fetchMock = vi.fn(async () =>
      json({
        items: [dispute(1), dispute(2, { state: 'SELLER_RESPONDED', reason: 'DAMAGED' })],
        next_cursor: null,
      }),
    );
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);
    expect(screen.getByTestId('disputes-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByTestId(`dispute-${dispute(1).id}`)).toBeTruthy());
    const first = screen.getByTestId(`dispute-${dispute(1).id}`).textContent ?? '';
    expect(first).toContain('Did not arrive');
    expect(first).toContain('Waiting for you');
    // 18:20 UTC is 19:20 in Tunisia.
    expect(first).toContain('19:20');
    expect(screen.getByTestId(`dispute-state-${dispute(2).id}`).textContent).toContain(
      'You replied',
    );

    const url = new URL(requests(fetchMock, 'GET')[0]!.url);
    expect(url.pathname).toBe('/v1/disputes');
    expect(url.searchParams.get('limit')).toBe('25');
  });

  it('opens a dispute with the buyer’s report and the deadline', async () => {
    const item = dispute(1);
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === `/v1/disputes/${item.id}`) return json(item);
      return json({ items: [item], next_cursor: null });
    });
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId(`dispute-${item.id}`)).toBeTruthy());

    fireEvent.click(screen.getByTestId(`dispute-${item.id}`));
    await waitFor(() => expect(screen.getByTestId('dispute-report')).toBeTruthy());
    expect(screen.getByTestId('dispute-report').textContent).toContain('The parcel never arrived.');
    expect(screen.getByTestId('dispute-deadline').textContent).toContain('8 Dec 2026');
    expect(screen.getByTestId('send-reply')).toBeTruthy();
  });

  it('sends the reply with an idempotency key, then shows it and closes the form', async () => {
    const item = dispute(1);
    const replied = dispute(1, {
      state: 'SELLER_RESPONDED',
      seller_response: 'I shipped on 6 December with Aramex.',
    });
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'POST') return json(replied);
      if (path === `/v1/disputes/${item.id}`) return json(item);
      return json({ items: [item], next_cursor: null });
    });
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId(`dispute-${item.id}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`dispute-${item.id}`));
    await waitFor(() => expect(screen.getByTestId('field-reply')).toBeTruthy());

    fireEvent.change(screen.getByTestId('field-reply'), {
      target: { value: '  I shipped on 6 December with Aramex.  ' },
    });
    fireEvent.click(screen.getByTestId('send-reply'));

    await waitFor(() => expect(screen.getByTestId('dispute-response')).toBeTruthy());
    expect(screen.getByTestId('dispute-response').textContent).toContain(
      'I shipped on 6 December with Aramex.',
    );
    expect(screen.queryByTestId('send-reply')).toBeNull();
    expect(screen.getByTestId('dispute-detail-state').textContent).toContain('You replied');

    const post = requests(fetchMock, 'POST')[0]!;
    expect(new URL(post.url).pathname).toBe(`/v1/disputes/${item.id}/response`);
    expect(post.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(await bodyOf(post)).toEqual({ text: 'I shipped on 6 December with Aramex.' });
  });

  it('refuses an empty reply without calling the API', async () => {
    const item = dispute(1);
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === `/v1/disputes/${item.id}`) return json(item);
      return json({ items: [item], next_cursor: null });
    });
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId(`dispute-${item.id}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`dispute-${item.id}`));
    await waitFor(() => expect(screen.getByTestId('send-reply')).toBeTruthy());

    fireEvent.click(screen.getByTestId('send-reply'));
    await waitFor(() => expect(screen.getByText('Write a reply first.')).toBeTruthy());
    expect(requests(fetchMock, 'POST')).toHaveLength(0);
  });

  it('hides the form when the case is closed', async () => {
    const item = dispute(1, { state: 'CLOSED', seller_response: 'I replied already.' });
    const fetchMock = vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === `/v1/disputes/${item.id}`) return json(item);
      return json({ items: [item], next_cursor: null });
    });
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId(`dispute-${item.id}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`dispute-${item.id}`));

    await waitFor(() => expect(screen.getByTestId('dispute-closed')).toBeTruthy());
    expect(screen.queryByTestId('send-reply')).toBeNull();
  });

  it('offers one next action when there are no disputes', async () => {
    const fetchMock = vi.fn(async () => json({ items: [], next_cursor: null }));
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('disputes-empty')).toBeTruthy());
  });

  it('explains a failure without raw codes, and retries', async () => {
    const item = dispute(1);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json({ items: [item], next_cursor: null }));
    mount(fetchMock, <DisputesScreen onBack={vi.fn()} />);

    await waitFor(() => expect(screen.getByTestId('disputes-error')).toBeTruthy());
    expect(screen.getByTestId('disputes-error').textContent).not.toContain('internal_error');

    fireEvent.click(screen.getByTestId('retry-disputes'));
    await waitFor(() => expect(screen.getByTestId(`dispute-${item.id}`)).toBeTruthy());
  });
});
