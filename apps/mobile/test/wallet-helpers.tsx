import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';

export const SELLER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';

export function tokens(level: 'L0' | 'L1' | 'L2' | 'L3' = 'L2') {
  return {
    access_token: 'a',
    refresh_token: 'r'.repeat(20),
    token_type: 'Bearer' as const,
    expires_in: 900,
    seller: { id: SELLER_ID, display_name: 'Hamdi', kyc_level: level, language: 'en' as const },
  };
}

export const ACCOUNT_ID = '018f1a00-0000-7000-8000-000000000030';
export const PAYOUT_ID = '018f1a00-0000-7000-8000-000000000031';

export const WALLET = {
  balances: [
    {
      currency: 'EUR',
      held_minor: 8000,
      available_minor: 12680,
      pending_out_minor: 5000,
      reserved_minor: 0,
      on_card_minor: 2000,
    },
    {
      currency: 'TND',
      held_minor: 0,
      available_minor: 261120,
      pending_out_minor: 0,
      reserved_minor: 1500,
      on_card_minor: 0,
    },
  ],
  notices: [] as { scope: string; message_key: string }[],
  auto_payout: {
    enabled: false,
    currency: 'EUR',
    threshold_minor: 20000,
    payout_account_id: null as string | null,
  },
  updated_at: '2026-12-05T18:00:05Z',
};

export const ACCOUNT = {
  id: ACCOUNT_ID,
  bank_name: 'Banque de Tunisie',
  holder_name: 'Hamdi Ben Salah',
  iban_masked: 'TN59 **** **** **** 1234',
  status: 'VERIFIED',
  usable_from: null as string | null,
};

export function entry(n: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `018f1a00-0000-7000-8000-0000000001${String(n).padStart(2, '0')}`,
    kind: 'release',
    direction: 'credit',
    amount_minor: 7680,
    currency: 'EUR',
    balance_after_minor: 7680,
    reference: { type: 'order', id: '018f1a00-0000-7000-8000-000000000040' },
    created_at: '2026-12-05T18:30:00Z',
    ...overrides,
  };
}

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
  options: { lang?: 'en' | 'fr' | 'ar-TN'; level?: 'L0' | 'L1' | 'L2' | 'L3' } = {},
) {
  return render(
    <SessionProvider initial={tokens(options.level ?? 'L2')}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={options.lang ?? 'en'}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

export type Handler = (request: Request, url: URL) => Response | Promise<Response> | undefined;

/** A fetch mock that tries each handler in turn; an unanswered call is a 500 so a test fails loudly. */
export function api(...handlers: Handler[]) {
  return vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    for (const handler of handlers) {
      const answer = await handler(input, url);
      if (answer) return answer;
    }
    return problem(500, 'internal_error');
  });
}

export function on(
  method: string,
  path: string,
  answer: (request: Request, url: URL) => Response | Promise<Response>,
): Handler {
  return (request, url) =>
    request.method === method && url.pathname === path ? answer(request, url) : undefined;
}

export function calls(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

export const CHALLENGE = {
  challenge_id: '018f1a00-0000-7000-8000-000000000001',
  methods: ['otp'],
  otp_destination_masked: '+216 ** *** 421',
  expires_at: '2026-12-05T19:45:00Z',
};

export const GRANT = {
  grant: 'sg_test_grant',
  purpose: 'wallet_payout',
  expires_at: '2099-12-05T19:45:00Z',
};

/** Step-up answers: a challenge, then a grant for the right code and a 422 for any other. */
export function stepUpHandlers(goodCode = '482913'): Handler[] {
  return [
    on('POST', '/v1/auth/step-up/challenge', () => json(CHALLENGE, 201)),
    on('POST', '/v1/auth/step-up/verify', async (request) => {
      const body = (await request.clone().json()) as { proof: string };
      return body.proof === goodCode ? json(GRANT) : problem(422, 'otp_invalid');
    }),
  ];
}
