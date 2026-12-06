import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  attachEvidence,
  createEntry,
  fetchCategories,
  fetchEntries,
  fetchEntry,
  fetchSummary,
  voidEntry,
} from '../src/features/books/books-api';
import { approveBatch, fetchBatches } from '../src/features/collections/collections-api';
import { createCounterparty, fetchCounterparties } from '../src/features/customers/customers-api';
import { adjustStock, fetchProduct, fetchProducts } from '../src/features/inventory/inventory-api';

/**
 * Smoke run against the Prism mock of the whole contract. Skipped unless PRISM_PORT is set:
 *   PRISM_PORT=4025 vitest run test/books-smoke
 */
const port = process.env['PRISM_PORT'];
const ID = '018f1a00-0000-7000-8000-000000000080';
const KEY = '018f1a00-0000-7000-8000-000000000999';

describe.skipIf(!port)('books, inventory, customers and collections against the mock', () => {
  const client = () =>
    createWasslaClient({ baseUrl: `http://127.0.0.1:${port}`, accessToken: 'x' });

  it('reads the summary, entries and categories in the shape the screens expect', async () => {
    const summary = await fetchSummary(client(), 'en', {
      currency: 'EUR',
      from: '2026-12-01',
      to: '2026-12-05',
    });
    expect(summary.ok).toBe(true);
    if (summary.ok) {
      expect(typeof summary.value.net_minor).toBe('number');
      expect(summary.value.by_grade).toHaveProperty('grade_3');
    }
    const page = await fetchEntries(client(), 'en', {
      currency: 'EUR',
      from: '2026-12-01',
      to: '2026-12-05',
    });
    expect(page.ok).toBe(true);
    const categories = await fetchCategories(client(), 'en');
    expect(categories.ok && categories.value.length > 0).toBe(true);
    const one = await fetchEntry(client(), 'en', ID);
    expect(one.ok && one.value.evidence_grade).toBeTruthy();
  });

  it('creates, evidences and voids an entry', async () => {
    const created = await createEntry(
      client(),
      'en',
      {
        kind: 'expense',
        amount_minor: 4500,
        currency: 'EUR',
        category_code: 'EXP-PACK',
        occurred_on: '2026-12-04',
      },
      KEY,
    );
    expect(created.ok).toBe(true);
    expect((await attachEvidence(client(), 'en', ID, [ID], KEY)).ok).toBe(true);
    expect((await voidEntry(client(), 'en', ID, 'Entered twice', KEY)).ok).toBe(true);
  });

  it('reads products and customers and adjusts stock', async () => {
    const products = await fetchProducts(client(), 'en', false);
    expect(products.ok).toBe(true);
    const product = await fetchProduct(client(), 'en', ID);
    expect(product.ok && Array.isArray(product.value.movements)).toBe(true);
    expect((await adjustStock(client(), 'en', ID, { delta: 10, reason: 'RESTOCK' }, KEY)).ok).toBe(
      true,
    );
    expect((await fetchCounterparties(client(), 'en')).ok).toBe(true);
    expect(
      (await createCounterparty(client(), 'en', { kind: 'customer', name: 'Claire Martin' }, KEY))
        .ok,
    ).toBe(true);
  });

  it('lists batches and approves one', async () => {
    const batches = await fetchBatches(client(), 'en');
    expect(batches.ok).toBe(true);
    if (batches.ok) expect(typeof batches.value[0]?.items[0]?.days_overdue).toBe('number');
    expect((await approveBatch(client(), 'en', ID, [], KEY)).ok).toBe(true);
  });
});
