import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CollectionsScreen } from '../src/features/collections/CollectionsScreen';
import { bodyOf, callsTo, fakeApi, json, mount, problem } from './books-harness';

afterEach(cleanup);

const BATCH = '018f1a00-0000-7000-8000-000000000801';
const SALMA = '018f1a00-0000-7000-8000-000000000821';
const KARIM = '018f1a00-0000-7000-8000-000000000822';

function item(id: string, name: string, minor: number, days: number, currency = 'EUR') {
  return {
    counterparty_id: id,
    name,
    amount_due_minor: minor,
    currency,
    days_overdue: days,
    channel: id === SALMA ? 'WHATSAPP' : 'SMS',
  };
}

function batch(overrides: Record<string, unknown> = {}) {
  return {
    id: BATCH,
    state: 'PENDING_APPROVAL',
    created_at: '2026-12-05T17:40:00Z',
    expires_at: '2026-12-06T17:40:00Z',
    items: [item(SALMA, 'Salma B.', 4500, 12), item(KARIM, 'Karim T.', 2000, 5)],
    ...overrides,
  };
}

const INSIDE = () => new Date('2026-12-05T10:00:00Z'); // 11:00 in Tunisia
const OUTSIDE = () => new Date('2026-12-05T20:30:00Z'); // 21:30 in Tunisia

function show(
  fetchMock: ReturnType<typeof vi.fn>,
  options: { now?: () => Date; lang?: 'en' | 'fr' | 'ar-TN' } = {},
) {
  const onBack = vi.fn();
  const onOpenCustomer = vi.fn();
  mount(
    fetchMock,
    <CollectionsScreen
      batchId={BATCH}
      onBack={onBack}
      onOpenCustomer={onOpenCustomer}
      now={options.now ?? INSIDE}
    />,
    options.lang ?? 'en',
  );
  return { onBack, onOpenCustomer };
}

function api(b: unknown = batch(), approve?: Parameters<typeof fakeApi>[0][string]) {
  return fakeApi({
    'GET /v1/collections/batches': () => json({ items: [b], next_cursor: null }),
    ...(approve ? { [`POST /v1/collections/batches/${BATCH}/approve`]: approve } : {}),
  });
}

describe('CollectionsScreen (SC-34)', () => {
  it('shows the customers, amounts, days overdue, channel, the rules and the standard message', async () => {
    show(api());
    await waitFor(() => expect(screen.getByTestId('batch-items')).toBeTruthy());
    const salma = screen.getByTestId(`batch-item-${SALMA}`).textContent ?? '';
    expect(salma).toContain('Salma B.');
    expect(salma).toContain('€45.00');
    expect(salma).toContain('Days overdue: 12');
    expect(salma).toContain('WhatsApp');
    expect(screen.getByTestId(`batch-item-${KARIM}`).textContent).toContain('SMS');
    expect(screen.getByTestId('batch-rules').textContent).toContain('1 reminder every 3 days');
    expect(screen.getByTestId('batch-rules').textContent).toContain('3 reminders in total');
    expect(screen.getByTestId('batch-message-text').textContent).toContain('friendly reminder');
    expect(screen.getByTestId('batch-state').textContent).toContain('Waiting for your approval');
    expect(screen.getByTestId('batch-approve').textContent).toBe('Approve and send (2)');
  });

  it('says reminders are sent now inside 08:00 to 20:00 and at 08:00 outside it', async () => {
    show(api(), { now: INSIDE });
    await waitFor(() => expect(screen.getByTestId('batch-window')).toBeTruthy());
    expect(screen.getByTestId('batch-window').textContent).toContain('sent now');
    cleanup();
    show(api(), { now: OUTSIDE });
    await waitFor(() => expect(screen.getByTestId('batch-window')).toBeTruthy());
    expect(screen.getByTestId('batch-window').textContent).toContain(
      'outside 08:00 to 20:00. Approved reminders will be sent at 08:00.',
    );
  });

  it('approves the batch leaving out the customers the seller removed, with a key reused on retry', async () => {
    let attempts = 0;
    const fetchMock = api(batch(), () => {
      attempts += 1;
      return attempts === 1 ? problem(500, 'internal') : json(batch({ state: 'APPROVED' }));
    });
    const { onBack } = show(fetchMock, { now: OUTSIDE });
    await waitFor(() => expect(screen.getByTestId(`toggle-${KARIM}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`toggle-${KARIM}`));
    expect(screen.getByTestId(`removed-${KARIM}`).textContent).toContain('Left out');
    expect(screen.getByTestId('batch-approve').textContent).toBe('Approve and send (1)');

    fireEvent.click(screen.getByTestId('batch-approve'));
    await waitFor(() => expect(screen.getByTestId('batch-approve-error')).toBeTruthy());
    expect(screen.getByTestId('batch-approve-error').textContent).toContain('Nothing changed');
    // The removal is still in place after the failure.
    expect(screen.getByTestId(`removed-${KARIM}`)).toBeTruthy();

    fireEvent.click(screen.getByTestId('batch-approve'));
    await waitFor(() => expect(screen.getByTestId('batch-approved')).toBeTruthy());
    expect(screen.getByTestId('batch-approved').textContent).toContain('Reminders to send: 1');
    expect(screen.getByTestId('batch-approved').textContent).toContain('08:00');

    const [first, second] = callsTo(fetchMock, 'POST', `/v1/collections/batches/${BATCH}/approve`);
    expect(await bodyOf(second!)).toEqual({ excluded_counterparty_ids: [KARIM] });
    expect(second!.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    fireEvent.click(screen.getByTestId('batch-done'));
    expect(onBack).toHaveBeenCalled();
  });

  it('puts a removed customer back and refuses to approve with nobody left', async () => {
    const fetchMock = api(batch(), () => json(batch({ state: 'APPROVED' })));
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId(`toggle-${SALMA}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId(`toggle-${SALMA}`));
    fireEvent.click(screen.getByTestId(`toggle-${KARIM}`));
    expect(screen.getByTestId('batch-none-left').textContent).toContain('removed every customer');
    expect((screen.getByTestId('batch-approve') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('batch-approve'));
    expect(callsTo(fetchMock, 'POST', `/v1/collections/batches/${BATCH}/approve`)).toHaveLength(0);

    fireEvent.click(screen.getByTestId(`toggle-${SALMA}`));
    expect(screen.queryByTestId(`removed-${SALMA}`)).toBeNull();
    expect((screen.getByTestId('batch-approve') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps currencies apart in the totals', async () => {
    show(
      api(
        batch({
          items: [item(SALMA, 'Salma B.', 4500, 12), item(KARIM, 'Karim T.', 25000, 5, 'TND')],
        }),
      ),
    );
    await waitFor(() => expect(screen.getByTestId('batch-items')).toBeTruthy());
    const text = document.body.textContent ?? '';
    expect(text).toContain('€45.00');
    expect(text).toContain('25.000');
    expect(text).not.toContain('70.00');
  });

  it('shows the no-eligible-customer state when the batch is empty', async () => {
    const { onBack } = show(api(batch({ items: [] })));
    await waitFor(() => expect(screen.getByTestId('batch-empty')).toBeTruthy());
    expect(screen.getByTestId('batch-empty').textContent).toContain('No customer has an overdue');
    expect(screen.queryByTestId('batch-approve')).toBeNull();
    fireEvent.click(screen.getByTestId('batch-empty-back'));
    expect(onBack).toHaveBeenCalled();
  });

  it('does not offer approval for a batch that is no longer waiting', async () => {
    show(api(batch({ state: 'SENT' })));
    await waitFor(() => expect(screen.getByTestId('batch-not-pending')).toBeTruthy());
    expect(screen.getByTestId('batch-state').textContent).toContain('Sent');
    expect(screen.queryByTestId('batch-approve')).toBeNull();
    expect(screen.queryByTestId(`toggle-${SALMA}`)).toBeNull();
  });

  it('explains an expired batch without blaming the seller', async () => {
    show(api(batch(), () => problem(409, 'collection_batch_expired')));
    await waitFor(() => expect(screen.getByTestId('batch-approve')).toBeTruthy());
    fireEvent.click(screen.getByTestId('batch-approve'));
    await waitFor(() => expect(screen.getByTestId('batch-approve-error')).toBeTruthy());
    expect(screen.getByTestId('batch-approve-error').textContent).toBe(
      'This batch expired and nothing was sent. A new batch will be proposed.',
    );
  });

  it('shows not available, an error with retry and the offline words', async () => {
    show(
      fakeApi({
        'GET /v1/collections/batches': () => json({ items: [], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('batch-error')).toBeTruthy());
    expect(screen.getByTestId('batch-error').textContent).toBe(
      'This batch of reminders is not available.',
    );
    cleanup();

    let fail = true;
    show(
      fakeApi({
        'GET /v1/collections/batches': () =>
          fail ? problem(500, 'internal') : json({ items: [batch()], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('retry-batch')).toBeTruthy());
    fail = false;
    fireEvent.click(screen.getByTestId('retry-batch'));
    await waitFor(() => expect(screen.getByTestId('batch-items')).toBeTruthy());
    cleanup();

    show(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('batch-error')).toBeTruthy());
    expect(screen.getByTestId('batch-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('batch-loading')).toBeNull();
  });

  it('says nothing was sent when approving without internet', async () => {
    let online = true;
    const fetchMock = vi.fn(async (input: Request) => {
      if (!online) throw new TypeError('Failed to fetch');
      return json({ items: [batch()], next_cursor: null }, input.method === 'GET' ? 200 : 200);
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('batch-approve')).toBeTruthy());
    online = false;
    fireEvent.click(screen.getByTestId('batch-approve'));
    await waitFor(() => expect(screen.getByTestId('batch-approve-error')).toBeTruthy());
    expect(screen.getByTestId('batch-approve-error').textContent).toContain('were not sent');
  });

  it('renders in French and darija, right-to-left for darija', async () => {
    show(api(), { lang: 'fr' });
    await waitFor(() => expect(screen.getByTestId('batch-items')).toBeTruthy());
    expect(screen.getByText('Rappels de paiement')).toBeTruthy();
    expect(screen.getByTestId('batch-approve').textContent).toBe('Approuver et envoyer (2)');
    cleanup();
    show(api(), { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByTestId('batch-items')).toBeTruthy());
    expect(screen.getByText('تذكيرات الخلاص')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    // Times and amounts keep Western digits.
    expect(screen.getByTestId('batch-window').textContent).toMatch(/08:00/);
  });
});
