import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { CreateLinkScreen } from '../src/features/create-link/CreateLinkScreen';

afterEach(cleanup);

const LINK = {
  id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a301',
  slug: 'chemise-coton',
  title: 'Chemise coton',
  amount_minor: 7000,
  currency: 'EUR',
  shipping_minor: 1000,
  quantity_available: 1,
  status: 'ACTIVE',
  created_at: '2026-12-05T18:00:00Z',
  expires_at: '2026-12-12T18:00:00Z',
  share_url: 'https://wassla.example/p/chemise-coton',
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function problem(status: number, code: string) {
  return json(
    {
      type: 'https://wassla.example/problems/' + code,
      code,
      status,
      message_key: `error.${code}`,
      trace_id: 't-1',
    },
    status,
  );
}

function setup(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: 'test-token',
    fetch: fetchMock as unknown as typeof fetch,
  });
  render(
    <SessionProvider>
      <ApiProvider client={client}>
        <I18nProvider initialLang={lang}>
          <CreateLinkScreen />
        </I18nProvider>
      </ApiProvider>
    </SessionProvider>,
  );
}

function type(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function fillValidForm() {
  type('field-title', 'Chemise coton');
  type('field-price', '70');
  type('field-shipping', '10');
}

async function sentRequest(fetchMock: ReturnType<typeof vi.fn>, call = 0) {
  const request = fetchMock.mock.calls[call]?.[0] as Request;
  return { request, body: (await request.clone().json()) as Record<string, unknown> };
}

describe('CreateLinkScreen', () => {
  it('shows what the buyer pays, the fee and what the seller receives, from the domain package', () => {
    setup(vi.fn());
    fillValidForm();

    const preview = screen.getByTestId('amounts-preview').textContent ?? '';
    expect(preview).toContain('€80.00'); // 70 + 10 shipping
    expect(preview).toContain('Fee (4%)');
    expect(preview).toContain('€3.20');
    expect(preview).toContain('€76.80');
  });

  it('creates the link with integer minor units, an idempotency key and the language header', async () => {
    const fetchMock = vi.fn(async () => json(LINK, 201));
    setup(fetchMock);
    fillValidForm();
    fireEvent.click(screen.getByTestId('create-link'));

    await waitFor(() => expect(screen.getByText('Link ready')).toBeTruthy());
    expect(screen.getByTestId('link-share-url').textContent).toBe(LINK.share_url);
    expect(screen.getByTestId('share-qr')).toBeTruthy();

    const { request, body } = await sentRequest(fetchMock);
    expect(request.method).toBe('POST');
    expect(new URL(request.url).pathname).toBe('/v1/links');
    expect(request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(request.headers.get('Accept-Language')).toBe('en');
    expect(request.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(body).toEqual({
      title: 'Chemise coton',
      amount_minor: 7000,
      currency: 'EUR',
      shipping_minor: 1000,
      quantity: 1,
    });
  });

  it('does not call the API while a field is invalid, and says why', () => {
    const fetchMock = vi.fn();
    setup(fetchMock);
    fireEvent.click(screen.getByTestId('create-link'));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a product name.')).toBeTruthy();
    expect(screen.getByText('Enter a price like 70 or 70.50.')).toBeTruthy();
  });

  it('explains a limit error, then reuses the same idempotency key when the same form is retried', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(422, 'limit_exceeded'))
      .mockResolvedValueOnce(json(LINK, 201));
    setup(fetchMock);
    fillValidForm();

    fireEvent.click(screen.getByTestId('create-link'));
    await waitFor(() =>
      expect(screen.getByTestId('submit-error').textContent).toBe(
        'This is above your limit. Verify your identity to raise it.',
      ),
    );

    fireEvent.click(screen.getByTestId('create-link'));
    await waitFor(() => expect(screen.getByText('Link ready')).toBeTruthy());

    const first = (await sentRequest(fetchMock, 0)).request.headers.get('Idempotency-Key');
    const second = (await sentRequest(fetchMock, 1)).request.headers.get('Idempotency-Key');
    expect(first).toBeTruthy();
    expect(second).toBe(first);
  });

  it('uses a new idempotency key when the payload changed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(problem(500, 'internal_error'))
      .mockResolvedValueOnce(json(LINK, 201));
    setup(fetchMock);
    fillValidForm();

    fireEvent.click(screen.getByTestId('create-link'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());

    type('field-price', '75');
    fireEvent.click(screen.getByTestId('create-link'));
    await waitFor(() => expect(screen.getByText('Link ready')).toBeTruthy());

    const first = (await sentRequest(fetchMock, 0)).request.headers.get('Idempotency-Key');
    const second = (await sentRequest(fetchMock, 1)).request.headers.get('Idempotency-Key');
    expect(second).not.toBe(first);
  });

  it('says nothing was created when the network is down', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    setup(fetchMock);
    fillValidForm();
    fireEvent.click(screen.getByTestId('create-link'));

    await waitFor(() =>
      expect(screen.getByTestId('submit-error').textContent).toBe(
        'No internet. Your link was not created. Try again when you are online.',
      ),
    );
  });

  it('renders in French and sends the fr language header', async () => {
    const fetchMock = vi.fn(async () => json(LINK, 201));
    setup(fetchMock, 'fr');
    expect(screen.getByText('Nouveau lien')).toBeTruthy();
    fillValidForm();
    fireEvent.click(screen.getByTestId('create-link'));

    await waitFor(() => expect(screen.getByText('Lien prêt')).toBeTruthy());
    expect((await sentRequest(fetchMock)).request.headers.get('Accept-Language')).toBe('fr');
  });

  it('renders Arabic copy with Western digits in the amounts', () => {
    setup(vi.fn(), 'ar-TN');
    expect(screen.getByText('رابط جديد')).toBeTruthy();
    fillValidForm();
    const preview = screen.getByTestId('amounts-preview').textContent ?? '';
    expect(preview).toMatch(/80[.,]00/);
    expect(preview).not.toMatch(/[٠-٩]/);
  });
});
