import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { editValuesFrom, validateEdit } from '../src/features/links/edit-validate';
import { LinkDetailScreen } from '../src/features/links/LinkDetailScreen';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

const LINK = {
  id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a301',
  slug: 'hamdi-shirt-80',
  title: 'Chemise coton',
  amount_minor: 7000,
  currency: 'EUR' as const,
  shipping_minor: 1050,
  quantity_available: 3,
  status: 'ACTIVE' as const,
  created_at: '2026-12-05T18:00:00Z',
  expires_at: '2026-12-12T18:00:00Z',
  share_url: 'https://wassla.example/p/hamdi-shirt-80',
};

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

function mount(
  fetchMock: ReturnType<typeof vi.fn>,
  onBack = vi.fn(),
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
  render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>
          <LinkDetailScreen linkId={LINK.id} onBack={onBack} />
        </I18nProvider>
      </Harness>
    </SessionProvider>,
  );
  return { onBack };
}

function type(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

async function sent(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const request = (fetchMock.mock.calls as unknown[][])[call]?.[0] as Request;
  const text = await request.clone().text();
  return { request, url: new URL(request.url), body: text ? JSON.parse(text) : undefined };
}

async function showLink(fetchMock: ReturnType<typeof vi.fn>) {
  mount(fetchMock);
  await waitFor(() => expect(screen.getByTestId('link-facts')).toBeTruthy());
}

describe('validateEdit', () => {
  it('sends only the fields that changed', () => {
    const values = { ...editValuesFrom(LINK), price: '75' };
    expect(validateEdit(LINK, values)).toEqual({ ok: true, body: { amount_minor: 7500 } });
  });

  it('starts the form from the link, with cents only when there are some', () => {
    expect(editValuesFrom(LINK)).toEqual({
      title: 'Chemise coton',
      price: '70',
      shipping: '10.50',
    });
  });

  it('reports nothing changed instead of sending an empty patch', () => {
    expect(validateEdit(LINK, editValuesFrom(LINK))).toEqual({
      ok: false,
      errors: {},
      nothingChanged: true,
    });
  });

  it('reports each broken field', () => {
    const result = validateEdit(LINK, { title: ' ', price: '0', shipping: 'x' });
    expect(result).toEqual({
      ok: false,
      nothingChanged: false,
      errors: { title: 'titleRequired', price: 'priceInvalid', shipping: 'shippingInvalid' },
    });
  });
});

describe('LinkDetailScreen', () => {
  it('loads the link by id and shows price, shipping, availability, expiry, status and share URL', async () => {
    const fetchMock = vi.fn(async () => json(LINK));
    await showLink(fetchMock);

    const { url, request } = await sent(fetchMock, 0);
    expect(url.pathname).toBe(`/v1/links/${LINK.id}`);
    expect(request.headers.get('Authorization')).toBe('Bearer a');
    const facts = screen.getByTestId('link-facts').textContent ?? '';
    expect(facts).toContain('€70.00');
    expect(facts).toContain('€10.50');
    expect(facts).toContain('3');
    expect(facts).toContain('12 Dec 2026');
    expect(screen.getByTestId('link-share-url').textContent).toBe(LINK.share_url);
    expect(screen.getByTestId('link-status').textContent).toContain('Active');
  });

  it('says the link could not be found on a 404', async () => {
    mount(vi.fn(async () => problem(404, 'not_found')));
    await waitFor(() =>
      expect(screen.getByTestId('link-error').textContent).toBe(
        'We could not find this link. Go back to your links.',
      ),
    );
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(vi.fn(async () => problem(401, 'unauthenticated')));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('edits through PATCH with only the changed field and an idempotency key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(LINK))
      .mockResolvedValueOnce(json({ ...LINK, amount_minor: 7500 }));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('edit-link'));
    expect((screen.getByTestId('edit-price') as HTMLInputElement).value).toBe('70');
    type('edit-price', '75');
    fireEvent.click(screen.getByTestId('save-link'));

    await waitFor(() => expect(screen.getByTestId('link-saved')).toBeTruthy());
    const { request, url, body } = await sent(fetchMock, 1);
    expect(request.method).toBe('PATCH');
    expect(url.pathname).toBe(`/v1/links/${LINK.id}`);
    expect(body).toEqual({ amount_minor: 7500 });
    expect(request.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId('link-facts').textContent).toContain('€75.00');
  });

  it('does not call the API for an invalid edit or when nothing changed', async () => {
    const fetchMock = vi.fn(async () => json(LINK));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('edit-link'));
    fireEvent.click(screen.getByTestId('save-link'));
    expect(screen.getByText('Change something first, then save.')).toBeTruthy();

    type('edit-price', 'abc');
    fireEvent.click(screen.getByTestId('save-link'));
    expect(screen.getByText('Enter a price like 70 or 70.50.')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('explains a locked link when a paid order exists, and keeps what the seller typed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(LINK))
      .mockResolvedValueOnce(problem(409, 'invalid_state_transition'));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('edit-link'));
    type('edit-price', '75');
    fireEvent.click(screen.getByTestId('save-link'));

    await waitFor(() =>
      expect(screen.getByTestId('link-action-error').textContent).toContain('paid order'),
    );
    expect((screen.getByTestId('edit-price') as HTMLInputElement).value).toBe('75');
  });

  it('retries the same edit with the same idempotency key', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(LINK))
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json({ ...LINK, amount_minor: 7500 }));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('edit-link'));
    type('edit-price', '75');
    fireEvent.click(screen.getByTestId('save-link'));
    await waitFor(() =>
      expect(screen.getByTestId('link-action-error').textContent).toBe(
        'We could not save your changes. Nothing was changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('save-link'));
    await waitFor(() => expect(screen.getByTestId('link-saved')).toBeTruthy());

    const first = (await sent(fetchMock, 1)).request.headers.get('Idempotency-Key');
    const second = (await sent(fetchMock, 2)).request.headers.get('Idempotency-Key');
    expect(second).toBe(first);
  });

  it('asks before disabling, names the link, and does nothing until confirmed', async () => {
    const fetchMock = vi.fn(async () => json(LINK));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('disable-link'));
    const confirm = screen.getByTestId('disable-confirm').textContent ?? '';
    expect(confirm).toContain('Chemise coton');
    expect(confirm).toContain('Orders already paid are not affected.');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('keep-link'));
    expect(screen.queryByTestId('disable-confirm')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('disables through POST once confirmed, then hides edit and disable', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(LINK))
      .mockResolvedValueOnce(json({ ...LINK, status: 'DISABLED' }));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('disable-link'));
    fireEvent.click(screen.getByTestId('confirm-disable'));

    await waitFor(() => expect(screen.getByTestId('link-disabled-note')).toBeTruthy());
    const { request, url } = await sent(fetchMock, 1);
    expect(request.method).toBe('POST');
    expect(url.pathname).toBe(`/v1/links/${LINK.id}/disable`);
    expect(request.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId('link-status').textContent).toContain('Disabled');
    expect(screen.queryByTestId('edit-link')).toBeNull();
    expect(screen.queryByTestId('disable-link')).toBeNull();
  });

  it('says the link is still active when disabling fails, and stays on the confirmation', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json(LINK))
      .mockRejectedValueOnce(new TypeError('fetch failed'));
    await showLink(fetchMock);

    fireEvent.click(screen.getByTestId('disable-link'));
    fireEvent.click(screen.getByTestId('confirm-disable'));

    await waitFor(() =>
      expect(screen.getByTestId('link-action-error').textContent).toBe(
        'No internet. The link is still active. Try again when you are online.',
      ),
    );
    expect(screen.getByTestId('confirm-disable')).toBeTruthy();
  });

  it('offers no edit or disable for a link that is already expired', async () => {
    await showLink(vi.fn(async () => json({ ...LINK, status: 'EXPIRED' })));
    expect(screen.queryByTestId('edit-link')).toBeNull();
    expect(screen.queryByTestId('disable-link')).toBeNull();
  });

  it('goes back to the list', async () => {
    const fetchMock = vi.fn(async () => json(LINK));
    const { onBack } = mount(fetchMock);
    await waitFor(() => expect(screen.getByTestId('link-facts')).toBeTruthy());
    fireEvent.click(screen.getByTestId('back-to-links-list'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('offers copy, WhatsApp, native share and a QR for the link', async () => {
    await showLink(vi.fn(async () => json(LINK)));
    await waitFor(() => expect(screen.getByTestId('link-facts')).toBeTruthy());
    expect(screen.getByTestId('share-copy')).toBeTruthy();
    expect(screen.getByTestId('share-whatsapp')).toBeTruthy();
    expect(screen.getByTestId('share-more')).toBeTruthy();
    expect(screen.getByTestId('share-qr')).toBeTruthy();
    expect(screen.getByTestId('link-share-url').textContent).toContain(LINK.share_url);
  });

  it('renders in Arabic with Western digits', async () => {
    mount(
      vi.fn(async () => json(LINK)),
      vi.fn(),
      'ar-TN',
    );
    await waitFor(() => expect(screen.getByTestId('link-facts')).toBeTruthy());
    const facts = screen.getByTestId('link-facts').textContent ?? '';
    expect(facts).toMatch(/70[.,]00/);
    expect(facts).not.toMatch(/[٠-٩]/);
    expect(screen.getByTestId('edit-link').textContent).toBe('بدّل الرابط');

    // The URL stays left-to-right inside the Arabic page.
    const url = screen.getByTestId('link-share-url');
    expect(url.style.direction).toBe('ltr');
    expect(url.style.unicodeBidi).toBe('isolate');
  });
});
