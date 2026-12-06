import { act, configure, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import type { PhotoPicker } from '../src/lib/uploads';

// Other agents load the machine while these run; give async waits more room than the 1 s default.
configure({ asyncUtilTimeout: 10_000 });
vi.setConfig({ testTimeout: 20_000 });

export const ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a501';
export const DISPUTE_ID = '018f1a00-0000-7000-8000-000000000601';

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

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function problem(status: number, code: string) {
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

export function mount(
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

export interface Call {
  method: string;
  path: string;
  headers: Headers;
  query: URLSearchParams;
  body: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type Handler = (call: Call) => Response | Promise<Response>;

/**
 * A fake API: handlers are keyed "METHOD /path". Upload targets are answered here too (one new
 * upload id per intent). Every request is recorded in `calls`.
 */
export function fakeApi(handlers: Record<string, Handler>) {
  const calls: Call[] = [];
  let uploads = 0;
  const mock = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const text = await request.clone().text();
    const call: Call = {
      method: request.method,
      path: url.pathname,
      headers: request.headers,
      query: url.searchParams,
      body: text ? JSON.parse(text) : undefined,
    };
    calls.push(call);
    if (call.method === 'POST' && call.path === '/v1/uploads/intents') {
      uploads += 1;
      return json(
        {
          upload_id: `018f1a00-0000-7000-8000-0000000009${String(uploads).padStart(2, '0')}`,
          upload_url: 'https://uploads.wassla.example/u',
          method: 'PUT',
          headers: { 'Content-Type': 'image/jpeg' },
          expires_at: '2026-12-05T19:45:00Z',
        },
        201,
      );
    }
    const handler = handlers[`${call.method} ${call.path}`];
    return handler ? handler(call) : problem(404, 'not_found');
  });
  return { mock, calls };
}

/** Answers the browser PUT to the storage URL. Returns the spy. */
export function stubStoragePut(ok = true) {
  const put = vi.fn(async () => new Response(null, { status: ok ? 200 : 500 }));
  vi.stubGlobal('fetch', put);
  return put;
}

export const photoPicker = (): PhotoPicker =>
  vi.fn(async () => ({
    body: new Blob(['x']),
    contentType: 'image/jpeg',
    sizeBytes: 1000,
  }));

export function order(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    public_ref: 'WSL-7F2K9Q',
    seller_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    link_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a301',
    state: 'PAID_HELD',
    total_minor: 8000,
    currency: 'EUR',
    created_at: '2026-12-05T18:10:00Z',
    updated_at: '2026-12-05T18:12:00Z',
    version: 3,
    ...overrides,
  };
}

export function orderEvent(
  n: number,
  type: string,
  actor: string,
  at: string,
  payload: Record<string, unknown> = {},
) {
  return {
    id: `018f0f47-6a1e-7c55-9f31-3f0a4f24a7${String(n).padStart(2, '0')}`,
    type,
    actor_type: actor,
    created_at: at,
    payload,
  };
}

export const PAID_EVENTS = [
  orderEvent(1, 'order.created', 'buyer', '2026-12-05T18:10:00Z'),
  orderEvent(2, 'order.paid', 'partner', '2026-12-05T18:12:00Z'),
];

/** Order and events answers for one order. */
export function orderRoutes(
  current: Record<string, unknown>,
  events: ReturnType<typeof orderEvent>[] = PAID_EVENTS,
): Record<string, Handler> {
  return {
    [`GET /v1/orders/${ORDER_ID}`]: () => json(current),
    [`GET /v1/orders/${ORDER_ID}/events`]: () => json({ items: events, next_cursor: null }),
  };
}

export function dispute(overrides: Record<string, unknown> = {}) {
  return {
    id: DISPUTE_ID,
    order_id: ORDER_ID,
    order_public_ref: 'WSL-7F2K9Q',
    state: 'OPEN',
    reason: 'NOT_RECEIVED',
    amount_minor: 8000,
    currency: 'EUR',
    buyer_text: 'The parcel never arrived.',
    opened_at: '2026-12-05T19:40:00Z',
    response_due_at: '2026-12-08T19:40:00Z',
    decision_deadline: '2026-12-12T19:40:00Z',
    evidence: [
      {
        id: '018f1a00-0000-7000-8000-000000000611',
        kind: 'TEXT',
        url: null,
        text: 'The parcel never arrived.',
        from: 'BUYER',
      },
      {
        id: '018f1a00-0000-7000-8000-000000000612',
        kind: 'PHOTO',
        url: 'https://files.wassla.example/e/612.jpg',
        text: null,
        from: 'BUYER',
      },
    ],
    timeline: [{ type: 'dispute.opened', actor: 'buyer', at: '2026-12-05T19:40:00Z' }],
    seller_choice: null,
    can_respond: true,
    can_appeal: false,
    ...overrides,
  };
}

/** 6 Dec 2026, 10:00 in Tunisia: 1 day and a bit after the dispute opened. */
export const NOW = new Date('2026-12-06T09:00:00Z').getTime();

/**
 * Taps a control after React has flushed its pending effects. The pressable reads its latest
 * `onPress` in an effect, so a tap right after an async update could otherwise reach the previous
 * handler (a test-only race: a person cannot tap within a few milliseconds of a redraw).
 */
export async function click(testId: string) {
  await act(async () => {
    await Promise.resolve();
  });
  fireEvent.click(screen.getByTestId(testId));
}
