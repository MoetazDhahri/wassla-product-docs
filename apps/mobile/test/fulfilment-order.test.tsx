import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrderDetailScreen } from '../src/features/orders/OrderDetailScreen';
import {
  DISPUTE_ID,
  NOW,
  ORDER_ID,
  PAID_EVENTS,
  dispute,
  fakeApi,
  json,
  mount,
  order,
  orderEvent,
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

const DECLARE = `POST /v1/orders/${ORDER_ID}/delivery-declaration`;

const SHIPPED_EVENTS = [
  ...PAID_EVENTS,
  orderEvent(3, 'order.shipped', 'seller', '2026-12-06T08:00:00Z', {
    carrier: 'ARAMEX',
    tracking_number: '1234567890',
  }),
];

function detail(
  api: ReturnType<typeof fakeApi>,
  props: Partial<Parameters<typeof OrderDetailScreen>[0]> = {},
  lang: 'en' | 'fr' | 'ar-TN' = 'en',
) {
  mount(
    api.mock,
    <OrderDetailScreen
      orderId={ORDER_ID}
      onBack={vi.fn()}
      pickPhoto={photoPicker()}
      now={NOW}
      {...props}
    />,
    lang,
  );
}

describe('Order detail: shipping link and proof', () => {
  it('offers "Add shipping details" for a paid order and shows the ship-by date', async () => {
    const onShip = vi.fn();
    detail(fakeApi(orderRoutes(order())), { onShip });
    await waitFor(() => expect(screen.getByTestId('order-ship')).toBeTruthy());
    expect(screen.getByTestId('order-ship-by').textContent).toBe(
      'Ship by 10 Dec 2026, 19:12, 4 days left',
    );
    await click('order-ship');
    expect(onShip).toHaveBeenCalledWith(ORDER_ID);
  });

  it('shows no shipping link when it is not wired, or the order is not paid', async () => {
    detail(fakeApi(orderRoutes(order())));
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
    expect(screen.queryByTestId('order-ship')).toBeNull();
    cleanup();

    detail(fakeApi(orderRoutes(order({ state: 'RELEASED' }))), { onShip: vi.fn() });
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
    expect(screen.queryByTestId('order-ship')).toBeNull();
  });

  it('shows the shipping proof with carrier and tracking number when the order has them', async () => {
    detail(fakeApi(orderRoutes(order({ state: 'SHIPPED' }), SHIPPED_EVENTS)));
    await waitFor(() => expect(screen.getByTestId('order-shipping-proof')).toBeTruthy());
    const proof = screen.getByTestId('order-shipping-proof').textContent ?? '';
    expect(proof).toContain('Marked as shipped on 6 Dec 2026, 09:00');
    expect(proof).toContain('Aramex');
    expect(proof).toContain('1234567890');
  });

  it('shows the proof with only the date when the event carries no details', async () => {
    const events = [
      ...PAID_EVENTS,
      orderEvent(3, 'order.shipped', 'seller', '2026-12-06T08:00:00Z'),
    ];
    detail(fakeApi(orderRoutes(order({ state: 'SHIPPED' }), events)));
    await waitFor(() => expect(screen.getByTestId('order-shipping-proof')).toBeTruthy());
    expect(screen.getByTestId('order-shipping-proof').textContent).not.toContain('Tracking number');
  });
});

describe('Order detail: declare delivery', () => {
  const shipped = order({ state: 'SHIPPED' });

  it('opens the sheet and declares delivery with a note and proof, then reloads the order', async () => {
    stubStoragePut();
    let declared = false;
    const api = fakeApi({
      [`GET /v1/orders/${ORDER_ID}`]: () =>
        json(declared ? order({ state: 'DELIVERED_PENDING' }) : shipped),
      [`GET /v1/orders/${ORDER_ID}/events`]: () =>
        json({ items: SHIPPED_EVENTS, next_cursor: null }),
      [DECLARE]: () => {
        declared = true;
        return json(order({ state: 'DELIVERED_PENDING' }));
      },
    });
    detail(api);
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    expect(screen.queryByTestId('declare-sheet')).toBeNull();

    await click('order-declare');
    expect(screen.getByText('Declare delivery', { selector: '*' })).toBeTruthy();
    expect(screen.getByTestId('declare-sheet').textContent).toContain('5 days');
    fireEvent.change(screen.getByTestId('declare-note'), {
      target: { value: 'Delivered by the carrier on 4 Dec.' },
    });
    await click('declare-proof-add');
    await waitFor(() =>
      expect(screen.getByTestId('declare-proof-photo-1-status').textContent).toContain(
        'Photo added',
      ),
    );
    await click('declare-confirm');

    await waitFor(() =>
      expect(screen.getByTestId('order-state').textContent).toContain('Delivered, waiting'),
    );
    const post = api.calls.find(
      (call) => call.method === 'POST' && call.path.endsWith('declaration'),
    );
    expect(post?.body).toEqual({
      note: 'Delivered by the carrier on 4 Dec.',
      proof_upload_ids: ['018f1a00-0000-7000-8000-000000000901'],
    });
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(post?.headers.get('Accept-Language')).toBe('en');
    expect(screen.queryByTestId('declare-sheet')).toBeNull();
  });

  it('warns that a high-value order without proof is held for review, and drops the warning with proof', async () => {
    stubStoragePut();
    const api = fakeApi(
      orderRoutes(order({ state: 'SHIPPED', total_minor: 15000 }), SHIPPED_EVENTS),
    );
    detail(api);
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    await click('order-declare');
    expect(screen.getByTestId('declare-review').textContent).toContain('€100.00');
    await click('declare-proof-add');
    await waitFor(() => expect(screen.queryByTestId('declare-review')).toBeNull());
  });

  it('reuses the Idempotency-Key when the same declaration is retried', async () => {
    let attempts = 0;
    const api = fakeApi({
      ...orderRoutes(shipped, SHIPPED_EVENTS),
      [DECLARE]: () => {
        attempts += 1;
        return attempts === 1
          ? problem(500, 'internal_error')
          : json(order({ state: 'DELIVERED_PENDING' }));
      },
    });
    detail(api);
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    await click('order-declare');
    await click('declare-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('declare-error').textContent).toBe(
        'Delivery was not declared. The order is unchanged. Try again.',
      ),
    );
    await click('declare-confirm');
    await waitFor(() => expect(screen.queryByTestId('declare-sheet')).toBeNull());
    const posts = api.calls.filter((call) => call.method === 'POST');
    expect(posts).toHaveLength(2);
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'));
    expect(posts[0]?.body).toEqual({ proof_upload_ids: [] });
  });

  it('says Needs internet offline, and explains a state conflict', async () => {
    let attempts = 0;
    const api = fakeApi({
      ...orderRoutes(shipped, SHIPPED_EVENTS),
      [DECLARE]: () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError('fetch failed');
        return problem(409, 'state_conflict');
      },
    });
    detail(api);
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    await click('order-declare');
    await click('declare-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('declare-confirm').textContent).toContain('Needs internet'),
    );
    await click('declare-confirm');
    await waitFor(() =>
      expect(screen.getByTestId('declare-error').textContent).toContain(
        'cannot be marked as delivered',
      ),
    );
  });

  it('closes the sheet without sending anything', async () => {
    const api = fakeApi(orderRoutes(shipped, SHIPPED_EVENTS));
    detail(api);
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    await click('order-declare');
    await click('declare-close');
    expect(screen.queryByTestId('declare-sheet')).toBeNull();
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false);
  });
});

describe('Order detail: link to the dispute', () => {
  const disputedEvents = [
    ...SHIPPED_EVENTS,
    orderEvent(4, 'order.disputed', 'buyer', '2026-12-06T08:30:00Z'),
  ];

  it('links to the dispute of this order, labelled as a reply while one is due', async () => {
    const onOpenDispute = vi.fn();
    const api = fakeApi({
      ...orderRoutes(order({ state: 'DISPUTED' }), disputedEvents),
      'GET /v1/disputes': () =>
        json({
          items: [
            dispute({ id: 'other', order_id: '018f0f47-0000-7c55-9f31-3f0a4f24a999' }),
            dispute(),
          ],
        }),
    });
    detail(api, { onOpenDispute });
    await waitFor(() => expect(screen.getByTestId('order-open-dispute')).toBeTruthy());
    expect(screen.getByTestId('order-open-dispute').textContent).toBe('Reply to this problem');
    await click('order-open-dispute');
    expect(onOpenDispute).toHaveBeenCalledWith(DISPUTE_ID);
  });

  it('labels the link as "See the reported problem" when no reply is due', async () => {
    const api = fakeApi({
      ...orderRoutes(order({ state: 'DISPUTED' }), disputedEvents),
      'GET /v1/disputes': () =>
        json({ items: [dispute({ can_respond: false, state: 'UNDER_REVIEW' })] }),
    });
    detail(api, { onOpenDispute: vi.fn() });
    await waitFor(() => expect(screen.getByTestId('order-open-dispute')).toBeTruthy());
    expect(screen.getByTestId('order-open-dispute').textContent).toBe('See the reported problem');
  });

  it('shows no link when there is no dispute for this order, and does not look when none can exist', async () => {
    const withoutMatch = fakeApi({
      ...orderRoutes(order({ state: 'DISPUTED' }), disputedEvents),
      'GET /v1/disputes': () => json({ items: [] }),
    });
    detail(withoutMatch, { onOpenDispute: vi.fn() });
    await waitFor(() =>
      expect(withoutMatch.calls.some((c) => c.path === '/v1/disputes')).toBe(true),
    );
    expect(screen.queryByTestId('order-open-dispute')).toBeNull();
    cleanup();

    const paid = fakeApi(orderRoutes(order()));
    detail(paid, { onOpenDispute: vi.fn() });
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
    expect(paid.calls.some((c) => c.path === '/v1/disputes')).toBe(false);
  });

  it('keeps the order readable when the dispute list cannot be loaded', async () => {
    const api = fakeApi({
      ...orderRoutes(order({ state: 'DISPUTED' }), disputedEvents),
      'GET /v1/disputes': () => problem(500, 'internal_error'),
    });
    detail(api, { onOpenDispute: vi.fn() });
    await waitFor(() => expect(screen.getByTestId('order-state')).toBeTruthy());
    await waitFor(() => expect(api.calls.some((c) => c.path === '/v1/disputes')).toBe(true));
    expect(screen.queryByTestId('order-open-dispute')).toBeNull();
    expect(screen.getByTestId('order-timeline')).toBeTruthy();
  });
});

describe('Order detail: other languages', () => {
  it('renders the new actions in French and darija', async () => {
    const shipped = order({ state: 'SHIPPED' });
    detail(fakeApi(orderRoutes(shipped, SHIPPED_EVENTS)), {}, 'fr');
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    expect(screen.getByTestId('order-declare').textContent).toBe('Déclarer la livraison');
    expect(screen.getByTestId('order-shipping-proof').textContent).toContain('Transporteur');
    cleanup();

    detail(fakeApi(orderRoutes(shipped, SHIPPED_EVENTS)), {}, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('order-declare')).toBeTruthy());
    expect(screen.getByTestId('order-declare').textContent).toBe('صرّح بالوصول');
    expect(screen.getByTestId('order-shipping-proof').textContent).not.toMatch(/[٠-٩]/);
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
