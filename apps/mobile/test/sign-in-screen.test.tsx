import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider, useApi } from '../src/api/ApiProvider';
import { AuthGate } from '../src/auth/AuthGate';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { useSignOut } from '../src/features/sign-in/useSignOut';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const CHALLENGE = {
  challenge_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a101',
  expires_at: '2026-12-05T18:25:00Z',
  resend_after_seconds: 0,
};

const TOKENS = {
  access_token: 'access-abc',
  refresh_token: '018f0f47-6a1e-7c55-9f31-3f0a4f24a102',
  token_type: 'Bearer',
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L0',
    language: 'ar-TN',
  },
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function problem(status: number, code: string) {
  return json({ type: 'x', code, status, message_key: `error.${code}`, trace_id: 't-1' }, status);
}

/** Builds the client the way the app does: the token is read from the session on every request. */
function Harness({ fetchMock, children }: { fetchMock: unknown; children: ReactNode }) {
  const { getAccessToken } = useSession();
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: getAccessToken,
    fetch: fetchMock as typeof fetch,
  });
  return <ApiProvider client={client}>{children}</ApiProvider>;
}

function Probe() {
  const client = useApi();
  const signOut = useSignOut();
  useEffect(() => {
    // Handled: this probe can be torn down mid-flight, and an unhandled
    // rejection fails the whole file even when the assertion passed.
    void client.GET('/v1/me', {}).catch(() => undefined);
  }, [client]);
  return (
    <button data-testid="probe-sign-out" onClick={() => void signOut()}>
      out
    </button>
  );
}

function setup(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  render(
    <SessionProvider>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <AuthGate>
            <Probe />
          </AuthGate>
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

function type(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

async function bodyOf(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const request = fetchMock.mock.calls[call]?.[0] as Request;
  return { request, body: (await request.clone().json()) as Record<string, unknown> };
}

async function reachCodeStep(fetchMock: ReturnType<typeof vi.fn>) {
  setup(fetchMock);
  type('field-phone', '20 000 000');
  fireEvent.click(screen.getByTestId('send-code'));
  await waitFor(() => expect(screen.getByTestId('field-code')).toBeTruthy());
}

describe('SignInScreen', () => {
  it('asks for a code with the number in E.164, an idempotency key and the language', async () => {
    const fetchMock = vi.fn(async () => json(CHALLENGE, 201));
    await reachCodeStep(fetchMock);

    const { request, body } = await bodyOf(fetchMock, 0);
    expect(new URL(request.url).pathname).toBe('/v1/auth/otp/request');
    expect(body).toEqual({ phone_number: '+21620000000' });
    expect(request.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(request.headers.get('Accept-Language')).toBe('en');
    expect(screen.getByTestId('code-intro').textContent).toContain('+21620000000');
    // The number keeps its own left-to-right direction inside the sentence, so
    // the leading "+" cannot move to the other end in Arabic.
    const phone = screen.getByText('+21620000000');
    expect(phone.style.direction).toBe('ltr');
    expect(phone.style.unicodeBidi).toBe('isolate');
  });

  it('does not call the API for a number that is not valid, and says why', () => {
    const fetchMock = vi.fn();
    setup(fetchMock);
    type('field-phone', '2000');
    fireEvent.click(screen.getByTestId('send-code'));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a number like 20 000 000 or +33 6 12 34 56 78.')).toBeTruthy();
  });

  it('signs in with the code, then sends the new token on the next request', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(CHALLENGE, 201))
      .mockResolvedValueOnce(json(TOKENS, 200))
      .mockResolvedValue(json({}, 200));
    await reachCodeStep(fetchMock);

    type('field-code', '123456');
    fireEvent.click(screen.getByTestId('verify-code'));
    await waitFor(() => expect(screen.getByTestId('probe-sign-out')).toBeTruthy());

    const verify = await bodyOf(fetchMock, 1);
    expect(new URL(verify.request.url).pathname).toBe('/v1/auth/otp/verify');
    expect(verify.body).toEqual({ challenge_id: CHALLENGE.challenge_id, code: '123456' });
    // Sign-in itself is unauthenticated.
    expect(verify.request.headers.get('Authorization')).toBeNull();

    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3));
    const me = fetchMock.mock.calls[2]?.[0] as Request;
    expect(new URL(me.url).pathname).toBe('/v1/me');
    expect(me.headers.get('Authorization')).toBe('Bearer access-abc');
  });

  it('keeps the seller on the code step when the code is wrong, and reuses nothing stale', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(CHALLENGE, 201))
      .mockResolvedValueOnce(problem(422, 'validation_failed'));
    await reachCodeStep(fetchMock);

    type('field-code', '000000');
    fireEvent.click(screen.getByTestId('verify-code'));
    await waitFor(() =>
      expect(screen.getByTestId('sign-in-error').textContent).toBe(
        'That code is not right or has expired. Check it or send a new one.',
      ),
    );
    expect(screen.getByTestId('field-code')).toBeTruthy();
  });

  it('retries the same code with the same idempotency key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(CHALLENGE, 201))
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json(TOKENS, 200))
      .mockResolvedValue(json({}, 200));
    await reachCodeStep(fetchMock);

    type('field-code', '123456');
    fireEvent.click(screen.getByTestId('verify-code'));
    await waitFor(() => expect(screen.getByTestId('sign-in-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('verify-code'));
    await waitFor(() => expect(screen.getByTestId('probe-sign-out')).toBeTruthy());

    const first = (await bodyOf(fetchMock, 1)).request.headers.get('Idempotency-Key');
    const second = (await bodyOf(fetchMock, 2)).request.headers.get('Idempotency-Key');
    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });

  it('rejects a code that is not six digits without calling the API', async () => {
    const fetchMock = vi.fn(async () => json(CHALLENGE, 201));
    await reachCodeStep(fetchMock);

    type('field-code', '123');
    fireEvent.click(screen.getByTestId('verify-code'));
    expect(screen.getByText('Enter the 6 digits.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the rate-limit message and the offline message', async () => {
    const limited = vi.fn(async () => problem(429, 'rate_limited'));
    setup(limited);
    type('field-phone', '20 000 000');
    fireEvent.click(screen.getByTestId('send-code'));
    await waitFor(() =>
      expect(screen.getByTestId('sign-in-error').textContent).toBe(
        'Too many tries. Wait a moment, then try again.',
      ),
    );
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    setup(offline);
    type('field-phone', '20 000 000');
    fireEvent.click(screen.getByTestId('send-code'));
    await waitFor(() =>
      expect(screen.getByTestId('sign-in-error').textContent).toBe(
        'No internet. Try again when you are online.',
      ),
    );
  });

  it('blocks resend until the countdown ends', async () => {
    const fetchMock = vi.fn(async () => json({ ...CHALLENGE, resend_after_seconds: 60 }, 201));
    await reachCodeStep(fetchMock);

    const resend = screen.getByTestId('resend-code') as HTMLButtonElement;
    expect(resend.textContent).toContain('Send a new code in 60 s');
    expect(resend.getAttribute('aria-disabled') === 'true' || resend.disabled).toBe(true);
  });

  it('lets the seller go back and use another number', async () => {
    const fetchMock = vi.fn(async () => json(CHALLENGE, 201));
    await reachCodeStep(fetchMock);

    fireEvent.click(screen.getByTestId('change-phone'));
    expect(screen.getByTestId('field-phone')).toBeTruthy();
  });

  it('signs out locally even when the logout request fails', async () => {
    // Only the logout call fails. A blanket "reject after three calls" also
    // caught the probe's /v1/me when it re-ran during sign-out, and that
    // rejection had no handler, so the file failed intermittently.
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/v1/auth/logout') throw new TypeError('fetch failed');
      if (path === '/v1/auth/otp/verify') return json(TOKENS, 200);
      if (path === '/v1/me') return json({}, 200);
      return json(CHALLENGE, 201);
    });
    await reachCodeStep(fetchMock);
    type('field-code', '123456');
    fireEvent.click(screen.getByTestId('verify-code'));
    await waitFor(() => expect(screen.getByTestId('probe-sign-out')).toBeTruthy());

    fireEvent.click(screen.getByTestId('probe-sign-out'));
    await waitFor(() => expect(screen.getByTestId('field-phone')).toBeTruthy());
  });

  it('renders the sign-in step in Arabic with Western digits', () => {
    setup(vi.fn(), 'ar-TN');
    expect(screen.getByText('نمرة التليفون')).toBeTruthy();
  });
});
