import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopUpScreen } from '../src/features/wallet/TopUpScreen';
import { api, calls, json, mount, on, problem, stepUpHandlers } from './wallet-helpers';

afterEach(cleanup);

const TOPUP = {
  id: '018f1a00-0000-7000-8000-000000000020',
  status: 'AWAITING_TRANSFER',
  currency: 'EUR',
  expected_amount_minor: 20000,
  received_amount_minor: null,
  instructions: {
    beneficiary_name: 'Wassla Client Funds (Simulation)',
    bank_name: 'Simulated bank',
    iban: 'FR76 3000 6000 0112 3456 7890 189',
    bic: 'SIMFRPPXXX',
    reference: 'WSL-4F9K2',
  },
  created_at: '2026-12-05T19:40:00Z',
  expires_at: '2026-12-12T19:40:00Z',
};

function handlers(create: () => Response = () => json(TOPUP, 201), status?: () => Response) {
  return api(
    on('POST', '/v1/wallet/topups', create),
    on(
      'GET',
      `/v1/wallet/topups/${TOPUP.id}`,
      status ?? (() => json({ ...TOPUP, status: 'RECEIVED', received_amount_minor: 20000 })),
    ),
    ...stepUpHandlers(),
  );
}

async function getDetails(
  fetchMock: ReturnType<typeof vi.fn>,
  props: Parameters<typeof TopUpScreen>[0] = {},
) {
  mount(fetchMock, <TopUpScreen {...props} />);
  fireEvent.change(screen.getByTestId('topup-amount'), { target: { value: '200' } });
  fireEvent.click(screen.getByTestId('topup-submit'));
  await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
  fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
  fireEvent.click(screen.getByTestId('step-up-confirm'));
  await waitFor(() => expect(screen.getByTestId('topup-instructions')).toBeTruthy());
}

describe('TopUpScreen', () => {
  it('is locked below level 2 with the reason and a way to verify', () => {
    const onVerify = vi.fn();
    mount(handlers(), <TopUpScreen onVerify={onVerify} />, { level: 'L1' });
    expect(screen.getByTestId('topup-locked').textContent).toContain('level 2');
    expect(screen.queryByTestId('topup-submit')).toBeNull();
    fireEvent.click(screen.getByTestId('topup-verify'));
    expect(onVerify).toHaveBeenCalledTimes(1);
  });

  it('creates the top-up with step-up and shows the bank details and the reference', async () => {
    const fetchMock = handlers();
    await getDetails(fetchMock);
    const [request] = calls(fetchMock, 'POST', '/v1/wallet/topups');
    expect(request?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(await request?.clone().json()).toEqual({
      currency: 'EUR',
      expected_amount_minor: 20000,
    });
    expect(screen.getByTestId('topup-iban').textContent).toContain('FR76 3000 6000');
    expect(screen.getByTestId('topup-reference').textContent).toContain('WSL-4F9K2');
    expect(screen.getByTestId('topup-own-name').textContent).toContain('your own name');
    expect(screen.getByTestId('topup-status').textContent).toContain('Waiting for your transfer');
  });

  it('copies the reference and the account number, and says so', async () => {
    const copyText = vi.fn(async () => true);
    await getDetails(handlers(), { copyText });
    fireEvent.click(screen.getByTestId('topup-copy-reference'));
    await waitFor(() =>
      expect(screen.getByTestId('topup-note').textContent).toContain('Reference copied'),
    );
    expect(copyText).toHaveBeenCalledWith('WSL-4F9K2');
    fireEvent.click(screen.getByTestId('topup-copy-account'));
    await waitFor(() =>
      expect(screen.getByTestId('topup-note').textContent).toContain('Account number copied'),
    );
    expect(copyText).toHaveBeenLastCalledWith('FR76 3000 6000 0112 3456 7890 189');
  });

  it('says so when copying is not possible, and shares the instructions', async () => {
    const shareText = vi.fn(async () => true);
    await getDetails(handlers(), { copyText: async () => false, shareText });
    fireEvent.click(screen.getByTestId('topup-copy-reference'));
    await waitFor(() =>
      expect(screen.getByTestId('topup-note').textContent).toContain('Press and hold'),
    );
    fireEvent.click(screen.getByTestId('topup-share'));
    await waitFor(() => expect(shareText).toHaveBeenCalledTimes(1));
    expect((shareText.mock.calls[0] as unknown as [string])[0]).toContain('WSL-4F9K2');
  });

  it('checks the transfer status', async () => {
    const fetchMock = handlers();
    await getDetails(fetchMock);
    fireEvent.click(screen.getByTestId('topup-check'));
    await waitFor(() =>
      expect(screen.getByTestId('topup-status').textContent).toContain('Transfer received'),
    );
    expect(screen.getByTestId('topup-received').textContent).toContain('€200.00');
  });

  it('shows the simulation button only in the sandbox and labels it as a simulation', async () => {
    const simulate = vi.fn(async () => undefined);
    await getDetails(handlers(), { sandbox: true, onSimulateTransfer: simulate });
    expect(screen.getByText('Simulation only. No real money moves.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('topup-simulate'));
    await waitFor(() => expect(simulate).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('topup-status').textContent).toContain('Transfer received'),
    );
  });

  it('hides the simulation button outside the sandbox', async () => {
    await getDetails(handlers(), { onSimulateTransfer: vi.fn(async () => undefined) });
    expect(screen.queryByTestId('topup-simulate')).toBeNull();
  });

  it('checks the expected amount on blur and does not ask for step-up for a bad one', async () => {
    const fetchMock = handlers();
    mount(fetchMock, <TopUpScreen />);
    fireEvent.change(screen.getByTestId('topup-amount'), { target: { value: '12x' } });
    fireEvent.blur(screen.getByTestId('topup-amount'));
    expect(screen.getByText('Enter an amount like 50 or 50.5.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('topup-amount'), { target: { value: '12' } });
    expect(screen.queryByText('Enter an amount like 50 or 50.5.')).toBeNull();
    fireEvent.change(screen.getByTestId('topup-amount'), { target: { value: '12x' } });
    fireEvent.click(screen.getByTestId('topup-submit'));
    expect(calls(fetchMock, 'POST', '/v1/auth/step-up/challenge')).toHaveLength(0);
  });

  it('explains a refusal in words that say no money moved, and keeps the form', async () => {
    const fetchMock = handlers(() => problem(403, 'kyc_level_required'));
    mount(fetchMock, <TopUpScreen />);
    fireEvent.click(screen.getByTestId('topup-submit'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('topup-error')).toBeTruthy());
    expect(screen.getByTestId('topup-error').textContent).toContain('No money moved');
    expect(screen.getByTestId('topup-submit')).toBeTruthy();
  });

  it('says nothing moved when offline', async () => {
    const ok = handlers();
    const fetchMock = vi.fn(async (input: Request) => {
      if (new URL(input.url).pathname === '/v1/wallet/topups') throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, <TopUpScreen />);
    fireEvent.click(screen.getByTestId('topup-submit'));
    await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
    fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
    fireEvent.click(screen.getByTestId('step-up-confirm'));
    await waitFor(() => expect(screen.getByTestId('topup-error')).toBeTruthy());
    expect(screen.getByTestId('topup-error').textContent).toContain('No internet');
  });

  it('renders in French and in darija', async () => {
    const fr = mount(handlers(), <TopUpScreen />, { lang: 'fr' });
    expect(screen.getByText('Obtenir les coordonnées bancaires')).toBeTruthy();
    fr.unmount();
    mount(handlers(), <TopUpScreen />, { lang: 'ar-TN' });
    expect(screen.getByText('جيب معلومات البنك')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
