import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';

export const TOKENS = {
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

type Handler = (
  request: Request,
  body: Record<string, unknown> | null,
) => Response | Promise<Response>;

/** A fake API: handlers are keyed `"GET /v1/products"`. An unknown route answers 404. */
export function fakeApi(handlers: Record<string, Handler>) {
  return vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    const handler = handlers[`${input.method} ${url.pathname}`];
    if (!handler) return problem(404, 'not_found');
    const body =
      input.method === 'GET' ? null : ((await input.clone().json()) as Record<string, unknown>);
    return handler(input, body);
  });
}

/** Every request the fake API got for a method and path. */
export function callsTo(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

export async function bodyOf(request: Request) {
  return (await request.clone().json()) as Record<string, unknown>;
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
  return render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

/** A fixed moment: 5 December 2026, 19:00 in Tunisia (UTC+1). */
export const NOW = () => new Date('2026-12-05T18:00:00Z');

export function entry(overrides: Record<string, unknown> = {}) {
  return {
    id: '018f1a00-0000-7000-8000-000000000080',
    client_entry_id: '018f1a00-0000-7000-8000-000000000081',
    kind: 'expense',
    amount_minor: 4500,
    currency: 'EUR',
    category_code: 'EXP-PACK',
    occurred_on: '2026-12-04',
    title: 'Cartons',
    note: null,
    counterparty_id: null,
    evidence_grade: 1,
    evidence_count: 0,
    source: 'manual',
    status: 'SAVED',
    read_only: false,
    link: null,
    version: 1,
    created_at: '2026-12-05T19:40:00Z',
    updated_at: '2026-12-05T19:40:00Z',
    ...overrides,
  };
}
