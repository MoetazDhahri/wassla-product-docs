import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { BuyerApiProvider } from '../src/features/buyer/BuyerApiProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';

export type Lang = 'en' | 'fr' | 'ar-TN';
export type Handler = (request: Request) => Response | Promise<Response>;

/** A fixed clock: 41 days (rounded up) before the sample campaign's deadline. */
export const NOW = new Date('2026-12-06T10:00:00Z');

export const CAMPAIGN_ID = '018f1a00-0000-7000-8000-000000000501';
export const PLEDGE_ID = '018f1a00-0000-7000-8000-000000000601';

export function campaign(overrides: Record<string, unknown> = {}) {
  return {
    id: CAMPAIGN_ID,
    title: 'Atelier loom',
    description: 'A second loom for the atelier.',
    reward_description: 'One handwoven scarf per 40 EUR',
    goal_minor: 200000,
    currency: 'EUR',
    deadline: '2027-01-15T22:59:59Z',
    state: 'ACTIVE',
    pledged_minor: 85000,
    backer_count: 17,
    fee_bps: 400,
    version: 3,
    created_at: '2026-12-05T19:40:00Z',
    activated_at: '2026-12-05T19:40:00Z',
    closed_at: null,
    settled_at: null,
    ...overrides,
  };
}

export function publicCampaign(overrides: Record<string, unknown> = {}) {
  return {
    id: CAMPAIGN_ID,
    title: 'Atelier loom',
    description: 'A second loom for the atelier.',
    reward_description: 'One handwoven scarf per 40 EUR',
    goal_minor: 200000,
    currency: 'EUR',
    deadline: '2027-01-15T22:59:59Z',
    state: 'ACTIVE',
    pledged_minor: 85000,
    backer_count: 17,
    seller: { display_name: 'Hamdi', level: 'L1', completed_orders: 12 },
    simulation: true,
    ...overrides,
  };
}

export function contract(overrides: Record<string, unknown> = {}) {
  return {
    id: '018f1a00-0000-7000-8000-000000000701',
    campaign_id: CAMPAIGN_ID,
    state: 'ACTIVE',
    currency: 'EUR',
    goal_minor: 200000,
    funded_minor: 85000,
    fee_minor: 3400,
    net_minor: 81600,
    fee_bps: 400,
    deadline: '2027-01-15T22:59:59Z',
    contract_version: 1,
    terms_hash: 'sha256:5b0c7d1f9a2e',
    parties: [
      { role: 'CREATOR', label: 'Hamdi' },
      { role: 'PLATFORM', label: 'Wassla' },
    ],
    milestones: [
      {
        sequence: 1,
        title: 'Delivery of rewards',
        amount_minor: 85000,
        status: 'PENDING',
        approved_at: null,
        released_at: null,
      },
    ],
    created_at: '2026-12-05T19:40:00Z',
    ...overrides,
  };
}

export const EVENTS = {
  items: [
    {
      sequence: 1,
      type: 'contract.created',
      actor_type: 'CREATOR',
      occurred_at: '2026-12-05T19:40:00Z',
      prev_hash: null,
      row_hash: 'sha256:aa11',
    },
    {
      sequence: 2,
      type: 'contract.something.new',
      actor_type: 'ROBOT',
      occurred_at: '2026-12-05T19:41:00Z',
      prev_hash: 'sha256:aa11',
      row_hash: 'sha256:bb22',
    },
  ],
  next_cursor: null,
};

export const SESSION = {
  id: '018f1a00-0000-7000-8000-000000000801',
  order_id: PLEDGE_ID,
  state: 'PENDING',
  amount_minor: 4000,
  currency: 'EUR',
  redirect_url: 'https://pay.partner.example/s/9f3a',
  expires_at: '2026-12-05T20:10:00Z',
  simulated: true,
};

export function backerPledge(overrides: Record<string, unknown> = {}) {
  return {
    id: PLEDGE_ID,
    campaign_id: CAMPAIGN_ID,
    campaign_title: 'Atelier loom',
    amount_minor: 4000,
    currency: 'EUR',
    reward_units: 1,
    state: 'PLEDGED',
    created_at: '2026-12-05T19:40:00Z',
    campaign_state: 'ACTIVE',
    refund_expected: false,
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

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

export function problem(status: number, code: string) {
  return json({ type: 'x', code, status, message_key: `error.${code}`, trace_id: 't-1' }, status);
}

/** A fetch mock that answers by "METHOD /path". Anything else is a 404 problem. */
export function api(handlers: Record<string, Handler>) {
  return vi.fn(async (request: Request) => {
    const handler = handlers[`${request.method} ${new URL(request.url).pathname}`];
    return handler ? handler(request) : problem(404, 'not_found');
  });
}

function SellerHarness({ fetchMock, children }: { fetchMock: unknown; children: ReactNode }) {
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

/** Mounts a seller screen with a signed-in session. */
export function mountSeller(ui: ReactNode, fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
  render(
    <SessionProvider initial={TOKENS}>
      <SellerHarness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </SellerHarness>
    </SessionProvider>,
  );
}

/** Mounts a public screen: no seller session, a client per backer token. */
export function mountPublic(ui: ReactNode, fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
  const makeClient = (token?: string) =>
    createWasslaClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock as unknown as typeof fetch,
      ...(token ? { accessToken: token } : {}),
    });
  render(
    <SessionProvider>
      <BuyerApiProvider makeClient={makeClient}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </BuyerApiProvider>
    </SessionProvider>,
  );
}

export function calls(
  fetchMock: ReturnType<typeof vi.fn>,
  method: string,
  path: string,
): Request[] {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

export const text = (testId: string) => screen.getByTestId(testId).textContent ?? '';
