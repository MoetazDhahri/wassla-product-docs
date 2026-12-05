import { describe, expect, it, vi } from 'vitest';
import { createWasslaClient, isProblem } from '../src/index.js';

type FetchMock = typeof fetch & {
  mock: { calls: Array<[Request, RequestInit | undefined]> };
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('createWasslaClient', () => {
  it('calls the documented path with a bearer token', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        environment: 'local',
        simulation: true,
        clock_mode: 'ACCELERATED',
        api_version: '0.1.0',
      }),
    ) as unknown as FetchMock;

    const client = createWasslaClient({
      baseUrl: 'http://localhost:4010',
      accessToken: 'test-token',
      fetch: fetchMock,
    });

    const result = await client.GET('/v1/meta/environment');

    expect(result.error).toBeUndefined();
    expect(result.data?.environment).toBe('local');

    const request = fetchMock.mock.calls[0]?.[0];
    expect(request).toBeInstanceOf(Request);
    if (!request) throw new Error('the client did not call fetch');
    expect(request.url).toBe('http://localhost:4010/v1/meta/environment');
    expect(request.headers.get('authorization')).toBe('Bearer test-token');
    expect(request.headers.get('accept')).toBe('application/json');
  });

  it('resolves an async token provider per request', async () => {
    let calls = 0;
    const fetchMock = vi.fn(async () =>
      jsonResponse({ status: 'ok', version: '0.1.0', checks: {} }),
    ) as unknown as FetchMock;

    const client = createWasslaClient({
      baseUrl: 'http://localhost:4010',
      accessToken: async () => {
        calls += 1;
        return `token-${calls}`;
      },
      fetch: fetchMock,
    });

    await client.GET('/v1/meta/health');
    await client.GET('/v1/meta/health');

    const callsList = fetchMock.mock.calls;
    expect(callsList[0]?.[0].headers.get('authorization')).toBe('Bearer token-1');
    expect(callsList[1]?.[0].headers.get('authorization')).toBe('Bearer token-2');
  });
});

describe('money read models', () => {
  it('calls the fee preview with the documented query parameters', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        total_minor: 8000,
        currency: 'EUR',
        fee_minor: 320,
        net_minor: 7680,
        settlement: { currency: 'EUR', amount_minor: 7680 },
      }),
    ) as unknown as FetchMock;

    const client = createWasslaClient({
      baseUrl: 'http://localhost:4010',
      accessToken: 'test-token',
      fetch: fetchMock,
    });

    const result = await client.GET('/v1/fee-preview', {
      params: {
        query: {
          unit_price_minor: 7000,
          quantity: 1,
          shipping_minor: 1000,
          receive_currency: 'EUR',
        },
      },
    });

    expect(result.error).toBeUndefined();
    expect(result.data?.total_minor).toBe(8000);
    expect(result.data?.fee_minor).toBe(320);
    expect(result.data?.net_minor).toBe(7680);

    const request = fetchMock.mock.calls[0]?.[0];
    if (!request) throw new Error('the client did not call fetch');
    const url = new URL(request.url);
    expect(url.pathname).toBe('/v1/fee-preview');
    expect(url.searchParams.get('unit_price_minor')).toBe('7000');
    expect(url.searchParams.get('shipping_minor')).toBe('1000');
    expect(url.searchParams.get('receive_currency')).toBe('EUR');
  });

  it('reads the dashboard', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        currency: 'EUR',
        held_minor: 15200,
        released_minor: 7680,
        in_transit_minor: 5600,
        counts_by_state: { PAID_HELD: 1, SHIPPED: 1, RELEASED: 1 },
        updated_at: '2026-12-05T18:00:05Z',
      }),
    ) as unknown as FetchMock;

    const client = createWasslaClient({
      baseUrl: 'http://localhost:4010',
      accessToken: 'test-token',
      fetch: fetchMock,
    });

    const result = await client.GET('/v1/dashboard');

    expect(result.error).toBeUndefined();
    expect(result.data?.held_minor).toBe(15200);
    expect(result.data?.counts_by_state).toEqual({ PAID_HELD: 1, SHIPPED: 1, RELEASED: 1 });
  });

  it('lists transactions filtered by state', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        items: [
          {
            order_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a501',
            public_ref: 'WS-8F2K1Q',
            state: 'PAID_HELD',
            total_minor: 15200,
            fee_minor: null,
            net_minor: null,
            currency: 'EUR',
            counterparty_first_name: 'Sami',
            created_at: '2026-12-04T09:00:00Z',
            updated_at: '2026-12-04T09:00:00Z',
          },
        ],
        next_cursor: null,
      }),
    ) as unknown as FetchMock;

    const client = createWasslaClient({
      baseUrl: 'http://localhost:4010',
      accessToken: 'test-token',
      fetch: fetchMock,
    });

    const result = await client.GET('/v1/transactions', {
      params: { query: { state: 'PAID_HELD', limit: 25 } },
    });

    expect(result.error).toBeUndefined();
    expect(result.data?.items[0]?.fee_minor).toBeNull();
    expect(result.data?.next_cursor).toBeNull();

    const request = fetchMock.mock.calls[0]?.[0];
    if (!request) throw new Error('the client did not call fetch');
    const url = new URL(request.url);
    expect(url.searchParams.get('state')).toBe('PAID_HELD');
    expect(url.searchParams.get('limit')).toBe('25');
  });
});

describe('isProblem', () => {
  it('recognises the standard error shape', () => {
    expect(
      isProblem({
        type: 'https://errors.wassla.example/not-found',
        code: 'not_found',
        status: 404,
        message_key: 'error.not_found',
        trace_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a404',
      }),
    ).toBe(true);

    expect(isProblem({ code: 'not_found' })).toBe(false);
    expect(isProblem(null)).toBe(false);
  });
});
