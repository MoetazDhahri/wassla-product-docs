import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReceiptScreen } from '../src/features/wallet/ReceiptScreen';
import { clearReceiptCache, rememberConversion } from '../src/features/wallet/receipt-cache';
import { PAYOUT_ID, api, calls, entry, json, mount, on, problem } from './wallet-helpers';

beforeEach(clearReceiptCache);
afterEach(cleanup);

const PAYOUT = (overrides: Record<string, unknown> = {}) => ({
  id: PAYOUT_ID,
  payout_account_id: '018f1a00-0000-7000-8000-000000000030',
  amount_minor: 5000,
  currency: 'EUR',
  status: 'SENT',
  failure_message_key: null,
  requested_at: '2026-12-05T19:40:00Z',
  paid_at: null,
  ...overrides,
});

const PAYOUT_ENTRY = entry(1, {
  kind: 'payout',
  direction: 'debit',
  amount_minor: 5000,
  balance_after_minor: 2680,
  reference: { type: 'payout', id: PAYOUT_ID },
});

function history(items: unknown[], extra: ReturnType<typeof on>[] = []) {
  return api(
    ...extra,
    on('GET', '/v1/wallet/transactions', () => json({ items, next_cursor: null })),
  );
}

describe('ReceiptScreen', () => {
  it('explains a pending withdrawal: amount, status in words, expected time and reference', async () => {
    const fetchMock = history(
      [PAYOUT_ENTRY],
      [on('GET', `/v1/payouts/${PAYOUT_ID}`, () => json(PAYOUT()))],
    );
    mount(fetchMock, <ReceiptScreen id={PAYOUT_ENTRY.id} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('receipt-body')).toBeTruthy());
    expect(screen.getByTestId('receipt-type').textContent).toBe('Withdrawal');
    expect(screen.getByTestId('receipt-amount').textContent).toContain('− €50.00');
    expect(screen.getByTestId('receipt-status').textContent).toContain('Pending');
    expect(screen.getByTestId('receipt-pending').textContent).toContain('1 to 2 working days');
    expect(screen.getByTestId('receipt-balance-after').textContent).toContain('€26.80');
    expect(screen.getByTestId('receipt-reference').textContent).toContain(PAYOUT_ENTRY.id);
    expect(screen.getByTestId('receipt-date').textContent).toContain('5 Dec 2026');
  });

  it('shows the reason and the next step when a withdrawal failed', async () => {
    const failedEntry = entry(2, {
      kind: 'payout_failed',
      reference: { type: 'payout', id: PAYOUT_ID },
    });
    mount(
      history(
        [failedEntry],
        [
          on('GET', `/v1/payouts/${PAYOUT_ID}`, () =>
            json(PAYOUT({ status: 'FAILED', failure_message_key: 'error.payout_failed' })),
          ),
        ],
      ),
      <ReceiptScreen id={failedEntry.id} onBack={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByTestId('receipt-failed')).toBeTruthy());
    expect(screen.getByTestId('receipt-status').textContent).toContain('Failed');
    expect(screen.getByTestId('receipt-failed').textContent).toContain(
      'back in your Available balance',
    );
    expect(screen.getByTestId('receipt-failed').textContent).toContain('try again');
  });

  it('opens a just-requested withdrawal by its payout id', async () => {
    const fetchMock = api(
      on('GET', `/v1/payouts/${PAYOUT_ID}`, () =>
        json(PAYOUT({ status: 'PAID', paid_at: '2026-12-06T09:10:00Z' })),
      ),
    );
    mount(fetchMock, <ReceiptScreen id={PAYOUT_ID} kind="payout" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('receipt-body')).toBeTruthy());
    expect(screen.getByTestId('receipt-status').textContent).toContain('Paid to your bank');
    expect(calls(fetchMock, 'GET', '/v1/wallet/transactions')).toHaveLength(0);
  });

  it('links an order line to its order', async () => {
    const onOpenOrder = vi.fn();
    mount(
      history([entry(3)]),
      <ReceiptScreen id={entry(3).id} onBack={vi.fn()} onOpenOrder={onOpenOrder} />,
    );
    await waitFor(() => expect(screen.getByTestId('receipt-open-order')).toBeTruthy());
    fireEvent.click(screen.getByTestId('receipt-open-order'));
    expect(onOpenOrder).toHaveBeenCalledWith('018f1a00-0000-7000-8000-000000000040');
    expect(screen.getByTestId('receipt-status').textContent).toContain('Completed');
  });

  it('shows the rate, fee and amounts of a conversion made in this session', async () => {
    const conversion = {
      id: '018f1a00-0000-7000-8000-000000000022',
      quote_id: '018f1a00-0000-7000-8000-000000000021',
      direction: 'EUR_TO_TND' as const,
      source_minor: 5000,
      target_minor: 169150,
      rate_micro: 3400000,
      fee_minor: 850,
      status: 'COMPLETED' as const,
      created_at: '2026-12-05T19:40:00Z',
    };
    rememberConversion(conversion);
    const row = entry(4, {
      kind: 'conversion',
      direction: 'credit',
      currency: 'TND',
      amount_minor: 169150,
      reference: { type: 'conversion', id: conversion.id },
    });
    mount(history([row]), <ReceiptScreen id={row.id} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('receipt-conversion')).toBeTruthy());
    expect(screen.getByTestId('receipt-rate').textContent).toContain('1 EUR = 3.4000 TND');
    expect(screen.getByTestId('receipt-fee').textContent).toContain('0.850');
  });

  it('still shows the receipt when the extra payout details cannot load', async () => {
    mount(
      history(
        [PAYOUT_ENTRY],
        [on('GET', `/v1/payouts/${PAYOUT_ID}`, () => problem(500, 'internal_error'))],
      ),
      <ReceiptScreen id={PAYOUT_ENTRY.id} onBack={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByTestId('receipt-detail-missing')).toBeTruthy());
    expect(screen.getByTestId('receipt-amount').textContent).toContain('€50.00');
  });

  it('shares a text summary, and says so when sharing fails', async () => {
    const shareText = vi.fn(async () => false);
    mount(
      history([entry(3)]),
      <ReceiptScreen id={entry(3).id} onBack={vi.fn()} shareText={shareText} />,
    );
    await waitFor(() => expect(screen.getByTestId('receipt-share')).toBeTruthy());
    fireEvent.click(screen.getByTestId('receipt-share'));
    await waitFor(() => expect(screen.getByTestId('receipt-note')).toBeTruthy());
    expect((shareText.mock.calls[0] as unknown as [string])[0]).toContain(entry(3).id);
  });

  it('says what happened when the movement cannot be found', async () => {
    mount(history([]), <ReceiptScreen id="missing" onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('receipt-error')).toBeTruthy());
    expect(screen.getByTestId('receipt-error').textContent).toContain('could not find');
  });

  it('says the money is safe offline, then retries', async () => {
    let n = 0;
    const ok = history([entry(3)]);
    const fetchMock = vi.fn(async (input: Request) => {
      if (++n === 1) throw new TypeError('fetch failed');
      return ok(input);
    });
    mount(fetchMock, <ReceiptScreen id={entry(3).id} onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByTestId('receipt-error')).toBeTruthy());
    expect(screen.getByTestId('receipt-error').textContent).toContain('Your transactions are safe');
    fireEvent.click(screen.getByTestId('retry-receipt'));
    await waitFor(() => expect(screen.getByTestId('receipt-body')).toBeTruthy());
  });

  it('goes back', async () => {
    const onBack = vi.fn();
    mount(history([entry(3)]), <ReceiptScreen id={entry(3).id} onBack={onBack} />);
    fireEvent.click(screen.getByTestId('receipt-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('renders in French and in darija', async () => {
    const fr = mount(history([entry(3)]), <ReceiptScreen id={entry(3).id} onBack={vi.fn()} />, {
      lang: 'fr',
    });
    await waitFor(() => expect(screen.getByText('Partager le reçu')).toBeTruthy());
    fr.unmount();
    mount(history([entry(3)]), <ReceiptScreen id={entry(3).id} onBack={vi.fn()} />, {
      lang: 'ar-TN',
    });
    await waitFor(() => expect(screen.getByText('شارك الوصل')).toBeTruthy());
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('receipt-amount').textContent).not.toMatch(/[٠-٩]/);
  });
});
