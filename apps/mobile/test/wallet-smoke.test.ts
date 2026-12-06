import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  createFxQuote,
  createPayout,
  fetchPayoutAccounts,
  fetchWallet,
  fetchWalletEntries,
  putAutoPayout,
  startStepUp,
} from '../src/features/wallet/wallet-api';

/**
 * Smoke run against the Prism mock. Skipped unless WALLET_SMOKE_PORT is set:
 * `WALLET_SMOKE_PORT=4021 vitest run test/wallet-smoke`.
 */
const port = process.env['WALLET_SMOKE_PORT'];

describe.skipIf(!port)('wallet operations against the Prism mock', () => {
  const client = () =>
    createWasslaClient({ baseUrl: `http://127.0.0.1:${port}`, accessToken: 'x' });

  it('reads the wallet, history and payout accounts in the shape the screens expect', async () => {
    const wallet = await fetchWallet(client(), 'en');
    expect(wallet.ok && wallet.value.balances.length).toBeGreaterThan(0);
    const page = await fetchWalletEntries(client(), 'en', { limit: 5 });
    expect(page.ok && page.items[0]?.kind).toBeTruthy();
    const accounts = await fetchPayoutAccounts(client(), 'en');
    expect(accounts.ok && accounts.value[0]?.iban_masked).toContain('****');
  });

  it('quotes, withdraws, saves auto-payout and starts step-up', async () => {
    const quote = await createFxQuote(
      client(),
      'en',
      { direction: 'EUR_TO_TND', source_minor: 5000 },
      'smoke-key-0001',
    );
    expect(quote.ok && quote.value.expires_at).toBeTruthy();
    const payout = await createPayout(
      client(),
      'en',
      {
        payout_account_id: '018f1a00-0000-7000-8000-000000000030',
        amount_minor: 5000,
        currency: 'EUR',
      },
      'sg_demo',
      'smoke-key-0002',
    );
    expect(payout.ok && payout.value.status).toBe('REQUESTED');
    const auto = await putAutoPayout(
      client(),
      'en',
      {
        enabled: true,
        currency: 'EUR',
        threshold_minor: 20000,
        payout_account_id: '018f1a00-0000-7000-8000-000000000030',
      },
      'sg_demo',
      'smoke-key-0003',
    );
    expect(auto.ok && auto.value.enabled).toBe(true);
    const challenge = await startStepUp(client(), 'en', 'wallet_payout', 'smoke-key-0004');
    expect(challenge.ok && challenge.value.methods).toContain('otp');
  });
});
