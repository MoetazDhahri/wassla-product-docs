import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';

export type Lang = 'en' | 'fr' | 'ar-TN';

export const TOKENS = {
  access_token: 'a',
  refresh_token: 'r'.repeat(20),
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L1' as const,
    language: 'fr' as const,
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

export function mountScreen(
  fetchMock: ReturnType<typeof vi.fn>,
  screen: ReactNode,
  lang: Lang = 'en',
) {
  return render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{screen}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

export interface Call {
  method: string;
  path: string;
  headers: Headers;
  body: Record<string, unknown> | null;
}

/** Every request the screen made, in order, with its parsed body. */
export async function calls(fetchMock: ReturnType<typeof vi.fn>): Promise<Call[]> {
  const out: Call[] = [];
  for (const entry of fetchMock.mock.calls as unknown[][]) {
    const request = entry[0] as Request;
    const text = await request.clone().text();
    out.push({
      method: request.method,
      path: new URL(request.url).pathname,
      headers: request.headers,
      body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
    });
  }
  return out;
}

export const PASSPORT_NOT_READY = {
  ready: false,
  weeks_active: 5,
  weeks_required: 8,
  transactions: 21,
  transactions_required: 30,
  readiness_pct: 66,
  last_export_at: null,
};

export const PASSPORT_READY = {
  ready: true,
  weeks_active: 14,
  weeks_required: 8,
  transactions: 54,
  transactions_required: 30,
  readiness_pct: 100,
  last_export_at: '2026-12-01T10:00:00Z',
};
