import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { PageResult } from '../../lib/usePaged';
import { call, type FailureOptions, type Outcome } from './core';
import type { Category } from './categories';
import type { CreateEntryBody } from './entry-queue';

export type BookEntry = components['schemas']['BookEntry'];
export type BookSummary = components['schemas']['BookSummary'];
export type SyncResult = components['schemas']['SyncBookEntriesResult'];
export type UpdateEntryBody = components['schemas']['UpdateBookEntryRequest'];
export type Currency = components['schemas']['BookSummary']['currency'];

export const ENTRIES_PAGE_SIZE = 20;

const LOAD: FailureOptions = {
  generic: 'books.error.load',
  offline: 'books.error.offline',
  notFound: 'books.error.notFound',
};

const SAVE: FailureOptions = {
  generic: 'books.error.save',
  offline: 'books.error.saveOffline',
  notFound: 'books.error.notFound',
  codes: {
    version_conflict: 'books.error.versionConflict',
    amount_below_minimum: 'books.error.amountLow',
    limit_exceeded: 'books.error.limit',
  },
};

export interface RangeQuery {
  currency: Currency;
  from: string;
  to: string;
}

/** GET /v1/books/summary: income, expenses, net and the evidence split for one currency. */
export function fetchSummary(client: ApiClient, lang: Lang, query: RangeQuery) {
  return call<BookSummary>(
    () =>
      client.GET('/v1/books/summary', {
        params: { query, header: { 'Accept-Language': lang } },
      }),
    LOAD,
  );
}

/** GET /v1/books/entries, one page, newest first. */
export async function fetchEntries(
  client: ApiClient,
  lang: Lang,
  query: RangeQuery & { kind?: 'income' | 'expense'; limit?: number },
  cursor?: string,
): Promise<PageResult<BookEntry>> {
  const result = await call(
    () =>
      client.GET('/v1/books/entries', {
        params: {
          query: {
            limit: query.limit ?? ENTRIES_PAGE_SIZE,
            currency: query.currency,
            from: query.from,
            to: query.to,
            ...(query.kind ? { kind: query.kind } : {}),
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

/** GET /v1/books/entries/{id}. */
export function fetchEntry(client: ApiClient, lang: Lang, id: string) {
  return call<BookEntry>(
    () =>
      client.GET('/v1/books/entries/{id}', {
        params: { path: { id }, header: { 'Accept-Language': lang } },
      }),
    LOAD,
  );
}

/** GET /v1/books/categories. The screen falls back to the frozen list when this fails. */
export async function fetchCategories(client: ApiClient, lang: Lang): Promise<Outcome<Category[]>> {
  const result = await call(
    () => client.GET('/v1/books/categories', { params: { header: { 'Accept-Language': lang } } }),
    LOAD,
  );
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.items.map((item) => ({ code: item.code, kind: item.kind })),
  };
}

/** POST /v1/books/entries. The body carries the device-made `client_entry_id`. */
export function createEntry(client: ApiClient, lang: Lang, body: CreateEntryBody, key: string) {
  return call<BookEntry>(
    () =>
      client.POST('/v1/books/entries', {
        params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    SAVE,
  );
}

/** PATCH /v1/books/entries/{id}: only the fields that changed, with the version being edited. */
export function updateEntry(
  client: ApiClient,
  lang: Lang,
  id: string,
  body: UpdateEntryBody,
  key: string,
) {
  return call<BookEntry>(
    () =>
      client.PATCH('/v1/books/entries/{id}', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    SAVE,
  );
}

/** POST /v1/books/entries/{id}/void: the "Delete entry" action is a soft void with a reason. */
export function voidEntry(client: ApiClient, lang: Lang, id: string, reason: string, key: string) {
  return call<BookEntry>(
    () =>
      client.POST('/v1/books/entries/{id}/void', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body: { reason },
      }),
    { ...SAVE, generic: 'books.error.delete', offline: 'books.error.deleteOffline' },
  );
}

/** POST /v1/books/entries/{id}/evidence: attaches uploaded photos and raises the grade to 2. */
export function attachEvidence(
  client: ApiClient,
  lang: Lang,
  id: string,
  uploadIds: string[],
  key: string,
) {
  return call<BookEntry>(
    () =>
      client.POST('/v1/books/entries/{id}/evidence', {
        params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body: { upload_ids: uploadIds },
      }),
    { ...SAVE, generic: 'books.error.attach', offline: 'books.error.attachOffline' },
  );
}

/** POST /v1/books/sync: sends entries queued offline, up to 50 per batch. */
export function syncEntries(
  client: ApiClient,
  lang: Lang,
  items: (CreateEntryBody & { client_entry_id: string })[],
  key: string,
) {
  return call<SyncResult>(
    () =>
      client.POST('/v1/books/sync', {
        params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body: { items },
      }),
    SAVE,
  );
}
