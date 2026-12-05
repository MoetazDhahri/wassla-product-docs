import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import { call, type FailureOptions, type Outcome } from '../books/core';

export type CollectionBatch = components['schemas']['CollectionBatch'];
export type CollectionItem = components['schemas']['CollectionItem'];
export type BatchState = components['schemas']['CollectionBatchState'];

const LOAD: FailureOptions = {
  generic: 'books.collections.error.load',
  offline: 'books.collections.error.offline',
  notFound: 'books.collections.error.notFound',
};

/** GET /v1/collections/batches, one page of up to 100, optionally one state. */
export async function fetchBatches(
  client: ApiClient,
  lang: Lang,
  state?: BatchState,
): Promise<Outcome<CollectionBatch[]>> {
  const result = await call(
    () =>
      client.GET('/v1/collections/batches', {
        params: {
          query: { limit: 100, ...(state ? { state } : {}) },
          header: { 'Accept-Language': lang },
        },
      }),
    LOAD,
  );
  if (!result.ok) return result;
  return { ok: true, value: result.value.items };
}

/** One batch by id. The contract has no "get one" operation, so it is found in the list. */
export async function fetchBatch(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<Outcome<CollectionBatch>> {
  const result = await fetchBatches(client, lang);
  if (!result.ok) return result;
  const found = result.value.find((batch) => batch.id === id);
  if (found) return { ok: true, value: found };
  return {
    ok: false,
    messageKey: 'books.collections.error.notFound',
    unauthenticated: false,
    offline: false,
    code: null,
    status: 404,
  };
}

/** POST /v1/collections/batches/{id}/approve, leaving out the customers the seller removed. */
export function approveBatch(
  client: ApiClient,
  lang: Lang,
  id: string,
  excluded: string[],
  key: string,
) {
  return call<CollectionBatch>(
    () =>
      client.POST('/v1/collections/batches/{id}/approve', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body: { excluded_counterparty_ids: excluded },
      }),
    {
      generic: 'books.collections.error.approve',
      offline: 'books.collections.error.approveOffline',
      notFound: 'books.collections.error.notFound',
      codes: { collection_batch_expired: 'books.collections.error.expired' },
    },
  );
}
