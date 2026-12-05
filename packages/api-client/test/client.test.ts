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
