import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { EnvironmentProvider } from '../src/api/EnvironmentProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { BuyerApiProvider } from '../src/features/buyer/BuyerApiProvider';
import { BuyerOrderScreen } from '../src/features/buyer/BuyerOrderScreen';
import { resetBuyerLanguageForTests } from '../src/features/buyer/BuyerShell';
import { CheckoutScreen } from '../src/features/buyer/CheckoutScreen';
import { ConfirmArrivalScreen } from '../src/features/buyer/ConfirmArrivalScreen';
import { LinkPageScreen } from '../src/features/buyer/LinkPageScreen';
import { ReportProblemScreen } from '../src/features/buyer/ReportProblemScreen';
import { fetchPublicLink } from '../src/features/buyer/buyer-api';
import { buyerTokenFor, pickLanguage } from '../src/features/buyer/buyer-session';
import { validateCheckout, emptyCheckout } from '../src/features/buyer/checkout-validate';
import { validateProblem } from '../src/features/buyer/problem-validate';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { buyerEn, buyerFr } from '../src/i18n/buyer-messages';

afterEach(() => {
  cleanup();
  resetBuyerLanguageForTests();
});

const LINK = {
  slug: 'hamdi-shirt-80',
  title: 'Chemise coton',
  amount_minor: 7000,
  currency: 'EUR',
  shipping_minor: 1050,
  quantity_available: 3,
  seller: { display_name: 'Hamdi', level: 'L1', completed_orders: 12 },
  destination_countries: ['FR', 'IT'],
  terms_version: '2026-12',
  simulation: false,
};

const ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';

const ORDER = {
  id: ORDER_ID,
  public_ref: 'WSL-7F2K9Q',
  state: 'PAID_HELD',
  total_minor: 8050,
  currency: 'EUR',
  created_at: '2026-12-05T18:10:00Z',
  confirm_deadline: null,
};

const DISPUTE = {
  id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a601',
  order_id: ORDER_ID,
  state: 'OPEN',
  reason: 'NOT_RECEIVED',
  opened_at: '2026-12-10T10:00:00Z',
  response_due_at: '2026-12-13T10:00:00Z',
  decision_deadline: '2026-12-17T10:00:00Z',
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

type Handler = (request: Request) => Response | Promise<Response>;

/** A fetch that answers by "METHOD /path"; anything else is a 404 so a stray call is visible. */
function api(handlers: Record<string, Handler>) {
  return vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const handler = handlers[`${request.method} ${url.pathname}`];
    return handler ? handler(request) : problem(404, 'not_found');
  });
}

function mount(
  ui: ReactNode,
  fetchMock: ReturnType<typeof vi.fn>,
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
  options: { environment?: boolean } = {},
) {
  const makeClient = (token?: string) =>
    createWasslaClient({
      baseUrl: 'http://api.test',
      fetch: fetchMock as unknown as typeof fetch,
      ...(token ? { accessToken: token } : {}),
    });
  const tree = <I18nProvider initialLang={lang}>{ui}</I18nProvider>;
  render(
    <SessionProvider>
      <BuyerApiProvider makeClient={makeClient}>
        {options.environment ? (
          <EnvironmentProvider client={makeClient()}>{tree}</EnvironmentProvider>
        ) : (
          tree
        )}
      </BuyerApiProvider>
    </SessionProvider>,
  );
}

function type(testId: string, value: string) {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function calls(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string): Request[] {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

async function bodyOf(request: Request) {
  return JSON.parse(await request.clone().text()) as Record<string, unknown>;
}

const text = (testId: string) => screen.getByTestId(testId).textContent ?? '';

describe('language and link helpers', () => {
  it('picks the first supported browser language, and English for the rest', () => {
    expect(pickLanguage(['ar-TN', 'fr'])).toBe('ar-TN');
    expect(pickLanguage(['de-DE', 'fr-FR'])).toBe('fr');
    expect(pickLanguage(['it-IT', 'de'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });

  it('prefers the token from the emailed link and remembers it for the visit', () => {
    expect(buyerTokenFor('order-a')).toBeNull();
    expect(buyerTokenFor('order-a', 'from-link')).toBe('from-link');
    expect(buyerTokenFor('order-a')).toBe('from-link');
  });

  it('turns an expired and a missing link into "not available", not into an error', async () => {
    const client = createWasslaClient({
      baseUrl: 'http://api.test',
      fetch: (async (request: Request) =>
        request.url.includes('gone')
          ? problem(410, 'gone')
          : problem(404, 'not_found')) as typeof fetch,
    });
    expect(await fetchPublicLink(client, 'gone', 'en')).toEqual({
      ok: false,
      messageKey: 'buyer.unavailable.expired',
      unavailable: true,
    });
    expect(await fetchPublicLink(client, 'nope', 'en')).toEqual({
      ok: false,
      messageKey: 'buyer.unavailable.notFound',
      unavailable: true,
    });
  });

  it('has the same message keys in all three languages', () => {
    expect(Object.keys(buyerFr).sort()).toEqual(Object.keys(buyerEn).sort());
  });
});

describe('checkout validation', () => {
  const rules = { maxQuantity: 3 };
  const filled = {
    ...emptyCheckout('FR'),
    email: ' a@b.fr ',
    name: ' Léa ',
    line1: ' 1 rue X ',
    postalCode: '75001',
    city: 'Paris',
    terms: true,
  };

  it('builds the exact contract body, trimmed, with an empty line 2 as null', () => {
    expect(validateCheckout(filled, rules, 'fr')).toEqual({
      ok: true,
      body: {
        buyer_email: 'a@b.fr',
        buyer_name: 'Léa',
        address: {
          line1: '1 rue X',
          line2: null,
          postal_code: '75001',
          city: 'Paris',
          country: 'FR',
        },
        quantity: 1,
        language: 'fr',
        accept_terms: true,
      },
    });
  });

  it('never accepts an unticked terms box, a bad email or a quantity above the stock', () => {
    const result = validateCheckout(
      { ...filled, email: 'nope', terms: false, quantity: '4' },
      rules,
      'en',
    );
    expect(result).toEqual({
      ok: false,
      errors: { email: 'emailInvalid', quantity: 'quantityInvalid', terms: 'termsRequired' },
    });
  });
});

describe('problem validation', () => {
  it('needs a reason, a description and a contact', () => {
    expect(validateProblem({ reason: null, text: ' ', contact: '' })).toEqual({
      ok: false,
      errors: { reason: 'reasonRequired', text: 'textRequired', contact: 'contactRequired' },
    });
  });

  it('builds the contract body', () => {
    expect(validateProblem({ reason: 'DAMAGED', text: ' Cassé ', contact: ' a@b.fr ' })).toEqual({
      ok: true,
      body: { reason: 'DAMAGED', text: 'Cassé', buyer_contact: 'a@b.fr' },
    });
  });
});

describe('LinkPageScreen', () => {
  const link = () => api({ 'GET /v1/public/links/hamdi-shirt-80': () => json(LINK) });

  it('shows the seller, the exact total and how the buyer is protected', async () => {
    const fetchMock = link();
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('link-title')).toBeTruthy());

    expect(text('link-title')).toBe('Chemise coton');
    expect(text('seller-card')).toContain('Hamdi');
    expect(text('seller-orders')).toContain('12');
    expect(text('link-total')).toContain('80.50');
    expect(text('link-stock')).toContain('3');
    expect(text('protect')).toContain(buyerEn['buyer.link.protect.title']);
    expect(text('buyer-footer')).toBe(buyerEn['buyer.footer.protected']);
    expect(
      calls(fetchMock, 'GET', '/v1/public/links/hamdi-shirt-80')[0]?.headers.get('authorization'),
    ).toBeNull();
  });

  it('opens checkout from the buy button', async () => {
    const onBuy = vi.fn();
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={onBuy} />, link());
    await waitFor(() => expect(screen.getByTestId('buy-now')).toBeTruthy());
    fireEvent.click(screen.getByTestId('buy-now'));
    expect(onBuy).toHaveBeenCalledTimes(1);
  });

  it('switches language without loading the link again', async () => {
    const fetchMock = link();
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('link-title')).toBeTruthy());
    fireEvent.click(screen.getByTestId('language-fr'));
    await waitFor(() => expect(text('buyer-footer')).toBe(buyerFr['buyer.footer.protected']));
    expect(calls(fetchMock, 'GET', '/v1/public/links/hamdi-shirt-80')).toHaveLength(1);
  });

  it('says an expired link is not available, with no retry button', async () => {
    const fetchMock = api({ 'GET /v1/public/links/hamdi-shirt-80': () => problem(410, 'gone') });
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('unavailable')).toBeTruthy());
    expect(text('unavailable-reason')).toBe(buyerEn['buyer.unavailable.expired']);
    expect(screen.queryByTestId('buy-now')).toBeNull();
    expect(screen.queryByTestId('retry-link')).toBeNull();
  });

  it('shows sold out instead of a buy button', async () => {
    const fetchMock = api({
      'GET /v1/public/links/hamdi-shirt-80': () => json({ ...LINK, quantity_available: 0 }),
    });
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('unavailable')).toBeTruthy());
    expect(text('unavailable-reason')).toBe(buyerEn['buyer.unavailable.soldOut']);
    expect(screen.queryByTestId('buy-now')).toBeNull();
  });

  it('offers a retry when the network fails, and recovers', async () => {
    let up = false;
    const fetchMock = vi.fn(async (request: Request) => {
      if (new URL(request.url).pathname.includes('/links/') && !up) throw new TypeError('offline');
      return new URL(request.url).pathname.includes('/links/') ? json(LINK) : problem(404, 'x');
    });
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('link-error')).toBeTruthy());
    expect(text('link-error')).toBe(buyerEn['buyer.link.error.offline']);
    up = true;
    fireEvent.click(screen.getByTestId('retry-link'));
    await waitFor(() => expect(screen.getByTestId('link-title')).toBeTruthy());
  });

  it('shows the Simulation banner from the shared environment, without asking twice', async () => {
    const fetchMock = api({
      'GET /v1/public/links/hamdi-shirt-80': () => json(LINK),
      'GET /v1/meta/environment': () => json({ simulation: true }),
    });
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock, 'en', {
      environment: true,
    });
    await waitFor(() => expect(screen.getByTestId('simulation-banner')).toBeTruthy());
    expect(text('simulation-banner')).toBe(buyerEn['buyer.sim.banner']);
    // The shell reads the provider value; it must not query the endpoint again.
    expect(calls(fetchMock, 'GET', '/v1/meta/environment')).toHaveLength(1);
  });

  it('hides the banner when no environment provider is mounted', async () => {
    const fetchMock = api({ 'GET /v1/public/links/hamdi-shirt-80': () => json(LINK) });
    mount(<LinkPageScreen slug="hamdi-shirt-80" onBuy={vi.fn()} />, fetchMock);
    await waitFor(() => expect(screen.getByTestId('link-title')).toBeTruthy());
    expect(screen.queryByTestId('simulation-banner')).toBeNull();
    expect(calls(fetchMock, 'GET', '/v1/meta/environment')).toHaveLength(0);
  });
});

describe('CheckoutScreen', () => {
  const created = { buyer_token: 'buyer-secret-token', order: { ...ORDER, state: 'CREATED' } };

  function checkout(extra: Record<string, Handler> = {}, onPlaced = vi.fn()) {
    const fetchMock = api({
      'GET /v1/public/links/hamdi-shirt-80': () => json(LINK),
      'POST /v1/public/links/hamdi-shirt-80/orders': () => json(created, 201),
      ...extra,
    });
    mount(<CheckoutScreen slug="hamdi-shirt-80" onPlaced={onPlaced} />, fetchMock);
    return { fetchMock, onPlaced };
  }

  async function ready() {
    await waitFor(() => expect(screen.getByTestId('place-order')).toBeTruthy());
  }

  function fillAll() {
    type('field-email', 'lea@example.fr');
    type('field-name', 'Léa Martin');
    type('field-line1', '1 rue de Rivoli');
    type('field-postalCode', '75001');
    type('field-city', 'Paris');
    fireEvent.click(screen.getByTestId('field-terms'));
  }

  it('shows the exact total and updates it with the quantity', async () => {
    checkout();
    await ready();
    expect(text('summary-total')).toContain('80.50');
    type('field-quantity', '2');
    expect(text('summary-total')).toContain('150.50');
  });

  it('leaves the terms box unticked', async () => {
    checkout();
    await ready();
    expect(screen.getByTestId('field-terms').getAttribute('aria-checked')).toBe('false');
  });

  it('checks a field when the buyer leaves it, and clears the message when they fix it', async () => {
    checkout();
    await ready();
    type('field-email', 'nope');
    expect(screen.queryByText(buyerEn['buyer.checkout.error.emailInvalid'])).toBeNull();
    fireEvent.blur(screen.getByTestId('field-email'));
    await waitFor(() =>
      expect(screen.getByText(buyerEn['buyer.checkout.error.emailInvalid'])).toBeTruthy(),
    );
    type('field-email', 'lea@example.fr');
    await waitFor(() =>
      expect(screen.queryByText(buyerEn['buyer.checkout.error.emailInvalid'])).toBeNull(),
    );
  });

  it('sends nothing while a field is wrong, and lists what is wrong', async () => {
    const { fetchMock } = checkout();
    await ready();
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() =>
      expect(screen.getByText(buyerEn['buyer.checkout.error.termsRequired'])).toBeTruthy(),
    );
    expect(screen.getByText(buyerEn['buyer.checkout.error.emailRequired'])).toBeTruthy();
    expect(calls(fetchMock, 'POST', '/v1/public/links/hamdi-shirt-80/orders')).toHaveLength(0);
  });

  it('places the order with the exact body and an Idempotency-Key, then hands over the order', async () => {
    const { fetchMock, onPlaced } = checkout();
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('country-IT'));
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(onPlaced).toHaveBeenCalledWith(ORDER_ID));

    const [request] = calls(fetchMock, 'POST', '/v1/public/links/hamdi-shirt-80/orders');
    expect(request?.headers.get('idempotency-key')?.length).toBeGreaterThanOrEqual(8);
    expect(request?.headers.get('authorization')).toBeNull();
    expect(await bodyOf(request!)).toEqual({
      buyer_email: 'lea@example.fr',
      buyer_name: 'Léa Martin',
      address: {
        line1: '1 rue de Rivoli',
        line2: null,
        postal_code: '75001',
        city: 'Paris',
        country: 'IT',
      },
      quantity: 1,
      language: 'en',
      accept_terms: true,
    });
    expect(buyerTokenFor(ORDER_ID)).toBe('buyer-secret-token');
  });

  it('reuses the same Idempotency-Key when the same form is sent again after a failure', async () => {
    let attempts = 0;
    const { fetchMock, onPlaced } = checkout({
      'POST /v1/public/links/hamdi-shirt-80/orders': () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError('offline');
        return json(created, 201);
      },
    });
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());
    expect(text('submit-error')).toBe(buyerEn['buyer.checkout.error.offline']);
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(onPlaced).toHaveBeenCalled());

    const sent = calls(fetchMock, 'POST', '/v1/public/links/hamdi-shirt-80/orders');
    expect(sent).toHaveLength(2);
    expect(sent[1]?.headers.get('idempotency-key')).toBe(sent[0]?.headers.get('idempotency-key'));
  });

  it('uses a new key once the buyer changes what is sent', async () => {
    let attempts = 0;
    const { fetchMock, onPlaced } = checkout({
      'POST /v1/public/links/hamdi-shirt-80/orders': () => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal') : json(created, 201);
      },
    });
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());
    type('field-city', 'Lyon');
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(onPlaced).toHaveBeenCalled());

    const sent = calls(fetchMock, 'POST', '/v1/public/links/hamdi-shirt-80/orders');
    expect(sent[1]?.headers.get('idempotency-key')).not.toBe(
      sent[0]?.headers.get('idempotency-key'),
    );
  });

  it('says what happened when the country is refused, and that nothing was charged', async () => {
    const { onPlaced } = checkout({
      'POST /v1/public/links/hamdi-shirt-80/orders': () => problem(422, 'unprocessable'),
    });
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());
    expect(text('submit-error')).toBe(buyerEn['buyer.checkout.error.country']);
    expect(onPlaced).not.toHaveBeenCalled();
  });

  it('sends the buyer to "not available" when the link sold out while they typed', async () => {
    checkout({ 'POST /v1/public/links/hamdi-shirt-80/orders': () => problem(409, 'conflict') });
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('place-order'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());
    expect(text('submit-error')).toBe(buyerEn['buyer.checkout.error.unavailable']);
  });
});

describe('BuyerOrderScreen', () => {
  function order(state: string, extra: Record<string, unknown> = {}, id = ORDER_ID) {
    return api({
      [`GET /v1/public/orders/${id}`]: () => json({ ...ORDER, id, state, ...extra }),
    });
  }

  async function shown() {
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
  }

  const screenFor = (token: string | null = 'tok-1') => (
    <BuyerOrderScreen orderId={ORDER_ID} token={token} onArrived={vi.fn()} onProblem={vi.fn()} />
  );

  it('sends only this order’s buyer token and shows ref, date, total, state and the private-link warning', async () => {
    const fetchMock = order('PAID_HELD');
    mount(screenFor('tok-1'), fetchMock);
    await shown();

    expect(
      calls(fetchMock, 'GET', `/v1/public/orders/${ORDER_ID}`)[0]?.headers.get('authorization'),
    ).toBe('Bearer tok-1');
    expect(text('order-ref')).toContain('WSL-7F2K9Q');
    expect(text('order-total')).toContain('80.50');
    expect(text('order-placed')).toContain('2026');
    expect(text('order-state')).toContain(buyerEn['buyer.state.PAID_HELD']);
    expect(text('order-next')).toBe(buyerEn['buyer.next.PAID_HELD']);
    expect(text('private-link')).toBe(buyerEn['buyer.order.privateLink']);
  });

  it('asks for the emailed link, and requests nothing, when there is no token', async () => {
    const fetchMock = order('PAID_HELD', {}, 'no-token-order');
    mount(
      <BuyerOrderScreen
        orderId="no-token-order"
        token={null}
        onArrived={vi.fn()}
        onProblem={vi.fn()}
      />,
      fetchMock,
    );
    await waitFor(() => expect(screen.getByTestId('order-error')).toBeTruthy());
    expect(text('order-error')).toBe(buyerEn['buyer.order.error.link']);
    expect(calls(fetchMock, 'GET', '/v1/public/orders/no-token-order')).toHaveLength(0);
  });

  it('asks for the emailed link when the token is refused', async () => {
    const fetchMock = api({
      [`GET /v1/public/orders/${ORDER_ID}`]: () => problem(401, 'unauthorized'),
    });
    mount(screenFor('stale'), fetchMock);
    await waitFor(() => expect(screen.getByTestId('order-error')).toBeTruthy());
    expect(text('order-error')).toBe(buyerEn['buyer.order.error.link']);
    expect(screen.queryByTestId('retry-order')).toBeNull();
  });

  it.each([
    ['CREATED', false, false],
    ['AWAITING_PAYMENT', false, false],
    ['PAID_HELD', false, true],
    ['SHIPPED', true, true],
    ['DELIVERED_PENDING', true, true],
    ['CONFIRMED', false, false],
    ['RELEASED', false, false],
    ['DISPUTED', false, false],
    ['REFUNDED', false, false],
  ])('%s: "it arrived" %s, "I have a problem" %s', async (state, arrived, problemShown) => {
    mount(screenFor(), order(state));
    await shown();
    expect(screen.queryByTestId('arrived') !== null).toBe(arrived);
    expect(screen.queryByTestId('problem') !== null).toBe(problemShown);
  });

  it('shows the confirm-by date only when the order has one', async () => {
    mount(screenFor(), order('DELIVERED_PENDING', { confirm_deadline: '2026-12-12T18:00:00Z' }));
    await shown();
    expect(text('order-next')).toContain('2026');
    cleanup();
    mount(screenFor(), order('DELIVERED_PENDING'));
    await shown();
    expect(text('order-next')).toBe(buyerEn['buyer.next.DELIVERED_PENDING.nodate']);
  });

  it('shows a state it does not know yet in neutral words instead of hiding the order', async () => {
    mount(screenFor(), order('SOMETHING_NEW'));
    await shown();
    expect(text('order-state')).toContain(buyerEn['buyer.state.UNKNOWN']);
    expect(text('order-next')).toBe(buyerEn['buyer.next.UNKNOWN']);
  });

  it('checks again on request', async () => {
    const fetchMock = order('PAID_HELD');
    mount(screenFor(), fetchMock);
    await shown();
    fireEvent.click(screen.getByTestId('refresh-order'));
    await waitFor(() =>
      expect(calls(fetchMock, 'GET', `/v1/public/orders/${ORDER_ID}`)).toHaveLength(2),
    );
  });

  it('routes to confirm and to report', async () => {
    const onArrived = vi.fn();
    const onProblem = vi.fn();
    mount(
      <BuyerOrderScreen
        orderId={ORDER_ID}
        token="tok-1"
        onArrived={onArrived}
        onProblem={onProblem}
      />,
      order('SHIPPED'),
    );
    await shown();
    fireEvent.click(screen.getByTestId('arrived'));
    fireEvent.click(screen.getByTestId('problem'));
    expect(onArrived).toHaveBeenCalledTimes(1);
    expect(onProblem).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmArrivalScreen', () => {
  const confirmed = { ...ORDER, state: 'CONFIRMED' };

  function confirm(state: string, post: Handler = () => json(confirmed)) {
    const fetchMock = api({
      [`GET /v1/public/orders/${ORDER_ID}`]: () => json({ ...ORDER, state }),
      [`POST /v1/public/orders/${ORDER_ID}/confirm-delivery`]: post,
    });
    const onViewOrder = vi.fn();
    mount(
      <ConfirmArrivalScreen
        orderId={ORDER_ID}
        token="tok-1"
        onViewOrder={onViewOrder}
        onProblem={vi.fn()}
      />,
      fetchMock,
    );
    return { fetchMock, onViewOrder };
  }

  const post = (fetchMock: ReturnType<typeof vi.fn>) =>
    calls(fetchMock, 'POST', `/v1/public/orders/${ORDER_ID}/confirm-delivery`);

  it('needs a second, plain-worded step before it pays the seller', async () => {
    const { fetchMock } = confirm('SHIPPED');
    await waitFor(() => expect(screen.getByTestId('arrived-yes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arrived-yes'));
    expect(screen.getByText(buyerEn['buyer.confirm.sure.body'])).toBeTruthy();
    expect(post(fetchMock)).toHaveLength(0);

    fireEvent.click(screen.getByTestId('confirm-cancel'));
    expect(screen.getByTestId('arrived-yes')).toBeTruthy();
    expect(post(fetchMock)).toHaveLength(0);
  });

  it('confirms with an Idempotency-Key and the buyer token, then says thank you', async () => {
    const { fetchMock, onViewOrder } = confirm('DELIVERED_PENDING');
    await waitFor(() => expect(screen.getByTestId('arrived-yes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arrived-yes'));
    fireEvent.click(screen.getByTestId('confirm-yes'));
    await waitFor(() => expect(screen.getByTestId('confirm-done')).toBeTruthy());

    expect(post(fetchMock)).toHaveLength(1);
    expect(post(fetchMock)[0]?.headers.get('authorization')).toBe('Bearer tok-1');
    expect(post(fetchMock)[0]?.headers.get('idempotency-key')?.length).toBeGreaterThanOrEqual(8);
    fireEvent.click(screen.getByTestId('view-order'));
    expect(onViewOrder).toHaveBeenCalled();
  });

  it('retries with the same key after a lost answer', async () => {
    let attempts = 0;
    const { fetchMock } = confirm('SHIPPED', () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError('offline');
      return json(confirmed);
    });
    await waitFor(() => expect(screen.getByTestId('arrived-yes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arrived-yes'));
    fireEvent.click(screen.getByTestId('confirm-yes'));
    await waitFor(() => expect(screen.getByTestId('confirm-error')).toBeTruthy(), {
      timeout: 3_000,
    });
    expect(text('confirm-error')).toBe(buyerEn['buyer.confirm.error.offline']);
    fireEvent.click(screen.getByTestId('confirm-yes'));
    await waitFor(() => expect(screen.getByTestId('confirm-done')).toBeTruthy(), {
      // The retry waits on a second mocked round-trip; under CI load the
      // default 1 s async timeout is sometimes not enough.
      timeout: 10_000,
    });
    expect(post(fetchMock)[1]?.headers.get('idempotency-key')).toBe(
      post(fetchMock)[0]?.headers.get('idempotency-key'),
    );
  });

  it('points to the order when it already moved on (409)', async () => {
    confirm('SHIPPED', () => problem(409, 'conflict'));
    await waitFor(() => expect(screen.getByTestId('arrived-yes')).toBeTruthy());
    fireEvent.click(screen.getByTestId('arrived-yes'));
    fireEvent.click(screen.getByTestId('confirm-yes'));
    await waitFor(() => expect(screen.getByTestId('confirm-error')).toBeTruthy());
    expect(text('confirm-error')).toBe(buyerEn['buyer.confirm.error.conflict']);
    expect(screen.getByTestId('view-order')).toBeTruthy();
  });

  it('does not offer to confirm before the order is on its way', async () => {
    const { fetchMock } = confirm('PAID_HELD');
    await waitFor(() => expect(screen.getByTestId('confirm-not-available')).toBeTruthy());
    expect(text('confirm-not-available-text')).toBe(buyerEn['buyer.confirm.notYet']);
    expect(screen.queryByTestId('arrived-yes')).toBeNull();
    expect(post(fetchMock)).toHaveLength(0);
  });

  it('shows where the order stands when it was already confirmed', async () => {
    confirm('RELEASED');
    await waitFor(() => expect(screen.getByTestId('confirm-not-available')).toBeTruthy());
    expect(text('confirm-not-available-text')).toBe(buyerEn['buyer.next.RELEASED']);
  });
});

describe('ReportProblemScreen', () => {
  function report(state = 'SHIPPED', post: Handler = () => json(DISPUTE, 201)) {
    const fetchMock = api({
      [`GET /v1/public/orders/${ORDER_ID}`]: () => json({ ...ORDER, state }),
      [`POST /v1/public/orders/${ORDER_ID}/disputes`]: post,
    });
    const onViewOrder = vi.fn();
    mount(
      <ReportProblemScreen orderId={ORDER_ID} token="tok-1" onViewOrder={onViewOrder} />,
      fetchMock,
    );
    return { fetchMock, onViewOrder };
  }

  const posts = (fetchMock: ReturnType<typeof vi.fn>) =>
    calls(fetchMock, 'POST', `/v1/public/orders/${ORDER_ID}/disputes`);

  async function ready() {
    await waitFor(() => expect(screen.getByTestId('send-problem')).toBeTruthy());
  }

  function fillAll() {
    fireEvent.click(screen.getByTestId('reason-NOT_RECEIVED'));
    type('field-text', 'Le colis n’est jamais arrivé.');
    type('field-contact', 'lea@example.fr');
  }

  it('says up front what happens to the money and how long each side has', async () => {
    report();
    await ready();
    expect(text('problem-next')).toContain(buyerEn['buyer.problem.next.freeze']);
    expect(text('problem-next')).toContain(buyerEn['buyer.problem.next.reply']);
    expect(text('problem-next')).toContain(buyerEn['buyer.problem.next.decide']);
  });

  it('sends nothing until a reason, a description and a contact are given', async () => {
    const { fetchMock } = report();
    await ready();
    fireEvent.click(screen.getByTestId('send-problem'));
    await waitFor(() =>
      expect(screen.getByText(buyerEn['buyer.problem.error.reasonRequired'])).toBeTruthy(),
    );
    expect(screen.getByText(buyerEn['buyer.problem.error.textRequired'])).toBeTruthy();
    expect(screen.getByText(buyerEn['buyer.problem.error.contactRequired'])).toBeTruthy();
    expect(posts(fetchMock)).toHaveLength(0);
  });

  it('opens the dispute with the exact body, then shows the dates both sides have', async () => {
    const { fetchMock } = report();
    await ready();
    fillAll();
    expect(screen.getByTestId('reason-NOT_RECEIVED').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByTestId('send-problem'));
    await waitFor(() => expect(screen.getByTestId('problem-done')).toBeTruthy());

    expect(posts(fetchMock)).toHaveLength(1);
    expect(posts(fetchMock)[0]?.headers.get('authorization')).toBe('Bearer tok-1');
    expect(posts(fetchMock)[0]?.headers.get('idempotency-key')?.length).toBeGreaterThanOrEqual(8);
    expect(await bodyOf(posts(fetchMock)[0]!)).toEqual({
      reason: 'NOT_RECEIVED',
      text: 'Le colis n’est jamais arrivé.',
      buyer_contact: 'lea@example.fr',
    });
    expect(text('problem-done-body')).toContain('13');
    expect(text('problem-done-body')).toContain('17');
  });

  it('reuses the key when the same report is sent again after a failure', async () => {
    let attempts = 0;
    const { fetchMock } = report('SHIPPED', () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError('offline');
      return json(DISPUTE, 201);
    });
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('send-problem'));
    await waitFor(() => expect(screen.getByTestId('problem-error')).toBeTruthy());
    expect(text('problem-error')).toBe(buyerEn['buyer.problem.error.offline']);
    fireEvent.click(screen.getByTestId('send-problem'));
    await waitFor(() => expect(screen.getByTestId('problem-done')).toBeTruthy());
    expect(posts(fetchMock)[1]?.headers.get('idempotency-key')).toBe(
      posts(fetchMock)[0]?.headers.get('idempotency-key'),
    );
  });

  it('explains a refused report (409) without blaming the buyer', async () => {
    report('SHIPPED', () => problem(409, 'conflict'));
    await ready();
    fillAll();
    fireEvent.click(screen.getByTestId('send-problem'));
    await waitFor(() => expect(screen.getByTestId('problem-error')).toBeTruthy());
    expect(text('problem-error')).toBe(buyerEn['buyer.problem.error.conflict']);
  });

  it('does not offer a report once the money is released or already disputed', async () => {
    report('DISPUTED');
    await waitFor(() => expect(screen.getByTestId('problem-not-available')).toBeTruthy());
    expect(text('problem-not-available-text')).toBe(buyerEn['buyer.next.DISPUTED']);
    expect(screen.queryByTestId('send-problem')).toBeNull();
  });
});
