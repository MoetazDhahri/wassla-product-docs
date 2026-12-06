import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { PageResult } from '../../lib/usePaged';
import { call, type FailureOptions } from '../books/core';

export type Product = components['schemas']['Product'];
export type ProductDetail = components['schemas']['ProductDetail'];
export type CreateProductBody = components['schemas']['CreateProductRequest'];
export type UpdateProductBody = components['schemas']['UpdateProductRequest'];
export type StockReason = 'RESTOCK' | 'CORRECTION' | 'DAMAGED';

export const PRODUCTS_PAGE_SIZE = 25;

const LOAD: FailureOptions = {
  generic: 'books.inventory.error.load',
  offline: 'books.inventory.error.offline',
  notFound: 'books.inventory.error.notFound',
};

const SAVE: FailureOptions = {
  generic: 'books.inventory.error.save',
  offline: 'books.inventory.error.saveOffline',
  notFound: 'books.inventory.error.notFound',
  codes: { stock_would_go_negative: 'books.inventory.error.negative' },
};

/** GET /v1/products, one page, optionally only products at or below their threshold. */
export async function fetchProducts(
  client: ApiClient,
  lang: Lang,
  lowStockOnly: boolean,
  cursor?: string,
): Promise<PageResult<Product>> {
  const result = await call(
    () =>
      client.GET('/v1/products', {
        params: {
          query: {
            limit: PRODUCTS_PAGE_SIZE,
            ...(lowStockOnly ? { low_stock: true } : {}),
            ...(cursor ? { cursor } : {}),
          },
          header: { 'Accept-Language': lang },
        },
      }),
    LOAD,
  );
  if (!result.ok) return result;
  return { ok: true, items: result.value.items, nextCursor: result.value.next_cursor ?? null };
}

/** GET /v1/products/{id}: the product with its linked links and stock movements. */
export function fetchProduct(client: ApiClient, lang: Lang, id: string) {
  return call<ProductDetail>(
    () =>
      client.GET('/v1/products/{id}', {
        params: { path: { id }, header: { 'Accept-Language': lang } },
      }),
    LOAD,
  );
}

/** POST /v1/products. */
export function createProduct(client: ApiClient, lang: Lang, body: CreateProductBody, key: string) {
  return call<Product>(
    () =>
      client.POST('/v1/products', {
        params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    SAVE,
  );
}

/** PATCH /v1/products/{id}: name, unit, price or low-stock threshold. */
export function updateProduct(
  client: ApiClient,
  lang: Lang,
  id: string,
  body: UpdateProductBody,
  key: string,
) {
  return call<Product>(
    () =>
      client.PATCH('/v1/products/{id}', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    SAVE,
  );
}

/** POST /v1/products/{id}/stock-adjustments: a signed change with a reason. */
export function adjustStock(
  client: ApiClient,
  lang: Lang,
  id: string,
  body: { delta: number; reason: StockReason },
  key: string,
) {
  return call<Product>(
    () =>
      client.POST('/v1/products/{id}/stock-adjustments', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    SAVE,
  );
}
