import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WalletScreen } from '../src/features/wallet/WalletScreen';
import {
  WALLET,
  api,
  calls,
  entry,
  json,
  mount,
  on,
  problem,
  stepUpHandlers,
} from './wallet-helpers';

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

const QUOTE = {
  id: '018f1a00-0000-7000-8000-000000000021',
  direction: 'EUR_TO_TND',
  source_minor: 5000,
  target_minor: 169150,
  rate_micro: 3400000,
  rate_source: 'partner',
  is_estimate: false,
  fee_minor: 850,
  issued_at: '2026-12-05T19:40:00Z',
  expires_at: '2026-12-05T19:40:30Z',
};

const CONVERSION = {
  id: '018f1a00-0000-7000-8000-000000000022',
  quote_id: QUOTE.id,
  direction: 'EUR_TO_TND',
  source_minor: 5000,
  target_minor: 169150,
  rate_micro: 3400000,
  fee_minor: 850,
  status: 'COMPLETED',
  created_at: '2026-12-05T19:40:00Z',
};

function handlers(
  options: {
    wallet?: () => Response;
    entries?: () => Response;
    quote?: () => Response;
    conversion?: () => Response;
  } = {},
) {
  return api(
    on('GET', '/v1/wallet', options.wallet ?? (() => json(WALLET))),
    on(
      'GET',
      '/v1/wallet/transactions',
      options.entries ??
        (() =>
          json({
            items: [entry(1), entry(2, { kind: 'payout', direction: 'debit', amount_minor: 5000 })],
            next_cursor: null,
          })),
    ),
    on('POST', '/v1/wallet/fx-quotes', options.quote ?? (() => json(QUOTE, 201))),
    on('POST', '/v1/wallet/conversions', options.conversion ?? (() => json(CONVERSION, 201))),
    ...stepUpHandlers(),
  );
}

function screenUnderTest(extra: Partial<Parameters<typeof WalletScreen>[0]> = {}) {
  return (
    <WalletScreen
      onWithdraw={vi.fn()}
      onTopUp={vi.fn()}
      onSeeAll={vi.fn()}
      onOpenReceipt={vi.fn()}
      {...extra}
    />
  );
}

async function openQuote(fetchMock: ReturnType<typeof vi.fn>) {
  mount(fetchMock, screenUnderTest());
  await waitFor(() => expect(screen.getByTestId('wallet-convert')).toBeTruthy());
  fireEvent.click(screen.getByTestId('wallet-convert'));
  await waitFor(() => expect(screen.getByTestId('convert-amount')).toBeTruthy());
  fireEvent.change(screen.getByTestId('convert-amount'), { target: { value: '50' } });
  fireEvent.click(screen.getByTestId('convert-get-quote'));
  await waitFor(() => expect(screen.getByTestId('convert-quote')).toBeTruthy());
}

describe('WalletScreen', () => {
  it('shows Available as the main figure per currency, never mixed', async () => {
    mount(handlers(), screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('balance-EUR')).toBeTruthy());
    expect(screen.getByTestId('balance-available-EUR').textContent).toContain('€126.80');
    expect(screen.getByTestId('balance-held-EUR').textContent).toContain('€80.00');
    expect(screen.getByTestId('balance-pending-EUR').textContent).toContain('€50.00');
    expect(screen.getByTestId('balance-on-card-EUR').textContent).toContain('€20.00');
    expect(screen.queryByTestId('balance-reserved-EUR')).toBeNull();
    const tnd = screen.getByTestId('balance-TND').textContent ?? '';
    expect(tnd).toContain('261.120');
    expect(tnd).not.toContain('€');
    expect(screen.getByTestId('balance-reserved-TND').textContent).toContain('1.500');
  });

  it('lists the latest movements with a signed amount and opens a receipt', async () => {
    const onOpenReceipt = vi.fn();
    mount(handlers(), screenUnderTest({ onOpenReceipt }));
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());
    expect(screen.getByTestId(`wallet-entry-amount-${entry(1).id}`).textContent).toContain(
      '+ €76.80',
    );
    expect(screen.getByTestId(`wallet-entry-amount-${entry(2).id}`).textContent).toContain(
      '− €50.00',
    );
    expect(screen.getByTestId(`wallet-entry-status-${entry(1).id}`).textContent).toContain(
      'Money in',
    );
    fireEvent.click(screen.getByTestId(`wallet-entry-${entry(1).id}`));
    expect(onOpenReceipt).toHaveBeenCalledWith(entry(1).id);
  });

  it('offers the next steps and hides Card unless it is wired', async () => {
    const onWithdraw = vi.fn();
    const onTopUp = vi.fn();
    const onSeeAll = vi.fn();
    mount(handlers(), screenUnderTest({ onWithdraw, onTopUp, onSeeAll }));
    await waitFor(() => expect(screen.getByTestId('wallet-withdraw')).toBeTruthy());
    expect(screen.queryByTestId('wallet-card')).toBeNull();
    fireEvent.click(screen.getByTestId('wallet-withdraw'));
    fireEvent.click(screen.getByTestId('wallet-topup'));
    fireEvent.click(screen.getByTestId('wallet-see-all'));
    expect([onWithdraw, onTopUp, onSeeAll].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('opens the card when the card entry point is wired', async () => {
    const onOpenCard = vi.fn();
    mount(handlers(), screenUnderTest({ onOpenCard }));
    await waitFor(() => expect(screen.getByTestId('wallet-card')).toBeTruthy());
    fireEvent.click(screen.getByTestId('wallet-card'));
    expect(onOpenCard).toHaveBeenCalledTimes(1);
  });

  it('shows the pause reason and disables Withdraw when withdrawals are frozen', async () => {
    mount(
      handlers({
        wallet: () => json({ ...WALLET, notices: [{ scope: 'withdrawals', message_key: 'x' }] }),
      }),
      screenUnderTest(),
    );
    await waitFor(() => expect(screen.getByTestId('wallet-notice-withdrawals')).toBeTruthy());
    expect(screen.getByTestId('wallet-notice-withdrawals').textContent).toContain(
      'Your money is safe',
    );
    expect((screen.getByTestId('wallet-withdraw') as HTMLButtonElement).disabled).toBe(true);
  });

  it('asks a level 0 seller to verify, and says nothing is wrong with the zero balance', async () => {
    const onVerify = vi.fn();
    mount(handlers(), screenUnderTest({ onVerify }), { level: 'L0' });
    await waitFor(() => expect(screen.getByTestId('wallet-verify')).toBeTruthy());
    fireEvent.click(screen.getByTestId('wallet-verify-action'));
    expect(onVerify).toHaveBeenCalledTimes(1);
  });

  it('suggests what happens next when there are no transactions', async () => {
    mount(handlers({ entries: () => json({ items: [], next_cursor: null }) }), screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('recent-empty')).toBeTruthy());
    expect(screen.getByTestId('recent-empty').textContent).toContain('When someone pays you');
  });

  it('keeps the balances when the recent list fails, and retries only the list', async () => {
    let n = 0;
    const fetchMock = handlers({
      entries: () =>
        ++n === 1 ? problem(500, 'internal_error') : json({ items: [entry(1)], next_cursor: null }),
    });
    mount(fetchMock, screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('recent-error')).toBeTruthy());
    expect(screen.getByTestId('balance-EUR')).toBeTruthy();
    fireEvent.click(screen.getByTestId('retry-recent'));
    await waitFor(() => expect(screen.getByTestId(`wallet-entry-${entry(1).id}`)).toBeTruthy());
    expect(calls(fetchMock, 'GET', '/v1/wallet')).toHaveLength(1);
  });

  it('says the money is safe offline, then retries', async () => {
    let n = 0;
    const ok = handlers();
    const fetchMock = vi.fn(async (input: Request) => {
      if (new URL(input.url).pathname === '/v1/wallet' && ++n === 1)
        throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('wallet-error')).toBeTruthy());
    expect(screen.getByTestId('wallet-error').textContent).toContain('Your money is safe');
    fireEvent.click(screen.getByTestId('retry-wallet'));
    await waitFor(() => expect(screen.getByTestId('balance-EUR')).toBeTruthy());
  });

  it('sends the seller back to sign-in when the token is refused', async () => {
    mount(handlers({ wallet: () => problem(401, 'unauthenticated') }), screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French, and in darija with right-to-left layout and Western digits', async () => {
    const fr = mount(handlers(), screenUnderTest(), { lang: 'fr' });
    await waitFor(() => expect(screen.getByText('Portefeuille')).toBeTruthy());
    expect(screen.getByTestId('balance-available-EUR').textContent).toMatch(/126,80/);
    fr.unmount();
    mount(handlers(), screenUnderTest(), { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByText('المحفظة')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('balance-available-EUR').textContent).not.toMatch(/[٠-٩]/);
  });
});

describe('Convert sheet', () => {
  it('asks for a quote and shows the rate, its source, the fee and what you receive', async () => {
    const fetchMock = handlers();
    await openQuote(fetchMock);
    const [request] = calls(fetchMock, 'POST', '/v1/wallet/fx-quotes');
    expect(await request?.clone().json()).toEqual({ direction: 'EUR_TO_TND', source_minor: 5000 });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(screen.getByTestId('convert-rate').textContent).toContain('1 EUR = 3.4000 TND');
    expect(screen.getByTestId('convert-fee').textContent).toContain('0.850');
    expect(screen.getByTestId('convert-receive').textContent).toContain('169.150');
    expect(screen.getByText('Our bank partner')).toBeTruthy();
    expect(screen.getByTestId('convert-timer').textContent).toContain('30');
  });

  it('checks the amount against Available before asking for a quote', async () => {
    const fetchMock = handlers();
    mount(fetchMock, screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('wallet-convert')).toBeTruthy());
    fireEvent.click(screen.getByTestId('wallet-convert'));
    await waitFor(() => expect(screen.getByTestId('convert-amount')).toBeTruthy());
    fireEvent.change(screen.getByTestId('convert-amount'), { target: { value: '9999' } });
    fireEvent.click(screen.getByTestId('convert-get-quote'));
    expect(screen.getByText('This is more than your Available balance.')).toBeTruthy();
    expect(calls(fetchMock, 'POST', '/v1/wallet/fx-quotes')).toHaveLength(0);
    fireEvent.change(screen.getByTestId('convert-amount'), { target: { value: '50' } });
    expect(screen.queryByText('This is more than your Available balance.')).toBeNull();
  });

  it('confirms with step-up and the grant, then shows what was converted and refreshes the wallet', async () => {
    const fetchMock = handlers();
    await openQuote(fetchMock);
    fireEvent.click(screen.getByTestId('convert-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('convert-done')).toBeTruthy());
    const [request] = calls(fetchMock, 'POST', '/v1/wallet/conversions');
    expect(request?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(await request?.clone().json()).toEqual({ quote_id: QUOTE.id });
    await waitFor(() =>
      expect(calls(fetchMock, 'GET', '/v1/wallet').length).toBeGreaterThanOrEqual(2),
    );
  });

  it('goes back to a new quote when the server says the quote expired', async () => {
    const fetchMock = handlers({ conversion: () => problem(409, 'quote_expired') });
    await openQuote(fetchMock);
    fireEvent.click(screen.getByTestId('convert-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('convert-error')).toBeTruthy());
    expect(screen.getByTestId('convert-error').textContent).toContain('No money moved');
    expect(screen.getByTestId('convert-get-quote')).toBeTruthy();
  });

  it('stops offering the quote after 30 seconds and asks for a new one', async () => {
    await openQuote(handlers());
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 31_000);
    // The one-second tick notices the clock.
    await waitFor(() => expect(screen.getByTestId('convert-expired')).toBeTruthy(), {
      timeout: 3000,
    });
    expect(screen.queryByTestId('convert-confirm')).toBeNull();
    expect(screen.getByTestId('convert-new-quote')).toBeTruthy();
  });

  it('says nothing was converted when the quote cannot be fetched offline', async () => {
    const ok = handlers();
    const fetchMock = vi.fn(async (input: Request) => {
      if (new URL(input.url).pathname === '/v1/wallet/fx-quotes')
        throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, screenUnderTest());
    await waitFor(() => expect(screen.getByTestId('wallet-convert')).toBeTruthy());
    fireEvent.click(screen.getByTestId('wallet-convert'));
    await waitFor(() => expect(screen.getByTestId('convert-amount')).toBeTruthy());
    fireEvent.change(screen.getByTestId('convert-amount'), { target: { value: '50' } });
    fireEvent.click(screen.getByTestId('convert-get-quote'));
    await waitFor(() => expect(screen.getByTestId('convert-error')).toBeTruthy());
    expect(screen.getByTestId('convert-error').textContent).toContain('Nothing was converted');
  });
});
