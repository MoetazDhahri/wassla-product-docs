import { describe, expect, it } from 'vitest';
import {
  OpsOrderFilterError,
  filterOrders,
  parseOrderFilter,
  parsePage,
  type OpsOrderState,
  type OpsOrderSummary,
} from '../../src/index.js';

const base = new Date('2026-12-01T10:00:00.000Z');

function order(index: number, overrides: Partial<OpsOrderSummary> = {}): OpsOrderSummary {
  return {
    id: `order-${String(index).padStart(4, '0')}`,
    publicRef: `WSL-${String(index).padStart(4, '0')}`,
    sellerId: index % 2 === 0 ? 'seller-a' : 'seller-b',
    state: (index % 2 === 0 ? 'PAID_HELD' : 'SHIPPED') as OpsOrderState,
    itemTitle: `Item ${index}`,
    totalMinor: 1_000 + index,
    currency: 'EUR',
    riskVerdict: 'ALLOW',
    createdAt: new Date(base.getTime() - index * 60_000),
    updatedAt: base,
    ...overrides,
  };
}

describe('order filters', () => {
  it('parses state, seller, amount and date filters', () => {
    const filter = parseOrderFilter({
      state: 'PAID_HELD',
      seller: 'seller-a',
      min_total: '1000',
      max_total: '5000',
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(filter).toMatchObject({
      state: 'PAID_HELD',
      sellerId: 'seller-a',
      minTotalMinor: 1000,
      maxTotalMinor: 5000,
    });
    expect(filter.from?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('rejects unknown states, negative amounts and reversed dates', () => {
    expect(() => parseOrderFilter({ state: 'NOPE' })).toThrowError(OpsOrderFilterError);
    expect(() => parseOrderFilter({ min_total: '-1' })).toThrowError(/non-negative/);
    expect(() => parseOrderFilter({ from: '2026-12-31', to: '2026-01-01' })).toThrowError(/before/);
  });

  it('caps the page size and defaults to 25', () => {
    expect(parsePage({})).toEqual({ limit: 25, offset: 0 });
    expect(parsePage({ limit: '100' })).toEqual({ limit: 100, offset: 0 });
    expect(() => parsePage({ limit: '101' })).toThrowError(/cannot exceed/);
  });

  it('filters by every dimension and sorts newest first', () => {
    const orders = [order(1), order(2), order(3), order(4)];
    const filtered = filterOrders(orders, {
      state: 'PAID_HELD',
      sellerId: 'seller-a',
      minTotalMinor: 1_000,
      maxTotalMinor: 5_000,
      from: new Date('2026-11-30T00:00:00.000Z'),
      to: base,
    });
    expect(filtered.map((item) => item.id)).toEqual(['order-0002', 'order-0004']);
  });

  it('filters 1,000 orders well under the two-second budget', () => {
    const orders = Array.from({ length: 1_000 }, (_, index) => order(index));
    const started = performance.now();
    const filtered = filterOrders(orders, { state: 'PAID_HELD', maxTotalMinor: 1_499 });
    const elapsed = performance.now() - started;

    expect(filtered).toHaveLength(250);
    expect(elapsed).toBeLessThan(2_000);
  });
});
