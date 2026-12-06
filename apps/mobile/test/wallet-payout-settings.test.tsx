import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PayoutSettingsScreen } from '../src/features/wallet/PayoutSettingsScreen';
import {
  ACCOUNT,
  ACCOUNT_ID,
  SELLER_ID,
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

const PROFILE = {
  id: SELLER_ID,
  display_name: 'Hamdi',
  activity_type: 'clothing',
  governorate: 'Tunis',
  language: 'en',
  currency: 'EUR',
  kyc_level: 'L2',
  notification_preferences: { push: true, sms: true, email: false },
};

function handlers(
  options: {
    accounts?: unknown[];
    auto?: () => Response;
    wallet?: unknown;
    me?: () => Response;
  } = {},
) {
  return api(
    on('GET', '/v1/me', () => json(PROFILE)),
    on('PATCH', '/v1/me', options.me ?? (() => json({ ...PROFILE, currency: 'TND' }))),
    on('GET', '/v1/wallet', () => json(options.wallet ?? WALLET)),
    on('GET', '/v1/kyc/payout-accounts', () => json({ items: options.accounts ?? [ACCOUNT] })),
    on(
      'PUT',
      '/v1/wallet/auto-payout',
      options.auto ??
        (() =>
          json({
            enabled: true,
            currency: 'EUR',
            threshold_minor: 30000,
            payout_account_id: ACCOUNT_ID,
          })),
    ),
    ...stepUpHandlers(),
  );
}

async function ready(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
  mount(fetchMock, <PayoutSettingsScreen onChangeBank={vi.fn()} />, { lang });
  await waitFor(() => expect(screen.getByTestId('payout-rib')).toBeTruthy());
}

async function stepUp() {
  await waitFor(() => expect(screen.getByTestId('step-up-code')).toBeTruthy());
  fireEvent.change(screen.getByTestId('step-up-code'), { target: { value: '482913' } });
  fireEvent.click(screen.getByTestId('step-up-confirm'));
}

describe('PayoutSettingsScreen', () => {
  it('shows the masked bank account, the receive currency and the minimum withdrawal', async () => {
    await ready(handlers());
    expect(screen.getByTestId('payout-rib').textContent).toBe('TN59 **** **** **** 1234');
    expect(screen.getByTestId('payout-minimum').textContent).toContain('€5.00');
    expect(screen.getByTestId('payout-auto-toggle').getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByTestId('payout-threshold')).toBeNull();
  });

  it('hands over to the bank account screen for "Change bank account"', async () => {
    const onChangeBank = vi.fn();
    mount(handlers(), <PayoutSettingsScreen onChangeBank={onChangeBank} />);
    await waitFor(() => expect(screen.getByTestId('payout-change-bank')).toBeTruthy());
    fireEvent.click(screen.getByTestId('payout-change-bank'));
    expect(onChangeBank).toHaveBeenCalledTimes(1);
  });

  it('turns auto-payout on with a threshold, after step-up, and sends the grant', async () => {
    const fetchMock = handlers();
    await ready(fetchMock);
    fireEvent.click(screen.getByTestId('payout-auto-toggle'));
    fireEvent.change(screen.getByTestId('payout-threshold'), { target: { value: '300' } });
    fireEvent.click(screen.getByTestId('payout-save'));
    await stepUp();
    await waitFor(() => expect(screen.getByTestId('payout-settings-saved')).toBeTruthy());
    const [request] = calls(fetchMock, 'PUT', '/v1/wallet/auto-payout');
    expect(request?.headers.get('X-Step-Up-Grant')).toBe('sg_test_grant');
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(await request?.clone().json()).toEqual({
      enabled: true,
      currency: 'EUR',
      threshold_minor: 30000,
      payout_account_id: ACCOUNT_ID,
    });
    // The server's answer is read back.
    await waitFor(() =>
      expect(calls(fetchMock, 'GET', '/v1/wallet').length).toBeGreaterThanOrEqual(2),
    );
  });

  it('saves the receive currency through the profile', async () => {
    const fetchMock = handlers();
    await ready(fetchMock);
    fireEvent.click(screen.getByTestId('payout-currency-TND'));
    expect(screen.getByTestId('payout-minimum').textContent).toContain('15.000');
    fireEvent.click(screen.getByTestId('payout-save'));
    await waitFor(() => expect(screen.getByTestId('payout-settings-saved')).toBeTruthy());
    const [request] = calls(fetchMock, 'PATCH', '/v1/me');
    expect(await request?.clone().json()).toEqual({ currency: 'TND' });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    // Nothing about auto-payout changed, so no step-up was needed.
    expect(calls(fetchMock, 'POST', '/v1/auth/step-up/challenge')).toHaveLength(0);
  });

  it('checks the threshold on blur and clears the message once it is valid', async () => {
    const fetchMock = handlers();
    await ready(fetchMock);
    fireEvent.click(screen.getByTestId('payout-auto-toggle'));
    fireEvent.change(screen.getByTestId('payout-threshold'), { target: { value: '12x' } });
    fireEvent.blur(screen.getByTestId('payout-threshold'));
    expect(screen.getByText('Enter an amount like 50 or 50.5.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('payout-threshold'), { target: { value: '12' } });
    expect(screen.queryByText('Enter an amount like 50 or 50.5.')).toBeNull();
    fireEvent.change(screen.getByTestId('payout-threshold'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('payout-save'));
    expect(screen.getByText('Enter an amount.')).toBeTruthy();
    expect(calls(fetchMock, 'PUT', '/v1/wallet/auto-payout')).toHaveLength(0);
  });

  it('does not allow auto-payout without a verified bank account', async () => {
    mount(handlers({ accounts: [] }), <PayoutSettingsScreen onChangeBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('payout-no-rib')).toBeTruthy());
    expect(screen.getByTestId('payout-auto-needs-rib')).toBeTruthy();
    expect(screen.getByTestId('payout-auto-toggle').getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps the form and says nothing changed when the save is refused, then retries with the same key', async () => {
    let n = 0;
    const fetchMock = handlers({
      auto: () =>
        ++n === 1
          ? problem(500, 'internal_error')
          : json({
              enabled: true,
              currency: 'EUR',
              threshold_minor: 30000,
              payout_account_id: ACCOUNT_ID,
            }),
    });
    await ready(fetchMock);
    fireEvent.click(screen.getByTestId('payout-auto-toggle'));
    fireEvent.change(screen.getByTestId('payout-threshold'), { target: { value: '300' } });
    fireEvent.click(screen.getByTestId('payout-save'));
    await stepUp();
    await waitFor(() => expect(screen.getByTestId('payout-settings-save-error')).toBeTruthy());
    expect(screen.getByTestId('payout-settings-save-error').textContent).toContain(
      'Nothing changed',
    );
    fireEvent.click(screen.getByTestId('payout-save'));
    await waitFor(() => expect(screen.getByTestId('payout-settings-saved')).toBeTruthy());
    const sent = calls(fetchMock, 'PUT', '/v1/wallet/auto-payout');
    expect(sent[1]?.headers.get('Idempotency-Key')).toBe(sent[0]?.headers.get('Idempotency-Key'));
  });

  it('says nothing changed offline, then loads on retry', async () => {
    let n = 0;
    const ok = handlers();
    const fetchMock = vi.fn(async (input: Request) => {
      if (++n === 1) throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, <PayoutSettingsScreen onChangeBank={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('payout-settings-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('retry-payout-settings'));
    await waitFor(() => expect(screen.getByTestId('payout-rib')).toBeTruthy());
  });

  it('renders in French and in darija', async () => {
    mount(handlers(), <PayoutSettingsScreen onChangeBank={vi.fn()} />, { lang: 'fr' });
    await waitFor(() => expect(screen.getByText('Changer de compte bancaire')).toBeTruthy());
    cleanup();
    mount(handlers(), <PayoutSettingsScreen onChangeBank={vi.fn()} />, { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByText('بدّل الحساب البنكي')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
