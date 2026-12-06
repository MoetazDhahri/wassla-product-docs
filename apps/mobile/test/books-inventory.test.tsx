import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InventoryScreen } from '../src/features/inventory/InventoryScreen';
import { ProductScreen } from '../src/features/inventory/ProductScreen';
import { bodyOf, callsTo, fakeApi, json, mount, problem } from './books-harness';

afterEach(cleanup);

const PID = '018f1a00-0000-7000-8000-000000000701';
const LINK = '018f1a00-0000-7000-8000-000000000002';

function product(overrides: Record<string, unknown> = {}) {
  return {
    id: PID,
    name: 'Chemise coton',
    unit: 'piece',
    stock: 4,
    low_stock_threshold: 5,
    low_stock: true,
    price_minor: 7000,
    currency: 'EUR',
    updated_at: '2026-12-05T19:40:00Z',
    ...overrides,
  };
}

function detail(overrides: Record<string, unknown> = {}) {
  return {
    ...product(),
    linked_link_ids: [LINK],
    movements: [
      {
        id: '018f1a00-0000-7000-8000-000000000731',
        delta: -1,
        reason: 'SALE',
        at: '2026-12-05T19:40:00Z',
        order_id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a502',
      },
      {
        id: '018f1a00-0000-7000-8000-000000000732',
        delta: 10,
        reason: 'RESTOCK',
        at: '2026-12-04T10:00:00Z',
        order_id: null,
      },
    ],
    ...overrides,
  };
}

function type(testID: string, value: string) {
  fireEvent.change(screen.getByTestId(testID), { target: { value } });
}

describe('InventoryScreen (SC-30)', () => {
  function list(items: unknown[]) {
    return fakeApi({ 'GET /v1/products': () => json({ items, next_cursor: null }) });
  }

  function show(fetchMock: ReturnType<typeof vi.fn>, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
    const onOpen = vi.fn();
    const onAdd = vi.fn();
    mount(fetchMock, <InventoryScreen onOpen={onOpen} onAdd={onAdd} />, lang);
    return { onOpen, onAdd };
  }

  it('lists products with stock, price and a low-stock flag in words', async () => {
    const out = product({ id: 'p2', name: 'Foulard', stock: 0, low_stock: true });
    const fine = product({ id: 'p3', name: 'Sac', stock: 20, low_stock: false });
    const { onOpen } = show(list([product(), out, fine]));
    await waitFor(() => expect(screen.getByTestId(`product-${PID}`)).toBeTruthy());
    expect(screen.getByTestId(`product-${PID}`).textContent).toContain('€70.00');
    expect(screen.getByTestId(`stock-${PID}`).textContent).toBe('In stock: 4 piece');
    expect(screen.getByTestId(`stock-chip-${PID}`).textContent).toContain('Low stock');
    expect(screen.getByTestId('stock-chip-p2').textContent).toContain('Out of stock');
    expect(screen.queryByTestId('stock-chip-p3')).toBeNull();
    fireEvent.click(screen.getByTestId(`product-${PID}`));
    expect(onOpen).toHaveBeenCalledWith(PID);
  });

  it('asks the server for low stock only when that chip is chosen', async () => {
    const fetchMock = list([product()]);
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId(`product-${PID}`)).toBeTruthy());
    fireEvent.click(screen.getByTestId('inventory-filter-low'));
    await waitFor(() => expect(callsTo(fetchMock, 'GET', '/v1/products')).toHaveLength(2));
    expect(
      new URL(callsTo(fetchMock, 'GET', '/v1/products')[1]!.url).searchParams.get('low_stock'),
    ).toBe('true');
  });

  it('shows the empty state with an Add a product button', async () => {
    const { onAdd } = show(list([]));
    await waitFor(() => expect(screen.getByTestId('inventory-empty')).toBeTruthy());
    expect(screen.getByTestId('inventory-empty').textContent).toContain(
      'No products yet. Add a product to track your stock.',
    );
    fireEvent.click(screen.getByTestId('inventory-empty-add'));
    expect(onAdd).toHaveBeenCalled();
  });

  it('shows an error with a retry, and the offline words with no internet', async () => {
    let fail = true;
    show(
      fakeApi({
        'GET /v1/products': () =>
          fail ? problem(500, 'internal') : json({ items: [product()], next_cursor: null }),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('inventory-error')).toBeTruthy());
    fail = false;
    fireEvent.click(screen.getByTestId('retry-inventory'));
    await waitFor(() => expect(screen.getByTestId(`product-${PID}`)).toBeTruthy());
    cleanup();

    show(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('inventory-error')).toBeTruthy());
    expect(screen.getByTestId('inventory-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('inventory-loading')).toBeNull();
  });

  it('renders in French and darija, right-to-left for darija', async () => {
    show(list([product()]), 'fr');
    await waitFor(() => expect(screen.getByTestId(`product-${PID}`)).toBeTruthy());
    expect(screen.getByText('Stock')).toBeTruthy();
    expect(screen.getByTestId(`stock-chip-${PID}`).textContent).toContain('Stock bas');
    cleanup();
    show(list([product()]), 'ar-TN');
    await waitFor(() => expect(screen.getByTestId(`product-${PID}`)).toBeTruthy());
    expect(screen.getByText('المخزون')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('ProductScreen (SC-31)', () => {
  function show(fetchMock: ReturnType<typeof vi.fn>, id = PID, lang: 'en' | 'fr' | 'ar-TN' = 'en') {
    const onBack = vi.fn();
    const onOpenLink = vi.fn();
    const onOpenOrder = vi.fn();
    mount(
      fetchMock,
      <ProductScreen
        productId={id}
        onBack={onBack}
        onOpenLink={onOpenLink}
        onOpenOrder={onOpenOrder}
      />,
      lang,
    );
    return { onBack, onOpenLink, onOpenOrder };
  }

  it('shows stock, movements and linked links, and opens a link and an order', async () => {
    const { onOpenLink, onOpenOrder } = show(
      fakeApi({ [`GET /v1/products/${PID}`]: () => json(detail()) }),
    );
    await waitFor(() => expect(screen.getByTestId('product-summary')).toBeTruthy());
    expect(screen.getByTestId('product-title').textContent).toBe('Chemise coton');
    expect(screen.getByTestId('product-stock-now').textContent).toBe('In stock: 4 piece');
    expect(screen.getByTestId('product-chip').textContent).toContain('Low stock');
    expect(screen.getByTestId('product-low-effect').textContent).toContain('reaches 0');
    expect(screen.getByTestId('product-movements').textContent).toContain('Sale');
    expect(screen.getByTestId('product-movements').textContent).toContain('+10');
    fireEvent.click(screen.getByTestId(`linked-link-${LINK}`));
    expect(onOpenLink).toHaveBeenCalledWith(LINK);
    fireEvent.click(screen.getByTestId('movement-order-018f1a00-0000-7000-8000-000000000731'));
    expect(onOpenOrder).toHaveBeenCalledWith('018f0f47-6a1e-7c55-9f31-3f0a4f24a502');
  });

  it('says what happens to linked links when stock reaches zero', async () => {
    show(
      fakeApi({
        [`GET /v1/products/${PID}`]: () => json(detail({ stock: 0, low_stock: true })),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('product-zero-effect')).toBeTruthy());
    expect(screen.getByTestId('product-zero-effect').textContent).toContain(
      'Buyers cannot pay on the links that use this product: 1',
    );
    expect(screen.getByTestId('product-chip').textContent).toContain('Out of stock');
  });

  it('adjusts stock with a reason, a signed delta and one key reused on retry', async () => {
    let attempts = 0;
    let stock = 4;
    const fetchMock = fakeApi({
      [`GET /v1/products/${PID}`]: () => json(detail({ stock })),
      [`POST /v1/products/${PID}/stock-adjustments`]: (_request, body) => {
        attempts += 1;
        if (attempts === 1) return problem(500, 'internal');
        stock += body?.['delta'] as number;
        return json(product({ stock }), 201);
      },
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('adjust-open'));
    type('adjust-quantity', '10');
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    await waitFor(() => expect(screen.getByTestId('adjust-error')).toBeTruthy());
    expect(screen.getByTestId('adjust-error').textContent).toContain('Nothing was changed');

    fireEvent.click(screen.getByTestId('adjust-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('product-stock-now').textContent).toBe('In stock: 14 piece'),
    );
    const [first, second] = callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`);
    expect(await bodyOf(second!)).toEqual({ delta: 10, reason: 'RESTOCK' });
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    expect(screen.getByTestId('adjust-done')).toBeTruthy();
  });

  it('turns Damaged into a negative delta and a Correction into either direction', async () => {
    const fetchMock = fakeApi({
      [`GET /v1/products/${PID}`]: () => json(detail()),
      [`POST /v1/products/${PID}/stock-adjustments`]: () => json(product(), 201),
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('adjust-open'));
    fireEvent.click(screen.getByTestId('adjust-reason-DAMAGED'));
    type('adjust-quantity', '2');
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    await waitFor(() =>
      expect(callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`)).toHaveLength(1),
    );
    expect(
      await bodyOf(callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`)[0]!),
    ).toEqual({ delta: -2, reason: 'DAMAGED' });

    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('adjust-open'));
    fireEvent.click(screen.getByTestId('adjust-reason-CORRECTION'));
    fireEvent.click(screen.getByTestId('adjust-direction-remove'));
    type('adjust-quantity', '1');
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    await waitFor(() =>
      expect(callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`)).toHaveLength(2),
    );
    expect(
      await bodyOf(callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`)[1]!),
    ).toEqual({ delta: -1, reason: 'CORRECTION' });
  });

  it('validates the quantity and never lets stock go below zero', async () => {
    const fetchMock = fakeApi({ [`GET /v1/products/${PID}`]: () => json(detail()) });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('adjust-open'));
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    expect(screen.getByText('Enter a whole number, 1 or more.')).toBeTruthy();
    type('adjust-quantity', '3');
    expect(screen.queryByText('Enter a whole number, 1 or more.')).toBeNull();

    fireEvent.click(screen.getByTestId('adjust-reason-DAMAGED'));
    type('adjust-quantity', '9');
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    expect(screen.getByText('You cannot remove more than the stock you have.')).toBeTruthy();
    expect(callsTo(fetchMock, 'POST', `/v1/products/${PID}/stock-adjustments`)).toHaveLength(0);
  });

  it('explains a refusal from the server in words', async () => {
    show(
      fakeApi({
        [`GET /v1/products/${PID}`]: () => json(detail()),
        [`POST /v1/products/${PID}/stock-adjustments`]: () =>
          problem(422, 'stock_would_go_negative'),
      }),
    );
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('adjust-open'));
    type('adjust-quantity', '2');
    fireEvent.click(screen.getByTestId('adjust-confirm'));
    await waitFor(() => expect(screen.getByTestId('adjust-error')).toBeTruthy());
    expect(screen.getByTestId('adjust-error').textContent).toContain('cannot go below 0');
  });

  it('saves only the changed product fields', async () => {
    const fetchMock = fakeApi({
      [`GET /v1/products/${PID}`]: () => json(detail()),
      [`PATCH /v1/products/${PID}`]: (_request, body) => json(product(body ?? {})),
    });
    show(fetchMock);
    await waitFor(() => expect(screen.getByTestId('product-save')).toBeTruthy());
    expect((screen.getByTestId('product-price') as HTMLInputElement).value).toBe('70.00');
    type('product-price', '75.5');
    type('product-threshold', '2');
    fireEvent.click(screen.getByTestId('product-save'));
    await waitFor(() => expect(callsTo(fetchMock, 'PATCH', `/v1/products/${PID}`)).toHaveLength(1));
    const request = callsTo(fetchMock, 'PATCH', `/v1/products/${PID}`)[0]!;
    expect(await bodyOf(request)).toEqual({ price_minor: 7550, low_stock_threshold: 2 });
    expect(request.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    await waitFor(() => expect(screen.getByTestId('product-saved')).toBeTruthy());
  });

  it('adds a new product and validates the name on blur', async () => {
    const fetchMock = fakeApi({
      'POST /v1/products': (_request, body) => json(product(body ?? {}), 201),
    });
    const { onBack } = show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('product-name')).toBeTruthy());
    fireEvent.blur(screen.getByTestId('product-name'));
    expect(screen.getByText('Enter a product name.')).toBeTruthy();
    type('product-name', 'Chemise coton');
    expect(screen.queryByText('Enter a product name.')).toBeNull();
    type('product-stock', '4');
    type('product-price', '70');
    type('product-threshold', '5');
    fireEvent.click(screen.getByTestId('product-save'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const request = callsTo(fetchMock, 'POST', '/v1/products')[0]!;
    expect(await bodyOf(request)).toEqual({
      name: 'Chemise coton',
      unit: 'piece',
      stock: 4,
      price_minor: 7000,
      currency: 'EUR',
      low_stock_threshold: 5,
    });
    expect(request.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
  });

  it('shows not available, an error with retry and the offline words', async () => {
    show(fakeApi({ [`GET /v1/products/${PID}`]: () => problem(404, 'not_found') }));
    await waitFor(() => expect(screen.getByTestId('product-error')).toBeTruthy());
    expect(screen.getByTestId('product-error').textContent).toBe('This product is not available.');
    cleanup();
    show(
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await waitFor(() => expect(screen.getByTestId('product-error')).toBeTruthy());
    expect(screen.getByTestId('product-error').textContent).toContain('No internet');
    expect(screen.getByTestId('retry-product')).toBeTruthy();
  });

  it('renders in French and darija', async () => {
    show(fakeApi({ [`GET /v1/products/${PID}`]: () => json(detail()) }), PID, 'fr');
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    expect(screen.getByText('Ajuster le stock')).toBeTruthy();
    cleanup();
    show(fakeApi({ [`GET /v1/products/${PID}`]: () => json(detail()) }), PID, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('adjust-open')).toBeTruthy());
    expect(screen.getByText('عدّل المخزون')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
