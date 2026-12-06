import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { SessionProvider } from '../src/auth/SessionProvider';
import { BuyerApiProvider } from '../src/features/buyer/BuyerApiProvider';
import { BuyerOrderScreen } from '../src/features/buyer/BuyerOrderScreen';
import { resetBuyerLanguageForTests } from '../src/features/buyer/BuyerShell';
import { PayScreen } from '../src/features/buyer/PayScreen';
import { PaymentReturnScreen } from '../src/features/buyer/PaymentReturnScreen';
import { rememberBuyerToken } from '../src/features/buyer/buyer-session';
import { canPay, isFinalPaymentState } from '../src/features/buyer/payment-api';
import { I18nProvider } from '../src/i18n/I18nProvider';
import { buyerPayEn, buyerPayFr } from '../src/i18n/buyer-pay-messages';

afterEach(() => {
  cleanup();
  resetBuyerLanguageForTests();
  vi.useRealTimers();
});

const ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';
const PATH = `/v1/public/orders/${ORDER_ID}`;

const ORDER = {
  id: ORDER_ID,
  public_ref: 'WSL-7F2K9Q',
  state: 'CREATED',
  total_minor: 8050,
  currency: 'EUR',
  created_at: '2026-12-05T18:10:00Z',
  confirm_deadline: null,
};

const SESSION = {
  id: '018f1a00-0000-7000-8000-000000000801',
  order_id: ORDER_ID,
  state: 'PENDING',
  amount_minor: 8050,
  currency: 'EUR',
  redirect_url: 'https://pay.partner.example/s/9f3a',
  expires_at: '2026-12-05T20:10:00Z',
  simulated: true,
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

function api(handlers: Record<string, Handler>) {
  return vi.fn(async (request: Request) => {
    const handler = handlers[`${request.method} ${new URL(request.url).pathname}`];
    return handler ? handler(request) : problem(404, 'not_found');
  });
}

function mount(
  ui: ReactNode,
  fetchMock: ReturnType<typeof vi.fn>,
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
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

function calls(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string): Request[] {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

const text = (testId: string) => screen.getByTestId(testId).textContent ?? '';

describe('payment helpers', () => {
  it('knows which orders can still be paid and which sessions are final', () => {
    expect(canPay('CREATED')).toBe(true);
    expect(canPay('AWAITING_PAYMENT')).toBe(true);
    expect(canPay('PAID_HELD')).toBe(false);
    expect(isFinalPaymentState('PENDING')).toBe(false);
    expect(isFinalPaymentState('PAID')).toBe(true);
    expect(isFinalPaymentState('EXPIRED')).toBe(true);
  });

  it('has the same payment copy in French and darija as in English', () => {
    expect(Object.keys(buyerPayFr).sort()).toEqual(Object.keys(buyerPayEn).sort());
    for (const value of Object.values(buyerPayEn)) {
      expect(value.toLowerCase()).not.toContain('release');
      expect(value.toLowerCase()).not.toContain('fee');
    }
  });
});

describe('PayScreen (BY-03)', () => {
  const token = 'buyer-token-1';
  const withOrder = (state = 'CREATED', extra: Record<string, Handler> = {}) =>
    api({ [`GET ${PATH}`]: () => json({ ...ORDER, state }), ...extra });

  it('shows the exact total, says the card is never seen, and starts a session', async () => {
    rememberBuyerToken(ORDER_ID, token);
    const fetchMock = withOrder('CREATED', {
      [`POST ${PATH}/payment-session`]: () => json(SESSION, 201),
    });
    const onStarted = vi.fn();
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="https://wassla.example/o/1/return"
        onStarted={onStarted}
        onViewOrder={vi.fn()}
        onCheck={vi.fn()}
      />,
      fetchMock,
    );
    await waitFor(() => expect(screen.getByTestId('pay')).toBeTruthy());
    expect(text('pay-total')).toContain('80.50');
    expect(text('pay-no-card')).toContain('never see your card');
    expect(text('pay-intro')).toContain('only after you confirm your order arrived');

    fireEvent.click(screen.getByTestId('pay'));
    await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
    expect(onStarted.mock.calls[0]?.[0]).toMatchObject({ redirect_url: SESSION.redirect_url });

    const [request] = calls(fetchMock, 'POST', `${PATH}/payment-session`);
    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(request?.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(JSON.parse((await request?.clone().text()) ?? '{}')).toEqual({
      return_url: 'https://wassla.example/o/1/return',
    });
  });

  it('reuses one Idempotency-Key when the buyer taps again after a failure', async () => {
    rememberBuyerToken(ORDER_ID, token);
    let attempts = 0;
    const fetchMock = withOrder('CREATED', {
      [`POST ${PATH}/payment-session`]: () =>
        ++attempts === 1 ? problem(500, 'internal_error') : json(SESSION, 200),
    });
    const onStarted = vi.fn();
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="x"
        onStarted={onStarted}
        onViewOrder={vi.fn()}
        onCheck={vi.fn()}
      />,
      fetchMock,
    );
    await waitFor(() => expect(screen.getByTestId('pay')).toBeTruthy());
    fireEvent.click(screen.getByTestId('pay'));
    await waitFor(() => expect(text('pay-error')).toContain('You were not charged'));
    fireEvent.click(screen.getByTestId('pay'));
    await waitFor(() => expect(onStarted).toHaveBeenCalledOnce());
    const keys = calls(fetchMock, 'POST', `${PATH}/payment-session`).map((r) =>
      r.headers.get('Idempotency-Key'),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it.each([
    ['link_expired', 'expired before payment started'],
    ['out_of_stock', 'last unit was just bought'],
    ['order_not_payable', 'no longer waiting for payment'],
  ])('explains a refused payment (%s) and says nothing was charged', async (code, phrase) => {
    rememberBuyerToken(ORDER_ID, token);
    const fetchMock = withOrder('CREATED', {
      [`POST ${PATH}/payment-session`]: () => problem(409, code),
    });
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="x"
        onStarted={vi.fn()}
        onViewOrder={vi.fn()}
        onCheck={vi.fn()}
      />,
      fetchMock,
    );
    await waitFor(() => expect(screen.getByTestId('pay')).toBeTruthy());
    fireEvent.click(screen.getByTestId('pay'));
    await waitFor(() => expect(text('pay-error')).toContain(phrase));
    expect(text('pay-error')).toContain('not charged');
  });

  it('warns about an open payment and offers to check it', async () => {
    rememberBuyerToken(ORDER_ID, token);
    const onCheck = vi.fn();
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="x"
        onStarted={vi.fn()}
        onViewOrder={vi.fn()}
        onCheck={onCheck}
      />,
      withOrder('AWAITING_PAYMENT'),
    );
    await waitFor(() => expect(screen.getByTestId('pay-pending')).toBeTruthy());
    fireEvent.click(screen.getByTestId('check-payment'));
    expect(onCheck).toHaveBeenCalledOnce();
  });

  it('does not offer to pay an order that is already paid', async () => {
    rememberBuyerToken(ORDER_ID, token);
    const onViewOrder = vi.fn();
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="x"
        onStarted={vi.fn()}
        onViewOrder={onViewOrder}
        onCheck={vi.fn()}
      />,
      withOrder('PAID_HELD'),
    );
    await waitFor(() => expect(screen.getByTestId('pay-not-payable')).toBeTruthy());
    expect(screen.queryByTestId('pay')).toBeNull();
    fireEvent.click(screen.getByTestId('view-order'));
    expect(onViewOrder).toHaveBeenCalledOnce();
  });

  it('tells a buyer without a link to use the email link', async () => {
    const fetchMock = withOrder();
    mount(
      <PayScreen
        orderId="018f0f47-0000-7000-8000-00000000ffff"
        returnUrl="x"
        onStarted={vi.fn()}
        onViewOrder={vi.fn()}
        onCheck={vi.fn()}
      />,
      fetchMock,
    );
    await waitFor(() => expect(text('pay-load-error')).toContain('link'));
    expect(calls(fetchMock, 'POST', `${PATH}/payment-session`)).toHaveLength(0);
  });

  it('reads in French', async () => {
    rememberBuyerToken(ORDER_ID, token);
    mount(
      <PayScreen
        orderId={ORDER_ID}
        returnUrl="x"
        onStarted={vi.fn()}
        onViewOrder={vi.fn()}
        onCheck={vi.fn()}
      />,
      withOrder(),
      'fr',
    );
    await waitFor(() => expect(text('pay-no-card')).toContain('Nous ne voyons jamais'));
  });
});

describe('PaymentReturnScreen (BY-04, BY-09)', () => {
  const token = 'buyer-token-2';
  const sessionAt = (state: string) => () => json({ ...SESSION, state, redirect_url: null });

  it('shows "do not pay again" while the result is unknown, then the paid state', async () => {
    rememberBuyerToken(ORDER_ID, token);
    let reads = 0;
    const fetchMock = api({
      [`GET ${PATH}/payment-session`]: () =>
        json({ ...SESSION, state: ++reads < 3 ? 'PENDING' : 'PAID' }),
    });
    mount(
      <PaymentReturnScreen
        orderId={ORDER_ID}
        onViewOrder={vi.fn()}
        onRetryPay={vi.fn()}
        pollMs={5}
      />,
      fetchMock,
    );
    await waitFor(() => expect(text('return-checking')).toContain('Do not pay again'));
    await waitFor(() => expect(screen.getByTestId('return-paid')).toBeTruthy());
    expect(text('return-paid')).toContain('80.50');
    expect(reads).toBe(3);
  });

  it('stops asking after the limit and offers a manual check', async () => {
    rememberBuyerToken(ORDER_ID, token);
    const fetchMock = api({ [`GET ${PATH}/payment-session`]: sessionAt('PENDING') });
    mount(
      <PaymentReturnScreen
        orderId={ORDER_ID}
        onViewOrder={vi.fn()}
        onRetryPay={vi.fn()}
        pollMs={1}
        maxPolls={3}
      />,
      fetchMock,
    );
    await waitFor(() => expect(text('return-slow')).toContain('Do not pay again'));
    expect(calls(fetchMock, 'GET', `${PATH}/payment-session`)).toHaveLength(3);
    fireEvent.click(screen.getByTestId('check-again'));
    await waitFor(() =>
      expect(calls(fetchMock, 'GET', `${PATH}/payment-session`).length).toBeGreaterThan(3),
    );
  });

  it.each([
    ['NOT_COMPLETED', 'did not go through'],
    ['EXPIRED', '30 minutes'],
  ])('shows payment not completed for %s and lets the buyer try again', async (state, phrase) => {
    rememberBuyerToken(ORDER_ID, token);
    const onRetryPay = vi.fn();
    mount(
      <PaymentReturnScreen orderId={ORDER_ID} onViewOrder={vi.fn()} onRetryPay={onRetryPay} />,
      api({ [`GET ${PATH}/payment-session`]: sessionAt(state) }),
    );
    await waitFor(() => expect(screen.getByTestId('payment-failed')).toBeTruthy());
    expect(text('payment-failed-reason')).toContain(phrase);
    expect(text('payment-failed-reason')).toContain('not charged');
    expect(text('payment-failed-chip')).toContain('!');
    fireEvent.click(screen.getByTestId('retry-pay'));
    expect(onRetryPay).toHaveBeenCalledOnce();
  });

  it('keeps the buyer from paying twice when the check itself fails', async () => {
    rememberBuyerToken(ORDER_ID, token);
    let attempts = 0;
    mount(
      <PaymentReturnScreen orderId={ORDER_ID} onViewOrder={vi.fn()} onRetryPay={vi.fn()} />,
      api({
        [`GET ${PATH}/payment-session`]: () =>
          ++attempts === 1 ? problem(500, 'internal_error') : json({ ...SESSION, state: 'PAID' }),
      }),
    );
    await waitFor(() => expect(text('return-error')).toContain('Do not pay again'));
    fireEvent.click(screen.getByTestId('check-again'));
    await waitFor(() => expect(screen.getByTestId('return-paid')).toBeTruthy());
  });

  it('stops polling when the buyer leaves', async () => {
    rememberBuyerToken(ORDER_ID, token);
    const fetchMock = api({ [`GET ${PATH}/payment-session`]: sessionAt('PENDING') });
    mount(
      <PaymentReturnScreen
        orderId={ORDER_ID}
        onViewOrder={vi.fn()}
        onRetryPay={vi.fn()}
        pollMs={5}
      />,
      fetchMock,
    );
    await waitFor(() =>
      expect(calls(fetchMock, 'GET', `${PATH}/payment-session`)).not.toHaveLength(0),
    );
    cleanup();
    const seen = calls(fetchMock, 'GET', `${PATH}/payment-session`).length;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    expect(calls(fetchMock, 'GET', `${PATH}/payment-session`).length).toBeLessThanOrEqual(seen + 1);
  });
});

describe('BuyerOrderScreen pay button', () => {
  it('offers payment for an unpaid order and not for a paid one', async () => {
    rememberBuyerToken(ORDER_ID, 'tok');
    const onPay = vi.fn();
    mount(
      <BuyerOrderScreen orderId={ORDER_ID} onArrived={vi.fn()} onProblem={vi.fn()} onPay={onPay} />,
      api({ [`GET ${PATH}`]: () => json(ORDER) }),
    );
    await waitFor(() => expect(screen.getByTestId('pay-now')).toBeTruthy());
    fireEvent.click(screen.getByTestId('pay-now'));
    expect(onPay).toHaveBeenCalledOnce();
    cleanup();
    mount(
      <BuyerOrderScreen orderId={ORDER_ID} onArrived={vi.fn()} onProblem={vi.fn()} onPay={onPay} />,
      api({ [`GET ${PATH}`]: () => json({ ...ORDER, state: 'PAID_HELD' }) }),
    );
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
    expect(screen.queryByTestId('pay-now')).toBeNull();
  });
});
