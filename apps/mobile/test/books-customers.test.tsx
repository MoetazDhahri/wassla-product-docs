import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CustomerScreen } from '../src/features/customers/CustomerScreen';
import { CustomersScreen } from '../src/features/customers/CustomersScreen';
import { bodyOf, callsTo, entry, fakeApi, json, mount, problem } from './books-harness';

afterEach(cleanup);

const CID = '018f1a00-0000-7000-8000-000000000821';
const BATCH = '018f1a00-0000-7000-8000-000000000801';

function customer(overrides: Record<string, unknown> = {}) {
  return {
    id: CID,
    kind: 'customer',
    name: 'Salma B.',
    phone: '+216 20 000 000',
    note: 'Pays at month end',
    balances: [{ currency: 'EUR', amount_minor: 4500 }],
    created_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function batch(items: unknown[]) {
  return {
    id: BATCH,
    state: 'PENDING_APPROVAL',
    created_at: '2026-12-05T19:40:00Z',
    expires_at: '2026-12-06T19:40:00Z',
    items,
  };
}

const OVERDUE = {
  counterparty_id: CID,
  name: 'Salma B.',
  amount_due_minor: 4500,
  currency: 'EUR',
  days_overdue: 12,
  channel: 'WHATSAPP',
};

function type(testID: string, value: string) {
  fireEvent.change(screen.getByTestId(testID), { target: { value } });
}

describe('CustomersScreen (SC-32)', () => {
  function show(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
    const onOpen = vi.fn();
    const onAdd = vi.fn();
    const onOpenBatch = vi.fn();
    mount(
      fetchMock,
      <CustomersScreen onOpen={onOpen} onAdd={onAdd} onOpenBatch={onOpenBatch} />,
      lang,
    );
    return { onOpen, onAdd, onOpenBatch };
  }

  function api(items: unknown[], batches: unknown[] = []) {
    return fakeApi({
      'GET /v1/counterparties': () => json({ items, next_cursor: null }),
      'GET /v1/collections/batches': () => json({ items: batches, next_cursor: null }),
    });
  }

  it('lists customers with the amount due, one line per currency, and opens one', async () => {
    const both = customer({
      id: 'c2',
      name: 'Karim',
      balances: [
        { currency: 'EUR', amount_minor: 1000 },
        { currency: 'TND', amount_minor: 25000 },
      ],
    });
    const clear = customer({ id: 'c3', name: 'Nour', balances: [] });
    const { onOpen } = show(api([customer(), both, clear]));
    await waitFor(() => expect(screen.getByTestId(`customer-${CID}`)).toBeTruthy());
    expect(screen.getByTestId(`due-${CID}-EUR`).textContent).toBe('€45.00');
    expect(screen.getByTestId('due-c2-EUR').textContent).toBe('€10.00');
    expect(screen.getByTestId('due-c2-TND').textContent).toContain('25.000');
    expect(screen.getByTestId(`customer-chip-${CID}`).textContent).toContain('Amount due');
    expect(screen.getByTestId('customer-chip-c3').textContent).toContain('Nothing due');
    fireEvent.click(screen.getByTestId(`customer-${CID}`));
    expect(onOpen).toHaveBeenCalledWith(CID);
  });

  it('asks only for customers, not suppliers', async () => {
    const fetchMock = api([customer()]);
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId(`customer-${CID}`)).toBeTruthy());
    expect(
      new URL(callsTo(fetchMock, 'GET', '/v1/counterparties')[0]!.url).searchParams.get('kind'),
    ).toBe('customer');
  });

  it('offers to review the proposed reminders', async () => {
    const { onOpenBatch } = show(api([customer()], [batch([OVERDUE])]));
    await waitFor(() => expect(screen.getByTestId('customers-reminders')).toBeTruthy());
    expect(screen.getByTestId('customers-reminders').textContent).toContain('this batch: 1');
    fireEvent.click(screen.getByTestId('customers-review-reminders'));
    expect(onOpenBatch).toHaveBeenCalledWith(BATCH);
  });

  it('shows the empty state with an Add a customer button', async () => {
    const { onAdd } = show(api([]));
    await waitFor(() => expect(screen.getByTestId('customers-empty')).toBeTruthy());
    expect(screen.getByTestId('customers-empty').textContent).toContain(
      'No customers yet. Add the people you sell to.',
    );
    fireEvent.click(screen.getByTestId('customers-empty-add'));
    expect(onAdd).toHaveBeenCalled();
  });

  it('shows an error with retry and the offline words', async () => {
    let fail = true;
    show(
      fakeApi({
        'GET /v1/counterparties': () =>
          fail ? problem(500, 'internal') : json({ items: [customer()], next_cursor: null }),
        'GET /v1/collections/batches': () => json({ items: [], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('customers-error')).toBeTruthy());
    fail = false;
    fireEvent.click(screen.getByTestId('retry-customers'));
    await waitFor(() => expect(screen.getByTestId(`customer-${CID}`)).toBeTruthy());
    cleanup();
    show(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('customers-error')).toBeTruthy());
    expect(screen.getByTestId('customers-error').textContent).toContain('No internet');
  });

  it('renders in French and darija, right-to-left for darija', async () => {
    show(api([customer()]), 'fr');
    await waitFor(() => expect(screen.getByTestId(`customer-${CID}`)).toBeTruthy());
    expect(screen.getByText('Clients')).toBeTruthy();
    cleanup();
    show(api([customer()]), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId(`customer-${CID}`)).toBeTruthy());
    expect(screen.getByText('الحرفاء')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('CustomerScreen (SC-33)', () => {
  function show(fetchMock: ReturnType<typeof vi.fn>, id = CID, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
    const onBack = vi.fn();
    const onOpenBatch = vi.fn();
    mount(
      fetchMock,
      <CustomerScreen customerId={id} onBack={onBack} onOpenBatch={onOpenBatch} />,
      lang,
    );
    return { onBack, onOpenBatch };
  }

  function api(batches: unknown[], purchases: unknown[] = []) {
    return fakeApi({
      'GET /v1/counterparties': () => json({ items: [customer()], next_cursor: null }),
      'GET /v1/collections/batches': () => json({ items: batches, next_cursor: null }),
      'GET /v1/books/entries': () => json({ items: purchases, next_cursor: null }),
    });
  }

  const SALE = entry({
    id: '018f1a00-0000-7000-8000-000000000090',
    kind: 'income',
    category_code: 'INC-PROD',
    title: 'Chemise',
    amount_minor: 7000,
    counterparty_id: CID,
  });
  const OTHER = entry({
    id: '018f1a00-0000-7000-8000-000000000091',
    kind: 'income',
    category_code: 'INC-PROD',
    title: 'Not this customer',
    counterparty_id: 'someone-else',
  });

  it('shows contact, amount due, the overdue item and only this customer purchases', async () => {
    const { onOpenBatch } = show(api([batch([OVERDUE])], [SALE, OTHER]));
    await waitFor(() => expect(screen.getByTestId('customer-title')).toBeTruthy());
    expect(screen.getByTestId('customer-contact').textContent).toContain('+216 20 000 000');
    expect(screen.getByTestId('balance-due-EUR').textContent).toBe('€45.00');
    await waitFor(() => expect(screen.getByTestId('overdue-item')).toBeTruthy());
    expect(screen.getByTestId('overdue-item').textContent).toContain('Days overdue: 12');
    await waitFor(() => expect(screen.getByTestId(`purchase-${SALE.id}`)).toBeTruthy());
    expect(screen.getByTestId(`purchase-${SALE.id}`).textContent).toContain('€70.00');
    expect(screen.queryByTestId(`purchase-${OTHER.id}`)).toBeNull();

    fireEvent.click(screen.getByTestId('customer-send-reminder'));
    expect(onOpenBatch).toHaveBeenCalledWith(BATCH);
    expect(screen.queryByTestId('reminder-hidden-reason')).toBeNull();
  });

  it('hides Send reminder and says why when nothing is overdue', async () => {
    show(api([]));
    await waitFor(() => expect(screen.getByTestId('reminder-hidden-reason')).toBeTruthy());
    expect(screen.getByTestId('reminder-hidden-reason').textContent).toBe(
      'Nothing is overdue for this customer, so there is no reminder to send.',
    );
    expect(screen.queryByTestId('customer-send-reminder')).toBeNull();
  });

  it('does not offer a reminder for a customer that is only in another customer batch', async () => {
    show(api([batch([{ ...OVERDUE, counterparty_id: 'someone-else' }])]));
    await waitFor(() => expect(screen.getByTestId('reminder-hidden-reason')).toBeTruthy());
    expect(screen.queryByTestId('customer-send-reminder')).toBeNull();
  });

  it('says payments cannot be recorded yet instead of offering a button that does nothing', async () => {
    show(api([]));
    await waitFor(() => expect(screen.getByTestId('customer-payments')).toBeTruthy());
    expect(screen.getByTestId('payment-unavailable').textContent).toContain('cannot be recorded');
    expect((screen.getByTestId('customer-add-payment') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps the page usable when the purchases fail, with their own retry', async () => {
    let fail = true;
    show(
      fakeApi({
        'GET /v1/counterparties': () => json({ items: [customer()], next_cursor: null }),
        'GET /v1/collections/batches': () => json({ items: [], next_cursor: null }),
        'GET /v1/books/entries': () =>
          fail ? problem(500, 'internal') : json({ items: [SALE], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('purchases-error')).toBeTruthy());
    expect(screen.getByTestId('customer-title')).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByTestId('retry-purchases'));
    await waitFor(() => expect(screen.getByTestId(`purchase-${SALE.id}`)).toBeTruthy());
  });

  it('shows not available for an unknown customer and the offline words', async () => {
    show(api([]), 'nobody');
    await waitFor(() => expect(screen.getByTestId('customer-error')).toBeTruthy());
    expect(screen.getByTestId('customer-error').textContent).toBe(
      'This customer is not available.',
    );
    cleanup();
    show(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('customer-error')).toBeTruthy());
    expect(screen.getByTestId('customer-error').textContent).toContain('No internet');
  });

  it('adds a customer with a key reused on retry and validates the name', async () => {
    let attempts = 0;
    const fetchMock = fakeApi({
      'POST /v1/counterparties': (_request, body) => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal') : json(customer(body ?? {}), 201);
      },
    });
    const { onBack } = show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('customer-name')).toBeTruthy());
    fireEvent.blur(screen.getByTestId('customer-name'));
    expect(screen.getByText('Enter the customer’s name.')).toBeTruthy();
    type('customer-name', 'Claire Martin');
    expect(screen.queryByText('Enter the customer’s name.')).toBeNull();
    type('customer-phone', '+33 6 12 34 56 78');

    fireEvent.click(screen.getByTestId('customer-save'));
    await waitFor(() => expect(screen.getByTestId('customer-save-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('customer-save'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const [first, second] = callsTo(fetchMock, 'POST', '/v1/counterparties');
    expect(await bodyOf(second!)).toEqual({
      kind: 'customer',
      name: 'Claire Martin',
      phone: '+33 6 12 34 56 78',
    });
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
  });

  it('renders in French and darija, right-to-left for darija', async () => {
    show(api([]), CID, 'fr');
    await waitFor(() => expect(screen.getByTestId('reminder-hidden-reason')).toBeTruthy());
    expect(screen.getAllByText('Montant dû').length).toBeGreaterThan(0);
    cleanup();
    show(api([]), CID, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('reminder-hidden-reason')).toBeTruthy());
    expect(screen.getByTestId('reminder-hidden-reason').textContent).toContain('تذكير');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
