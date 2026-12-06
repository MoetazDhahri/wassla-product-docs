import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShipScreen } from '../src/features/fulfilment/ShipScreen';
import {
  NOW,
  ORDER_ID,
  fakeApi,
  json,
  mount,
  order,
  orderRoutes,
  photoPicker,
  problem,
  stubStoragePut,
  click,
} from './fulfilment-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SHIPPED_ORDER = order({ state: 'SHIPPED' });

function screenUnder(api: ReturnType<typeof fakeApi>, extra: Record<string, unknown> = {}) {
  const onDone = vi.fn();
  mount(
    api.mock,
    <ShipScreen
      orderId={ORDER_ID}
      onBack={vi.fn()}
      onDone={onDone}
      pickPhoto={photoPicker()}
      now={NOW}
      {...extra}
    />,
  );
  return { onDone };
}

async function fillAll() {
  await waitFor(() => expect(screen.getByTestId('ship-confirm')).toBeTruthy());
  await click('ship-carrier-ARAMEX');
  fireEvent.change(screen.getByTestId('ship-tracking'), { target: { value: '1234567890' } });
  await click('ship-parcel-add');
  await waitFor(() =>
    expect(screen.getByTestId('ship-check-parcel').textContent).toContain('Done'),
  );
  await click('ship-receipt-add');
  await waitFor(() =>
    expect(screen.getByTestId('ship-check-receipt').textContent).toContain('Done'),
  );
}

describe('ShipScreen (SC-17)', () => {
  it('shows the ship-by date with time left, the checklist, and a disabled button that lists what is missing', async () => {
    const api = fakeApi(orderRoutes(order()));
    screenUnder(api);

    await waitFor(() => expect(screen.getByTestId('ship-deadline')).toBeTruthy());
    expect(screen.getByTestId('ship-deadline').textContent).toBe(
      'Ship by 10 Dec 2026, 19:12, 4 days left',
    );
    expect(screen.queryByTestId('ship-late')).toBeNull();
    const confirm = screen.getByTestId('ship-confirm');
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    // Each item says its state in words, not colour alone.
    expect(screen.getByTestId('ship-check-carrier').textContent).toContain('Missing');
    expect(screen.getByTestId('ship-missing').textContent).toBe(
      'Still missing: Carrier, Tracking number, Photo of the parcel, Photo of the shipping receipt',
    );
  });

  it('says the 5 days have passed when the ship-by date is behind', async () => {
    const api = fakeApi(orderRoutes(order()));
    screenUnder(api, { now: new Date('2026-12-12T09:00:00Z').getTime() });
    await waitFor(() => expect(screen.getByTestId('ship-late')).toBeTruthy());
    expect(screen.getByTestId('ship-deadline').textContent).toContain('Time is up');
  });

  it('suggests insurance only above 100 euros', async () => {
    const api = fakeApi(orderRoutes(order({ total_minor: 12000 })));
    screenUnder(api);
    await waitFor(() => expect(screen.getByTestId('ship-insurance')).toBeTruthy());
    expect(screen.getByTestId('ship-insurance').textContent).toContain('€100.00');
    cleanup();

    const exactly = fakeApi(orderRoutes(order({ total_minor: 10000 })));
    screenUnder(exactly);
    await waitFor(() => expect(screen.getByTestId('ship-confirm')).toBeTruthy());
    expect(screen.queryByTestId('ship-insurance')).toBeNull();
  });

  it('enables Confirm shipment when all four items exist and sends them with one Idempotency-Key', async () => {
    stubStoragePut();
    const api = fakeApi({
      ...orderRoutes(order()),
      [`POST /v1/orders/${ORDER_ID}/shipment`]: () => json(SHIPPED_ORDER),
    });
    const { onDone } = screenUnder(api);
    await fillAll();

    expect(screen.queryByTestId('ship-missing')).toBeNull();
    await click('ship-confirm');
    await waitFor(() => expect(screen.getByTestId('ship-done')).toBeTruthy());

    const post = api.calls.find((call) => call.path === `/v1/orders/${ORDER_ID}/shipment`);
    expect(post?.body).toEqual({
      carrier: 'ARAMEX',
      tracking_number: '1234567890',
      photo_upload_ids: [
        '018f1a00-0000-7000-8000-000000000901',
        '018f1a00-0000-7000-8000-000000000902',
      ],
    });
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(post?.headers.get('Accept-Language')).toBe('en');
    const intents = api.calls.filter((call) => call.path === '/v1/uploads/intents');
    expect(intents.map((call) => call.body.purpose)).toEqual(['shipping_proof', 'shipping_proof']);

    await click('ship-open-order');
    expect(onDone).toHaveBeenCalledWith(ORDER_ID);
  });

  it('checks the tracking number on blur and clears the message as soon as it is valid', async () => {
    const api = fakeApi(orderRoutes(order()));
    screenUnder(api);
    await waitFor(() => expect(screen.getByTestId('ship-tracking')).toBeTruthy());

    const field = screen.getByTestId('ship-tracking');
    fireEvent.change(field, { target: { value: '12' } });
    expect(screen.queryByText(/Enter the tracking number/)).toBeNull();
    fireEvent.blur(field);
    expect(screen.getByText(/Enter the tracking number from your receipt/)).toBeTruthy();
    fireEvent.change(field, { target: { value: '1234' } });
    expect(screen.queryByText(/Enter the tracking number/)).toBeNull();
  });

  it('keeps a photo whose upload failed, says why, and uploads it again with the same key', async () => {
    const put = stubStoragePut();
    put.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const api = fakeApi(orderRoutes(order()));
    screenUnder(api);
    await waitFor(() => expect(screen.getByTestId('ship-parcel-add')).toBeTruthy());

    await click('ship-parcel-add');
    await waitFor(() => expect(screen.getByTestId('ship-parcel-retry')).toBeTruthy());
    expect(screen.getByTestId('ship-parcel-photo-1-status').textContent).toContain(
      'The photo was not uploaded. Nothing was sent. Try again.',
    );
    expect(screen.getByTestId('ship-check-parcel').textContent).toContain('Missing');

    await click('ship-parcel-retry');
    await waitFor(() =>
      expect(screen.getByTestId('ship-check-parcel').textContent).toContain('Done'),
    );
    const intents = api.calls.filter((call) => call.path === '/v1/uploads/intents');
    expect(intents).toHaveLength(2);
    expect(intents[1]?.headers.get('Idempotency-Key')).toBe(
      intents[0]?.headers.get('Idempotency-Key'),
    );
  });

  it('reuses the Idempotency-Key when the seller retries the same shipment', async () => {
    stubStoragePut();
    let attempts = 0;
    const api = fakeApi({
      ...orderRoutes(order()),
      [`POST /v1/orders/${ORDER_ID}/shipment`]: () => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal_error') : json(SHIPPED_ORDER);
      },
    });
    screenUnder(api);
    await fillAll();

    await click('ship-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('ship-error').textContent).toBe(
        'The shipment was not saved. The order is unchanged and your money is safe. Try again.',
      ),
    );
    // Input is preserved.
    expect((screen.getByTestId('ship-tracking') as HTMLInputElement).value).toBe('1234567890');

    await click('ship-confirm');
    await waitFor(() => expect(screen.getByTestId('ship-done')).toBeTruthy());
    const posts = api.calls.filter((call) => call.path === `/v1/orders/${ORDER_ID}/shipment`);
    expect(posts).toHaveLength(2);
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'));
  });

  it('says Needs internet when the shipment cannot be sent, and keeps the photos', async () => {
    stubStoragePut();
    let attempts = 0;
    const api = fakeApi({
      ...orderRoutes(order()),
      [`POST /v1/orders/${ORDER_ID}/shipment`]: () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError('fetch failed');
        return json(SHIPPED_ORDER);
      },
    });
    screenUnder(api);
    await fillAll();

    await click('ship-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('ship-confirm').textContent).toContain('Needs internet'),
    );
    expect(screen.getByTestId('ship-error').textContent).toContain('No internet');
    expect(screen.getByTestId('ship-check-parcel').textContent).toContain('Done');
    expect(screen.getByTestId('ship-check-receipt').textContent).toContain('Done');

    await click('ship-confirm');
    await waitFor(() => expect(screen.getByTestId('ship-done')).toBeTruthy());
  });

  it('explains a refusal because the order already moved on', async () => {
    stubStoragePut();
    const api = fakeApi({
      ...orderRoutes(order()),
      [`POST /v1/orders/${ORDER_ID}/shipment`]: () => problem(409, 'state_conflict'),
    });
    screenUnder(api);
    await fillAll();
    await click('ship-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('ship-error').textContent).toContain('cannot be shipped now'),
    );
  });

  it('does not offer shipping for an order that is not waiting for it', async () => {
    const api = fakeApi(orderRoutes(order({ state: 'SHIPPED' })));
    const { onDone } = screenUnder(api);
    await waitFor(() => expect(screen.getByTestId('ship-not-waiting')).toBeTruthy());
    expect(screen.queryByTestId('ship-confirm')).toBeNull();
    await click('ship-open-order');
    expect(onDone).toHaveBeenCalledWith(ORDER_ID);
  });

  it('retries a failed load, and says the order is safe when offline', async () => {
    let calls = 0;
    const api = fakeApi({
      [`GET /v1/orders/${ORDER_ID}`]: () => {
        calls += 1;
        if (calls === 1) throw new TypeError('fetch failed');
        return json(order());
      },
      [`GET /v1/orders/${ORDER_ID}/events`]: () => json({ items: [], next_cursor: null }),
    });
    screenUnder(api);
    expect(screen.getByTestId('ship-loading')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('ship-load-error').textContent).toBe(
        'No internet. Your orders are safe. Try again when you are online.',
      ),
    );
    await click('ship-retry-load');
    await waitFor(() => expect(screen.getByTestId('ship-confirm')).toBeTruthy());
  });

  it('sends the seller to sign-in when the token is refused', async () => {
    const api = fakeApi({
      [`GET /v1/orders/${ORDER_ID}`]: () => problem(401, 'unauthenticated'),
      [`GET /v1/orders/${ORDER_ID}/events`]: () => problem(401, 'unauthenticated'),
    });
    screenUnder(api);
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French and darija with Western digits, right-to-left for darija', async () => {
    const api = fakeApi(orderRoutes(order({ total_minor: 12000 })));
    mount(
      api.mock,
      <ShipScreen
        orderId={ORDER_ID}
        onBack={vi.fn()}
        onDone={vi.fn()}
        now={NOW}
        pickPhoto={photoPicker()}
      />,
      'fr',
    );
    await waitFor(() => expect(screen.getByTestId('ship-deadline')).toBeTruthy());
    expect(screen.getByText('Ajouter l’expédition')).toBeTruthy();
    expect(screen.getByTestId('ship-deadline').textContent).toContain('4 jours restants');
    cleanup();

    mount(
      fakeApi(orderRoutes(order({ total_minor: 12000 }))).mock,
      <ShipScreen
        orderId={ORDER_ID}
        onBack={vi.fn()}
        onDone={vi.fn()}
        now={NOW}
        pickPhoto={photoPicker()}
      />,
      'ar-TN',
    );
    await waitFor(() => expect(screen.getByTestId('ship-deadline')).toBeTruthy());
    expect(screen.getByText('زيد معلومات الشحن')).toBeTruthy();
    expect(screen.getByTestId('ship-deadline').textContent).not.toMatch(/[٠-٩]/);
    expect(screen.getByTestId('ship-insurance').textContent).toMatch(/100[.,]00/);
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    // The carrier choice is a labelled group of tabs with a selected state.
    await click('ship-carrier-DHL');
    expect(screen.getByTestId('ship-carrier-DHL').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('ship-carrier').getAttribute('aria-label')).toBe('شركة الشحن');
  });
});
