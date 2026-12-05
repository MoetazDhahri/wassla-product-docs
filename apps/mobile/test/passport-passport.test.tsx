import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PassportScreen } from '../src/features/passport/PassportScreen';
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

const EXPORT = {
  id: '018f1a00-0000-7000-8000-000000000861',
  url: 'https://files.wassla.example/passport/861.pdf?sig=abc',
  generated_at: '2026-12-05T19:40:00Z',
  expires_at: '2026-12-05T20:40:00Z',
};
const NOW = new Date('2026-12-05T19:50:00Z');

function api(options: { status?: () => Response; create?: () => Response }) {
  return vi.fn(async (input: Request) => {
    if (input.method === 'POST') return (options.create ?? (() => json(EXPORT, 201)))();
    return (options.status ?? (() => json(PASSPORT_READY)))();
  });
}

function mount(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en', extra = {}) {
  const onShare = vi.fn();
  const openUrl = vi.fn(async () => undefined);
  mountScreen(
    fetchMock,
    <PassportScreen
      onShare={onShare}
      onOpenConsents={vi.fn()}
      openUrl={openUrl}
      now={() => NOW}
      {...extra}
    />,
    lang,
  );
  return { onShare, openUrl };
}

const disabled = (id: string) => screen.getByTestId(id).getAttribute('aria-disabled') === 'true';

describe('PassportScreen', () => {
  it('shows the readiness, the nine fields, the fixed sentence and a QR placeholder', async () => {
    mount(api({}));
    await waitFor(() => expect(screen.getByTestId('passport-readiness')).toBeTruthy());

    expect(screen.getByTestId('readiness-bar').getAttribute('aria-valuenow')).toBe('100');
    expect(screen.getByText('14 of 8 weeks of activity')).toBeTruthy();
    expect(screen.getByText('54 of 30 transactions')).toBeTruthy();
    expect(screen.getByTestId('passport-ready')).toBeTruthy();
    for (let n = 1; n <= 9; n += 1) expect(screen.getByTestId(`passport-field-${n}`)).toBeTruthy();
    expect(screen.getByTestId('passport-statement').textContent).toBe(
      'Document issued by Wassla from the seller’s own data; not an official document.',
    );
    expect(screen.getByTestId('passport-qr')).toBeTruthy();
    expect(screen.getByTestId('passport-generated-text').textContent).toContain('1 Dec 2026');
  });

  it('shows what is missing and blocks generating when there is not enough data', async () => {
    mount(api({ status: () => json(PASSPORT_NOT_READY) }));
    await waitFor(() => expect(screen.getByTestId('passport-missing')).toBeTruthy());

    expect(screen.getByTestId('passport-missing-weeks').textContent).toContain('3 more weeks');
    expect(screen.getByTestId('passport-missing-transactions').textContent).toContain(
      '9 more transactions',
    );
    expect(disabled('generate-passport')).toBe(true);
    expect(disabled('share-passport')).toBe(true);
    expect(screen.getByTestId('passport-generated-text').textContent).toContain('not generated');
  });

  it('offers Update Passport when the last one is more than 90 days old', async () => {
    mount(
      api({ status: () => json({ ...PASSPORT_READY, last_export_at: '2026-08-01T10:00:00Z' }) }),
    );
    await waitFor(() => expect(screen.getByTestId('passport-outdated')).toBeTruthy());
    expect(screen.getByTestId('generate-passport').textContent).toContain('Update Passport');
  });

  it('generates with an Idempotency-Key, reuses it on retry, then offers the PDF', async () => {
    let attempts = 0;
    const fetchMock = api({
      create: () => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal_error') : json(EXPORT, 201);
      },
    });
    const { openUrl } = mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('generate-passport')).toBeTruthy());
    expect(disabled('download-passport')).toBe(true);

    fireEvent.click(screen.getByTestId('generate-passport'));
    await waitFor(() => expect(screen.getByTestId('passport-action-error')).toBeTruthy());
    expect(screen.getByTestId('passport-action-error').textContent).toContain('Nothing was shared');

    fireEvent.click(screen.getByTestId('generate-passport'));
    await waitFor(() => expect(screen.getByTestId('passport-link-until')).toBeTruthy());

    const posts = (await calls(fetchMock)).filter((call) => call.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[0]?.path).toBe('/v1/passport/exports');
    const first = posts[0]?.headers.get('Idempotency-Key');
    expect(first).toBeTruthy();
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(first);
    expect(posts[0]?.headers.get('Accept-Language')).toBe('en');

    expect(disabled('download-passport')).toBe(false);
    fireEvent.click(screen.getByTestId('download-passport'));
    await waitFor(() => expect(openUrl).toHaveBeenCalledWith(EXPORT.url));
  });

  it('says why when the server refuses with passport_not_ready', async () => {
    mount(api({ create: () => problem(422, 'passport_not_ready') }));
    await waitFor(() => expect(screen.getByTestId('generate-passport')).toBeTruthy());
    fireEvent.click(screen.getByTestId('generate-passport'));
    await waitFor(() =>
      expect(screen.getByTestId('passport-action-error').textContent).toContain(
        'cannot be created yet',
      ),
    );
  });

  it('opens the partner share screen once a Passport exists', async () => {
    const { onShare } = mount(api({}));
    await waitFor(() => expect(screen.getByTestId('share-passport')).toBeTruthy());
    fireEvent.click(screen.getByTestId('share-passport'));
    expect(onShare).toHaveBeenCalled();
  });

  it('shows an error with retry, and an offline message when the request throws', async () => {
    let fail = true;
    const fetchMock = vi.fn(async () => {
      if (fail) throw new TypeError('network');
      return json(PASSPORT_READY);
    });
    mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('passport-error')).toBeTruthy());
    expect(screen.getByTestId('passport-error').textContent).toContain('No internet');
    fail = false;
    fireEvent.click(screen.getByTestId('passport-retry'));
    await waitFor(() => expect(screen.getByTestId('passport-readiness')).toBeTruthy());
  });

  it('shows a server error without leaving a spinner', async () => {
    mount(api({ status: () => problem(500, 'internal_error') }));
    await waitFor(() => expect(screen.getByTestId('passport-error')).toBeTruthy());
    expect(screen.queryByTestId('passport-loading')).toBeNull();
  });

  it('renders in French and in darija', async () => {
    mount(api({}), 'fr');
    await waitFor(() => expect(screen.getByTestId('generate-passport')).toBeTruthy());
    expect(screen.getByTestId('generate-passport').textContent).toBe('Générer le Passport');
    expect(screen.getByTestId('passport-statement').textContent).toContain(
      'pas un document officiel',
    );
    cleanup();

    mount(api({}), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('generate-passport')).toBeTruthy());
    expect(screen.getByTestId('generate-passport').textContent).toBe('اعمل الـ Passport');
    expect(screen.getByTestId('passport-statement').textContent).toContain('موش وثيقة رسمية');
  });

  it('lays out right to left in darija and names the bar and the buttons for screen readers', async () => {
    mount(api({}), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('readiness-bar')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('readiness-bar').getAttribute('aria-label')).toContain('100');
    expect(screen.getByTestId('share-passport').getAttribute('aria-label')).toBe('شارك مع شريك');
  });
});
