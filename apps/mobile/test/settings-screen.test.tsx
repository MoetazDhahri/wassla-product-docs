import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { SettingsScreen } from '../src/features/settings/SettingsScreen';
import { I18nProvider, useI18n } from '../src/i18n/I18nProvider';
import { LanguageSync } from '../src/i18n/LanguageSync';

afterEach(cleanup);

const PROFILE = {
  id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
  display_name: 'Hamdi',
  activity_type: 'clothing',
  governorate: 'Tunis',
  language: 'en',
  currency: 'EUR',
  kyc_level: 'L1',
  notification_preferences: { push: true, sms: true, email: false },
};

const LIMITS = {
  level: 'L1',
  per_order_minor: 30000,
  monthly_minor: 100000,
  used_this_month_minor: 8000,
  remaining_this_month_minor: 92000,
  currency: 'EUR',
  resets_at: '2027-01-01T00:00:00+01:00',
};

const TOKENS = {
  access_token: 'a',
  refresh_token: 'r'.repeat(20),
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: PROFILE.id,
    display_name: 'Hamdi',
    kyc_level: 'L1' as const,
    language: 'fr' as const,
  },
};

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

function CurrentLang() {
  const { lang } = useI18n();
  return <span data-testid="lang">{lang}</span>;
}

/** Routes /v1/me and /v1/limits to canned answers; `me` can be a function for PATCH. */
function api(options: {
  me?: () => Response;
  patch?: (body: Record<string, unknown>) => Response;
  limits?: () => Response;
}) {
  return vi.fn(async (input: Request) => {
    const path = new URL(input.url).pathname;
    if (path === '/v1/limits') return (options.limits ?? (() => json(LIMITS)))();
    if (input.method === 'PATCH') {
      return (options.patch ?? (() => json(PROFILE)))(await input.clone().json());
    }
    return (options.me ?? (() => json(PROFILE)))();
  });
}

function mount(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  const links = {
    onOpenProfile: vi.fn(),
    onOpenPayout: vi.fn(),
    onOpenVerification: vi.fn(),
    onOpenConsents: vi.fn(),
    onOpenSecurity: vi.fn(),
    onOpenHelp: vi.fn(),
    onOpenAbout: vi.fn(),
    onOpenNotifications: vi.fn(),
  };
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <CurrentLang />
          <SettingsScreen {...links} />
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
  return links;
}

async function ready(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  const view = mount(fetchMock, lang);
  await waitFor(() => expect(screen.getByTestId('profile-card')).toBeTruthy());
  await waitFor(() => expect(screen.getByTestId('limits-bar')).toBeTruthy());
  return view;
}

function patches(fetchMock: ReturnType<typeof vi.fn>) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === 'PATCH');
}

describe('SettingsScreen', () => {
  it('shows the profile, the verification level and the limits with what is used and left', async () => {
    const fetchMock = api({});
    await ready(fetchMock);

    expect((screen.getByTestId('field-display-name') as HTMLInputElement).value).toBe('Hamdi');
    const profile = screen.getByTestId('profile-card').textContent ?? '';
    expect(profile).toContain('clothing');
    expect(profile).toContain('Tunis');
    expect(screen.getByTestId('kyc-level').textContent).toContain('Level 1');

    const limits = screen.getByTestId('limits-card').textContent ?? '';
    expect(limits).toContain('€300.00');
    expect(limits).toContain('€1,000.00');
    expect(limits).toContain('€80.00');
    expect(limits).toContain('€920.00');
    // 2027-01-01 00:00 at +01:00 is the same day in Tunisia.
    expect(limits).toContain('1 Jan 2027');
    expect(screen.getByTestId('limits-raise')).toBeTruthy();
    expect(screen.getByTestId('limits-bar').getAttribute('aria-valuenow')).toBe('8000');
  });

  it('saves a new display name with only that field and an idempotency key', async () => {
    const fetchMock = api({ patch: () => json({ ...PROFILE, display_name: 'Hamdi B' }) });
    await ready(fetchMock);

    fireEvent.change(screen.getByTestId('field-display-name'), { target: { value: 'Hamdi B' } });
    fireEvent.click(screen.getByTestId('save-name'));

    await waitFor(() => expect(screen.getByTestId('settings-saved')).toBeTruthy());
    const [request] = patches(fetchMock);
    expect(await request?.clone().json()).toEqual({ display_name: 'Hamdi B' });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect((screen.getByTestId('field-display-name') as HTMLInputElement).value).toBe('Hamdi B');
  });

  it('does not save an empty name, and keeps the save button off while the name is unchanged', async () => {
    const fetchMock = api({});
    await ready(fetchMock);

    expect(screen.getByTestId('save-name').getAttribute('aria-disabled')).toBe('true');
    fireEvent.change(screen.getByTestId('field-display-name'), { target: { value: '  ' } });
    fireEvent.click(screen.getByTestId('save-name'));
    expect(screen.getByText('Enter a name.')).toBeTruthy();
    expect(patches(fetchMock)).toHaveLength(0);
  });

  it('turns a notification channel off and sends all three channels, as the contract replaces the object', async () => {
    const fetchMock = api({
      patch: (body) =>
        json({ ...PROFILE, notification_preferences: body['notification_preferences'] }),
    });
    await ready(fetchMock);

    expect(screen.getByTestId('toggle-sms').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('toggle-sms'));

    await waitFor(() =>
      expect(screen.getByTestId('toggle-sms').getAttribute('aria-checked')).toBe('false'),
    );
    expect(await patches(fetchMock)[0]?.clone().json()).toEqual({
      notification_preferences: { push: true, sms: false, email: false },
    });
  });

  it('leaves a switch where it was and says nothing was changed when saving fails', async () => {
    const fetchMock = api({ patch: () => problem(500, 'internal_error') });
    await ready(fetchMock);

    fireEvent.click(screen.getByTestId('toggle-email'));
    await waitFor(() =>
      expect(screen.getByTestId('settings-save-error').textContent).toBe(
        'We could not save. Nothing was changed. Try again.',
      ),
    );
    expect(screen.getByTestId('toggle-email').getAttribute('aria-checked')).toBe('false');
  });

  it('changes the language through the API and then switches the app', async () => {
    const fetchMock = api({ patch: () => json({ ...PROFILE, language: 'fr' }) });
    await ready(fetchMock);
    expect(screen.getByTestId('lang').textContent).toBe('en');

    fireEvent.click(screen.getByTestId('language-fr'));
    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('fr'));
    expect(await patches(fetchMock)[0]?.clone().json()).toEqual({ language: 'fr' });
    expect(screen.getByText('Votre profil')).toBeTruthy();
  });

  it('keeps the current language when the language change is not saved', async () => {
    const fetchMock = api({ patch: () => problem(500, 'internal_error') });
    await ready(fetchMock);

    fireEvent.click(screen.getByTestId('language-fr'));
    await waitFor(() => expect(screen.getByTestId('settings-save-error')).toBeTruthy());
    expect(screen.getByTestId('lang').textContent).toBe('en');
  });

  it('retries the same change with the same idempotency key', async () => {
    let calls = 0;
    const fetchMock = api({
      patch: () =>
        ++calls === 1
          ? problem(500, 'internal_error')
          : json({ ...PROFILE, notification_preferences: { push: true, sms: true, email: true } }),
    });
    await ready(fetchMock);

    fireEvent.click(screen.getByTestId('toggle-email'));
    await waitFor(() => expect(screen.getByTestId('settings-save-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('toggle-email'));
    await waitFor(() => expect(screen.getByTestId('settings-saved')).toBeTruthy());

    const [first, second] = patches(fetchMock);
    expect(first?.headers.get('Idempotency-Key')).toBeTruthy();
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('shows the profile even when the limits fail, and retries only the limits', async () => {
    let limitCalls = 0;
    const fetchMock = api({
      limits: () => (++limitCalls === 1 ? problem(500, 'internal_error') : json(LIMITS)),
    });
    mount(fetchMock);

    await waitFor(() => expect(screen.getByTestId('limits-error')).toBeTruthy());
    expect(screen.getByTestId('profile-card')).toBeTruthy();
    fireEvent.click(screen.getByTestId('retry-limits'));
    await waitFor(() => expect(screen.getByTestId('limits-bar')).toBeTruthy());
  });

  it('says what failed when the profile cannot load, and retries', async () => {
    let calls = 0;
    const fetchMock = api({
      me: () => (++calls === 1 ? problem(500, 'internal_error') : json(PROFILE)),
    });
    mount(fetchMock);

    await waitFor(() =>
      expect(screen.getByTestId('profile-error').textContent).toBe(
        'We could not load this. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-profile'));
    await waitFor(() => expect(screen.getByTestId('profile-card')).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(api({ me: () => problem(401, 'unauthenticated') }));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('signs out from settings', async () => {
    const fetchMock = vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/v1/auth/logout') return new Response(null, { status: 204 });
      return path === '/v1/limits' ? json(LIMITS) : json(PROFILE);
    });
    await ready(fetchMock);

    fireEvent.click(screen.getByTestId('sign-out-settings'));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('links to the account screens', async () => {
    const links = await ready(api({}));
    const rows: [string, keyof typeof links][] = [
      ['profile', 'onOpenProfile'],
      ['payout', 'onOpenPayout'],
      ['verification', 'onOpenVerification'],
      ['consents', 'onOpenConsents'],
      ['security', 'onOpenSecurity'],
      ['help', 'onOpenHelp'],
      ['about', 'onOpenAbout'],
      ['notifications', 'onOpenNotifications'],
    ];
    for (const [id, handler] of rows) {
      fireEvent.click(screen.getByTestId(`settings-link-${id}`));
      expect(links[handler]).toHaveBeenCalledTimes(1);
    }
  });

  it('shows a link row only when its destination is wired', async () => {
    render(
      <SessionProvider initial={TOKENS}>
        <Harness fetchMock={api({})}>
          <I18nProvider>
            <SettingsScreen onOpenHelp={vi.fn()} />
          </I18nProvider>
        </Harness>
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('profile-card')).toBeTruthy());
    expect(screen.getByTestId('settings-link-help')).toBeTruthy();
    expect(screen.queryByTestId('settings-link-security')).toBeNull();
  });

  it('renders in Arabic with Western digits', async () => {
    await ready(api({}), 'ar-TN');
    const limits = screen.getByTestId('limits-card').textContent ?? '';
    expect(limits).toMatch(/300[.,]00/);
    expect(limits).not.toMatch(/[٠-٩]/);
  });
});

describe('LanguageSync', () => {
  it('moves the app to the language the seller chose when they sign in', async () => {
    render(
      <SessionProvider initial={TOKENS}>
        <I18nProvider initialLang="en">
          <LanguageSync />
          <CurrentLang />
        </I18nProvider>
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('fr'));
  });

  it('leaves the language alone while nobody is signed in', () => {
    render(
      <SessionProvider>
        <I18nProvider initialLang="ar-TN">
          <LanguageSync />
          <CurrentLang />
        </I18nProvider>
      </SessionProvider>,
    );
    expect(screen.getByTestId('lang').textContent).toBe('ar-TN');
  });
});
