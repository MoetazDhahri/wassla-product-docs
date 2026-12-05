import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsentsScreen } from '../src/features/consents/ConsentsScreen';
import { ShareScreen } from '../src/features/consents/ShareScreen';
import {
  PASSPORT_NOT_READY,
  PASSPORT_READY,
  calls,
  json,
  mountScreen,
  problem,
  type Lang,
} from './passport-helpers';

afterEach(cleanup);

const NOW = new Date('2026-12-05T12:00:00Z');
const PARTNER = { id: '018f1a00-0000-7000-8000-000000000841', name: 'Banque Exemple' };
const CHALLENGE = {
  challenge_id: '018f1a00-0000-7000-8000-000000000001',
  methods: ['otp'],
  otp_destination_masked: '+216 ** *** 421',
  expires_at: '2026-12-05T12:05:00Z',
};
const GRANT = {
  grant: 'sg_test_grant',
  purpose: 'assistant_confirm',
  expires_at: '2026-12-05T12:05:00Z',
};
const CONSENT = {
  id: '018f1a00-0000-7000-8000-000000000851',
  partner_id: PARTNER.id,
  partner_name: PARTNER.name,
  fields: ['PASSPORT', 'SCORES'],
  state: 'ACTIVE',
  granted_at: '2026-12-05T12:00:00Z',
  expires_at: '2027-03-05T12:00:00Z',
  revoked_at: null,
};

function consentFor(overrides: Record<string, unknown>) {
  return { ...CONSENT, ...overrides };
}

describe('ShareScreen (SC-41)', () => {
  interface Options {
    passport?: () => Response;
    partners?: () => Response;
    challenge?: () => Response;
    verify?: () => Response;
    create?: (n: number) => Response;
  }

  function api(options: Options) {
    let creates = 0;
    return vi.fn(async (input: Request) => {
      const path = new URL(input.url).pathname;
      if (path === '/v1/passport') return (options.passport ?? (() => json(PASSPORT_READY)))();
      if (path === '/v1/consents/partners') {
        return (options.partners ?? (() => json({ items: [PARTNER] })))();
      }
      if (path === '/v1/auth/step-up/challenge') {
        return (options.challenge ?? (() => json(CHALLENGE, 201)))();
      }
      if (path === '/v1/auth/step-up/verify') return (options.verify ?? (() => json(GRANT)))();
      creates += 1;
      return (options.create ?? (() => json(CONSENT, 201)))(creates);
    });
  }

  function mount(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
    const handlers = { onBack: vi.fn(), onOpenPassport: vi.fn(), onOpenConsents: vi.fn() };
    mountScreen(fetchMock, <ShareScreen {...handlers} now={() => NOW} />, lang);
    return handlers;
  }

  async function ready(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
    const handlers = mount(fetchMock, lang);
    await waitFor(() => expect(screen.getByTestId('share-file')).toBeTruthy());
    return handlers;
  }

  async function chooseAndShare() {
    fireEvent.click(screen.getByTestId(`partner-${PARTNER.id}`));
    fireEvent.click(screen.getByTestId('field-PASSPORT'));
    fireEvent.click(screen.getByTestId('field-SCORES'));
    fireEvent.click(screen.getByTestId('share-file'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
  }

  it('lists partners, fields (none ticked), durations, the end date and the withdrawal note', async () => {
    await ready(api({}));

    expect(screen.getByTestId(`partner-${PARTNER.id}`).textContent).toContain('Banque Exemple');
    expect(screen.getByTestId('field-PASSPORT').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByTestId('field-SCORES').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByTestId('share-summary').textContent).toContain('Nothing is selected yet.');
    expect(screen.getByTestId('share-withdraw').textContent).toBe('You can withdraw at any time.');
    // 30 days from 5 Dec 2026 is 4 Jan 2027.
    expect(screen.getByTestId('share-until').textContent).toContain('4 Jan 2027');
    fireEvent.click(screen.getByTestId('duration-90'));
    expect(screen.getByTestId('share-until').textContent).toContain('5 Mar 2027');

    fireEvent.click(screen.getByTestId('field-SCORES'));
    expect(screen.getByTestId('summary-SCORES')).toBeTruthy();
    expect(screen.getByTestId('share-disclaimer').textContent).toBe(
      'Readiness indicator, not a financing decision.',
    );
  });

  it('asks for a partner and a field, and clears each message as soon as it is fixed', async () => {
    const fetchMock = api({});
    await ready(fetchMock);

    fireEvent.click(screen.getByTestId('share-file'));
    expect(screen.getByTestId('partner-error').textContent).toBe('Choose a partner.');
    expect(screen.getByTestId('fields-error').textContent).toContain('at least one');

    fireEvent.click(screen.getByTestId(`partner-${PARTNER.id}`));
    expect(screen.queryByTestId('partner-error')).toBeNull();
    fireEvent.click(screen.getByTestId('field-PASSPORT'));
    expect(screen.queryByTestId('fields-error')).toBeNull();

    // Nothing was sent: no challenge, no consent.
    const posts = (await calls(fetchMock)).filter((call) => call.method === 'POST');
    expect(posts).toHaveLength(0);
  });

  it('confirms with a code, then shares with the step-up grant and an Idempotency-Key', async () => {
    const fetchMock = api({});
    const handlers = await ready(fetchMock);
    await chooseAndShare();
    expect(screen.getByTestId('step-up').textContent).toContain('+216 ** *** 421');

    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));
    await waitFor(() => expect(screen.getByTestId('share-done')).toBeTruthy());
    expect(screen.getByTestId('share-done').textContent).toContain('Banque Exemple');

    const all = await calls(fetchMock);
    const challenge = all.find((call) => call.path === '/v1/auth/step-up/challenge');
    expect(challenge?.body).toEqual({ purpose: 'assistant_confirm' });
    expect(challenge?.headers.get('Idempotency-Key')).toBeTruthy();
    const verify = all.find((call) => call.path === '/v1/auth/step-up/verify');
    expect(verify?.body).toEqual({
      challenge_id: CHALLENGE.challenge_id,
      method: 'otp',
      proof: '482913',
    });
    const create = all.find((call) => call.path === '/v1/consents' && call.method === 'POST');
    expect(create?.body).toEqual({
      partner_id: PARTNER.id,
      fields: ['PASSPORT', 'SCORES'],
      duration_days: '30',
    });
    expect(create?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(create?.headers.get('Idempotency-Key')).toBeTruthy();
    expect(create?.headers.get('Accept-Language')).toBe('en');

    fireEvent.click(screen.getByTestId('open-consents-after-share'));
    expect(handlers.onOpenConsents).toHaveBeenCalled();
  });

  it('rejects a wrong code in words and sends nothing', async () => {
    const fetchMock = api({ verify: () => problem(422, 'otp_invalid') });
    await ready(fetchMock);
    await chooseAndShare();

    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));
    expect(screen.getByText('Enter the 6 digits.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '123456' } });
    expect(screen.queryByText('Enter the 6 digits.')).toBeNull();

    fireEvent.click(screen.getByTestId('step-up-verify'));
    await waitFor(() =>
      expect(screen.getByText(/That code is not right or has expired/)).toBeTruthy(),
    );
    const all = await calls(fetchMock);
    expect(all.some((call) => call.path === '/v1/consents' && call.method === 'POST')).toBe(false);
  });

  it('reuses the Idempotency-Key and the grant when the same share is retried', async () => {
    const fetchMock = api({
      create: (n) => (n === 1 ? problem(500, 'internal_error') : json(CONSENT, 201)),
    });
    await ready(fetchMock);
    await chooseAndShare();
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));
    await waitFor(() => expect(screen.getByTestId('share-error')).toBeTruthy());
    expect(screen.getByTestId('share-error').textContent).toContain('Nothing was shared');

    fireEvent.click(screen.getByTestId('share-file'));
    await waitFor(() => expect(screen.getByTestId('share-done')).toBeTruthy());

    const creates = (await calls(fetchMock)).filter(
      (call) => call.path === '/v1/consents' && call.method === 'POST',
    );
    expect(creates).toHaveLength(2);
    expect(creates[1]?.headers.get('Idempotency-Key')).toBe(
      creates[0]?.headers.get('Idempotency-Key'),
    );
    expect(creates[1]?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    // One challenge only: the second try did not ask for another code.
    const challenges = (await calls(fetchMock)).filter(
      (call) => call.path === '/v1/auth/step-up/challenge',
    );
    expect(challenges).toHaveLength(1);
  });

  it('asks for a new code when the server says the grant is stale', async () => {
    const fetchMock = api({
      create: (n) => (n === 1 ? problem(401, 'step_up_required') : json(CONSENT, 201)),
    });
    await ready(fetchMock);
    await chooseAndShare();
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));

    await waitFor(() => expect(screen.getByTestId('share-error')).toBeTruthy());
    expect(screen.getByTestId('share-error').textContent).toContain('confirmation expired');
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
  });

  it('says the partner is not answering and that nothing was shared', async () => {
    await ready(api({ create: () => problem(503, 'partner_unavailable') }));
    await chooseAndShare();
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-verify'));
    await waitFor(() => expect(screen.getByTestId('share-error')).toBeTruthy());
    expect(screen.getByTestId('share-error').textContent).toContain('partner is not answering');
  });

  it('stops with a clear message when only a fingerprint or face is offered', async () => {
    await ready(api({ challenge: () => json({ ...CHALLENGE, methods: ['biometric'] }, 201) }));
    fireEvent.click(screen.getByTestId(`partner-${PARTNER.id}`));
    fireEvent.click(screen.getByTestId('field-PASSPORT'));
    fireEvent.click(screen.getByTestId('share-file'));
    await waitFor(() => expect(screen.getByTestId('step-up-error')).toBeTruthy());
    expect(screen.getByTestId('step-up-error').textContent).toContain('Nothing was shared');
  });

  it('"Do not share" leaves without sending anything', async () => {
    const fetchMock = api({});
    const handlers = await ready(fetchMock);
    fireEvent.click(screen.getByTestId('do-not-share'));
    expect(handlers.onBack).toHaveBeenCalled();
    expect((await calls(fetchMock)).filter((call) => call.method === 'POST')).toHaveLength(0);
  });

  it('blocks sharing and points to the Passport when none was generated', async () => {
    const fetchMock = api({
      passport: () => json({ ...PASSPORT_NOT_READY, last_export_at: null }),
    });
    const handlers = mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('share-no-passport')).toBeTruthy());
    expect(screen.queryByTestId('share-file')).toBeNull();
    fireEvent.click(screen.getByTestId('open-passport'));
    expect(handlers.onOpenPassport).toHaveBeenCalled();
  });

  it('shows a message when no partner is available', async () => {
    await ready(api({ partners: () => json({ items: [] }) }));
    expect(screen.getByTestId('partners-empty').textContent).toContain('No partner is available');
  });

  it('shows error with retry and offline copy when partners cannot load', async () => {
    let fail = true;
    const inner = api({});
    const fetchMock = vi.fn(async (input: Request) => {
      if (fail && new URL(input.url).pathname === '/v1/consents/partners') {
        throw new TypeError('network');
      }
      return inner(input);
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('partners-error')).toBeTruthy());
    expect(screen.getByTestId('partners-error').textContent).toContain('No internet');
    fail = false;
    fireEvent.click(screen.getByTestId('partners-retry'));
    await waitFor(() => expect(screen.getByTestId('share-file')).toBeTruthy());
  });

  it('renders in French and darija, right to left in darija', async () => {
    await ready(api({}), 'fr');
    expect(screen.getByTestId('share-file').textContent).toBe('Partager mon dossier');
    expect(screen.getByTestId('do-not-share').textContent).toBe('Ne pas partager');
    expect(screen.getByTestId('share-withdraw').textContent).toContain('retirer');
    cleanup();

    await ready(api({}), 'ar-TN');
    expect(screen.getByTestId('share-file').textContent).toBe('شارك الملف متاعي');
    expect(screen.getByTestId('do-not-share').textContent).toBe('ما نشاركش');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId(`partner-${PARTNER.id}`).getAttribute('role')).toBe('radio');
  });
});

describe('ConsentsScreen (SC-42)', () => {
  const expiring = consentFor({
    id: 'c-expiring',
    partner_name: 'Banque Bientot',
    expires_at: '2026-12-08T12:00:00Z',
  });
  const later = consentFor({ id: 'c-later', partner_name: 'Banque Plus Tard' });
  const stopped = consentFor({
    id: 'c-stopped',
    partner_name: 'Banque Arretee',
    state: 'REVOKED',
    revoked_at: '2026-11-20T09:00:00Z',
  });
  const ended = consentFor({
    id: 'c-ended',
    partner_name: 'Banque Finie',
    state: 'EXPIRED',
    expires_at: '2026-11-01T09:00:00Z',
  });

  const KNOWN = [expiring, later, stopped, ended];
  const revoked = (id: string) =>
    consentFor({
      ...(KNOWN.find((item) => item.id === id) ?? {}),
      state: 'REVOKED',
      revoked_at: '2026-12-05T12:01:00Z',
    });

  function api(options: {
    list?: (url: URL) => Response;
    del?: (id: string, n: number) => Response;
  }) {
    let deletes = 0;
    return vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      if (input.method === 'DELETE') {
        deletes += 1;
        return (options.del ?? ((id) => json(revoked(id))))(
          url.pathname.split('/').pop() ?? '',
          deletes,
        );
      }
      return (
        options.list ??
        (() => json({ items: [expiring, later, stopped, ended], next_cursor: null }))
      )(url);
    });
  }

  function mount(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
    const handlers = { onOpenPassport: vi.fn(), onNew: vi.fn() };
    mountScreen(fetchMock, <ConsentsScreen {...handlers} now={() => NOW} />, lang);
    return handlers;
  }

  it('groups active and past shares, with fields, dates, and the expiring one highlighted', async () => {
    mount(api({}));
    await waitFor(() => expect(screen.getByTestId('consents-active')).toBeTruthy());

    const active = screen.getByTestId('consents-active').textContent ?? '';
    expect(active).toContain('Banque Bientot');
    expect(active).toContain('Banque Plus Tard');
    expect(active).toContain('Passport (PDF), My scores');
    const soon = screen.getByTestId('expiring-c-expiring').textContent ?? '';
    expect(soon).toContain('Ends in 3 days');
    expect(screen.queryByTestId('expiring-c-later')).toBeNull();
    expect(screen.getByTestId('state-c-later').textContent).toContain('Active');

    const past = screen.getByTestId('consents-past').textContent ?? '';
    expect(past).toContain('Banque Arretee');
    expect(past).toContain('Stopped on 20 Nov 2026');
    expect(past).toContain('Banque Finie');
    expect(past).toContain('Ended on 1 Nov 2026');
    // Past shares cannot be stopped again.
    expect(screen.queryByTestId('stop-c-stopped')).toBeNull();
    expect(screen.queryByTestId('stop-c-ended')).toBeNull();
  });

  it('shows the empty state with its sentence and a way to the Passport', async () => {
    const handlers = mount(api({ list: () => json({ items: [], next_cursor: null }) }));
    await waitFor(() => expect(screen.getByTestId('consents-empty')).toBeTruthy());
    expect(screen.getByTestId('consents-empty').textContent).toContain(
      'You have not shared your file with anyone.',
    );
    fireEvent.click(screen.getByTestId('empty-open-passport'));
    expect(handlers.onOpenPassport).toHaveBeenCalled();
  });

  it('asks with the partner named, then stops sharing with an Idempotency-Key', async () => {
    const fetchMock = api({});
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());

    fireEvent.click(screen.getByTestId('stop-c-later'));
    const dialog = screen.getByTestId('stop-confirm').textContent ?? '';
    expect(dialog).toContain('Stop sharing your file with Banque Plus Tard?');
    expect(dialog).toContain('Banque Plus Tard will lose access now.');
    expect(screen.getByTestId('keep-sharing').textContent).toBe('Keep sharing');
    // Asking sent nothing yet.
    expect((await calls(fetchMock)).filter((call) => call.method === 'DELETE')).toHaveLength(0);

    fireEvent.click(screen.getByTestId('confirm-stop'));
    await waitFor(() => expect(screen.getByTestId('consents-notice')).toBeTruthy());
    expect(screen.getByTestId('consents-notice').textContent).toContain(
      'Sharing with Banque Plus Tard stopped.',
    );
    const deletes = (await calls(fetchMock)).filter((call) => call.method === 'DELETE');
    expect(deletes).toHaveLength(1);
    expect(deletes[0]?.path).toBe('/v1/consents/c-later');
    expect(deletes[0]?.headers.get('Idempotency-Key')).toBeTruthy();
    // The row moved to the past list.
    expect(screen.getByTestId('consents-past').textContent).toContain('Banque Plus Tard');
    expect(screen.queryByTestId('stop-c-later')).toBeNull();
  });

  it('"Keep sharing" closes the question and sends nothing', async () => {
    const fetchMock = api({});
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());
    fireEvent.click(screen.getByTestId('stop-c-later'));
    fireEvent.click(screen.getByTestId('keep-sharing'));
    expect(screen.queryByTestId('stop-confirm')).toBeNull();
    expect((await calls(fetchMock)).filter((call) => call.method === 'DELETE')).toHaveLength(0);
  });

  it('keeps the share and the question on failure, and reuses the key on retry', async () => {
    const fetchMock = api({
      del: (id, n) => (n === 1 ? problem(500, 'internal_error') : json(revoked(id))),
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());
    fireEvent.click(screen.getByTestId('stop-c-later'));
    fireEvent.click(screen.getByTestId('confirm-stop'));
    await waitFor(() => expect(screen.getByTestId('stop-error')).toBeTruthy());
    expect(screen.getByTestId('stop-error').textContent).toContain('still shared');

    fireEvent.click(screen.getByTestId('confirm-stop'));
    await waitFor(() => expect(screen.getByTestId('consents-notice')).toBeTruthy());
    const deletes = (await calls(fetchMock)).filter((call) => call.method === 'DELETE');
    expect(deletes).toHaveLength(2);
    expect(deletes[1]?.headers.get('Idempotency-Key')).toBe(
      deletes[0]?.headers.get('Idempotency-Key'),
    );
  });

  it('refreshes the list when the sharing had already ended (409)', async () => {
    let lists = 0;
    const fetchMock = api({
      list: () => {
        lists += 1;
        return json({
          items: lists === 1 ? [later] : [{ ...later, state: 'EXPIRED' }],
          next_cursor: null,
        });
      },
      del: () => problem(409, 'consent_not_active'),
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());
    fireEvent.click(screen.getByTestId('stop-c-later'));
    fireEvent.click(screen.getByTestId('confirm-stop'));
    await waitFor(() => expect(screen.getByTestId('consents-notice')).toBeTruthy());
    expect(screen.getByTestId('consents-notice').textContent).toContain('already ended');
    await waitFor(() => expect(screen.getByTestId('consents-past')).toBeTruthy());
  });

  it('loads more pages with the cursor', async () => {
    const fetchMock = api({
      list: (url) =>
        url.searchParams.get('cursor')
          ? json({ items: [ended], next_cursor: null })
          : json({ items: [later], next_cursor: 'next-1' }),
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('more-consents')).toBeTruthy());
    fireEvent.click(screen.getByTestId('more-consents'));
    await waitFor(() => expect(screen.getByTestId('consents-past')).toBeTruthy());
    expect(screen.queryByTestId('more-consents')).toBeNull();
  });

  it('shows error with retry, offline copy, and French and darija text', async () => {
    let fail = true;
    const inner = api({});
    const fetchMock = vi.fn(async (input: Request) => {
      if (fail) throw new TypeError('network');
      return inner(input);
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('consents-error')).toBeTruthy());
    expect(screen.getByTestId('consents-error').textContent).toContain('No internet');
    fail = false;
    fireEvent.click(screen.getByTestId('consents-retry'));
    await waitFor(() => expect(screen.getByTestId('consents-active')).toBeTruthy());
    cleanup();

    mount(api({}), 'fr');
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());
    expect(screen.getByTestId('stop-c-later').textContent).toBe('Arrêter le partage');
    expect(screen.getByTestId('expiring-c-expiring').textContent).toContain('3 jours');
    cleanup();

    mount(api({}), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('stop-c-later')).toBeTruthy());
    expect(screen.getByTestId('stop-c-later').textContent).toBe('وقّف المشاركة');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
