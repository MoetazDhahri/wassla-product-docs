import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WithdrawScreen } from '../src/features/wallet/WithdrawScreen';
import {
  ACCOUNT,
  PAYOUT_ID,
  WALLET,
  api,
  calls,
  json,
  mount,
  on,
  problem,
  stepUpHandlers,
} from './wallet-helpers';

afterEach(cleanup);

const PAYOUT = {
  id: PAYOUT_ID,
  payout_account_id: ACCOUNT.id,
  amount_minor: 5000,
  currency: 'EUR',
  status: 'REQUESTED',
  failure_message_key: null,
  requested_at: '2026-12-05T19:40:00Z',
  paid_at: null,
};

function base(
  options: {
    wallet?: unknown;
    accounts?: unknown;
    payout?: () => Response | Promise<Response>;
  } = {},
) {
  return api(
    on('GET', '/v1/wallet', () => json(options.wallet ?? WALLET)),
    on('GET', '/v1/kyc/payout-accounts', () => json({ items: options.accounts ?? [ACCOUNT] })),
    on('POST', '/v1/payouts', options.payout ?? (() => json(PAYOUT, 201))),
    ...stepUpHandlers(),
  );
}

function type(testID: string, value: string) {
  fireEvent.change(screen.getByTestId(testID), { target: { value } });
}

async function reachSheet(fetchMock: ReturnType<typeof vi.fn>) {
  mount(fetchMock, <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
  await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());
}

describe('WithdrawScreen', () => {
  it('shows Available, the masked bank account and the minimum', async () => {
    mount(base(), <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());
    expect(screen.getByTestId('withdraw-available').textContent).toContain('€126.80');
    expect(screen.getByTestId('withdraw-rib').textContent).toBe('TN59 **** **** **** 1234');
    expect(screen.getByText('Minimum withdrawal: €5.00.')).toBeTruthy();
  });

  it('checks the amount on blur and clears the message as soon as it is valid', async () => {
    mount(base(), <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-amount')).toBeTruthy());

    type('withdraw-amount', '2');
    fireEvent.blur(screen.getByTestId('withdraw-amount'));
    expect(screen.getByText('The minimum is €5.00.')).toBeTruthy();

    type('withdraw-amount', '500');
    fireEvent.blur(screen.getByTestId('withdraw-amount'));
    expect(screen.getByText('This is more than your Available balance.')).toBeTruthy();

    type('withdraw-amount', '20');
    expect(screen.queryByText('This is more than your Available balance.')).toBeNull();
  });

  it('does not open the sheet or call the API for an invalid amount', async () => {
    const fetchMock = base();
    mount(fetchMock, <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-review')).toBeTruthy());
    type('withdraw-amount', 'abc');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    expect(screen.getByText('Enter an amount like 50 or 50.5.')).toBeTruthy();
    expect(screen.queryByTestId('withdraw-sheet')).toBeNull();
    expect(calls(fetchMock, 'POST', '/v1/payouts')).toHaveLength(0);
  });

  it('confirms with step-up, then sends the payout with the grant and an Idempotency-Key', async () => {
    const onDone = vi.fn();
    const fetchMock = base();
    mount(fetchMock, <WithdrawScreen onDone={onDone} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());

    type('withdraw-amount', '50');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    await waitFor(() => expect(screen.getByTestId('withdraw-sheet')).toBeTruthy());
    expect(screen.getByTestId('withdraw-confirm-amount').textContent).toContain('€50.00');
    expect(screen.getByTestId('withdraw-confirm-rib').textContent).toContain('1234');

    fireEvent.click(screen.getByTestId('withdraw-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    expect(screen.getByTestId('step-up-destination').textContent).toContain('+216 ** *** 421');
    type('step-up-code', '482913');
    fireEvent.click(screen.getByTestId('step-up-confirm'));

    await waitFor(() => expect(onDone).toHaveBeenCalledWith(PAYOUT_ID));
    const [request] = calls(fetchMock, 'POST', '/v1/payouts');
    expect(request?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(await request?.clone().json()).toEqual({
      payout_account_id: ACCOUNT.id,
      amount_minor: 5000,
      currency: 'EUR',
    });
  });

  it('says the code is wrong, keeps the sheet and sends nothing', async () => {
    const fetchMock = base();
    mount(fetchMock, <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());
    type('withdraw-amount', '50');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    await waitFor(() => expect(screen.getByTestId('withdraw-confirm')).toBeTruthy());
    fireEvent.click(screen.getByTestId('withdraw-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());

    type('step-up-code', '12');
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    expect(screen.getByText('Enter the 6 digits.')).toBeTruthy();

    type('step-up-code', '111111');
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-verify-error')).toBeTruthy());
    expect(screen.getByTestId('step-up-verify-error').textContent).toContain(
      'That code is not right',
    );
    expect(calls(fetchMock, 'POST', '/v1/payouts')).toHaveLength(0);
  });

  it('reuses the Idempotency-Key and the grant when the same withdrawal is retried', async () => {
    let attempts = 0;
    const fetchMock = base({
      payout: () => (++attempts === 1 ? problem(500, 'internal_error') : json(PAYOUT, 201)),
    });
    const onDone = vi.fn();
    mount(fetchMock, <WithdrawScreen onDone={onDone} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());
    type('withdraw-amount', '50');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    await waitFor(() => expect(screen.getByTestId('withdraw-confirm')).toBeTruthy());
    fireEvent.click(screen.getByTestId('withdraw-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    type('step-up-code', '482913');
    fireEvent.click(screen.getByTestId('step-up-confirm'));

    await waitFor(() => expect(screen.getByTestId('withdraw-sheet-error')).toBeTruthy());
    expect(screen.getByTestId('withdraw-sheet-error').textContent).toContain(
      'No money left your wallet',
    );

    fireEvent.click(screen.getByTestId('withdraw-confirm'));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(PAYOUT_ID));
    const sent = calls(fetchMock, 'POST', '/v1/payouts');
    expect(sent).toHaveLength(2);
    expect(sent[1]?.headers.get('Idempotency-Key')).toBe(sent[0]?.headers.get('Idempotency-Key'));
    // The grant is still good, so the seller is not asked again.
    expect(calls(fetchMock, 'POST', '/v1/auth/step-up/challenge')).toHaveLength(1);
  });

  it('explains a refused withdrawal in words that say the money did not move', async () => {
    const fetchMock = base({ payout: () => problem(409, 'insufficient_balance') });
    await reachSheet(fetchMock);
    type('withdraw-amount', '50');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    await waitFor(() => expect(screen.getByTestId('withdraw-confirm')).toBeTruthy());
    fireEvent.click(screen.getByTestId('withdraw-confirm'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    type('step-up-code', '482913');
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('withdraw-sheet-error')).toBeTruthy());
    expect(screen.getByTestId('withdraw-sheet-error').textContent).toContain('No money moved');
  });

  it('sends the seller to add a bank account when none is verified', async () => {
    const onAddBank = vi.fn();
    mount(base({ accounts: [] }), <WithdrawScreen onDone={vi.fn()} onAddBank={onAddBank} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-no-rib')).toBeTruthy());
    expect((screen.getByTestId('withdraw-review') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('withdraw-add-bank'));
    expect(onAddBank).toHaveBeenCalledTimes(1);
  });

  it('blocks a RIB changed in the last 24 hours and says when it can be used', async () => {
    mount(
      base({ accounts: [{ ...ACCOUNT, usable_from: '2099-01-01T10:00:00Z' }] }),
      <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByTestId('withdraw-waiting')).toBeTruthy());
    expect(screen.getByTestId('withdraw-waiting').textContent).toContain('1 Jan 2099');
    expect((screen.getByTestId('withdraw-review') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the pause reason and blocks withdrawing while withdrawals are frozen', async () => {
    mount(
      base({ wallet: { ...WALLET, notices: [{ scope: 'withdrawals', message_key: 'x' }] } }),
      <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByTestId('withdraw-frozen')).toBeTruthy());
    expect((screen.getByTestId('withdraw-review') as HTMLButtonElement).disabled).toBe(true);
  });

  it('takes TND in millimes and checks the 15 TND minimum', async () => {
    const fetchMock = base();
    mount(fetchMock, <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-currency-TND')).toBeTruthy());
    fireEvent.click(screen.getByTestId('withdraw-currency-TND'));
    expect(screen.getByTestId('withdraw-available').textContent).toContain('261.120');
    type('withdraw-amount', '10.5');
    fireEvent.blur(screen.getByTestId('withdraw-amount'));
    expect(screen.getByText(/The minimum is .*15\.000/)).toBeTruthy();
    type('withdraw-amount', '20.125');
    fireEvent.click(screen.getByTestId('withdraw-review'));
    await waitFor(() => expect(screen.getByTestId('withdraw-confirm-amount')).toBeTruthy());
    expect(screen.getByTestId('withdraw-confirm-amount').textContent).toContain('20.125');
  });

  it('says the wallet is safe offline, then retries', async () => {
    let calls1 = 0;
    const ok = base();
    const fetchMock = vi.fn(async (input: Request) => {
      if (++calls1 === 1) throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('withdraw-error')).toBeTruthy());
    expect(screen.getByTestId('withdraw-error').textContent).toContain('Your money is safe');
    fireEvent.click(screen.getByTestId('retry-withdraw'));
    await waitFor(() => expect(screen.getByTestId('withdraw-rib')).toBeTruthy());
  });

  it('renders in French and darija with the right direction', async () => {
    const fr = mount(base(), <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />, {
      lang: 'fr',
    });
    await waitFor(() => expect(screen.getByText('Retrait minimum : 5,00 €.')).toBeTruthy());
    fr.unmount();
    mount(base(), <WithdrawScreen onDone={vi.fn()} onAddBank={vi.fn()} />, { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByText('اسحب فلوس')).toBeTruthy());
    expect(screen.getByTestId('withdraw-available').textContent).toMatch(/126[.,]80/);
    expect(screen.getByTestId('withdraw-available').textContent).not.toMatch(/[٠-٩]/);
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
