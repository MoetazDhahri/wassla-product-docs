import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { vi } from 'vitest';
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

export function mount(fetchMock: ReturnType<typeof vi.fn>, ui: ReactNode, lang: Lang = 'en') {
  return render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

/** The requests a mock received, as `Request` objects. */
export function requests(fetchMock: ReturnType<typeof vi.fn>): Request[] {
  return (fetchMock.mock.calls as unknown[][]).map((call) => call[0] as Request);
}

export const ENVIRONMENT = {
  environment: 'sandbox',
  simulation: true,
  clock_mode: 'ACCELERATED',
  api_version: '0.1.0',
};
