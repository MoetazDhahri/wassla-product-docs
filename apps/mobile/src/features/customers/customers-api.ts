import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { PageResult } from '../../lib/usePaged';
import type { BookEntry } from '../books/books-api';
import { call, type FailureOptions, type Outcome } from '../books/core';

export type Counterparty = components['schemas']['Counterparty'];
export type CreateCounterpartyBody = components['schemas']['CreateCounterpartyRequest'];

export const CUSTOMERS_PAGE_SIZE = 50;

const LOAD: FailureOptions = {
  generic: 'books.customers.error.load',
  offline: 'books.customers.error.offline',
  notFound: 'books.customers.error.notFound',
};

/** GET /v1/counterparties, customers only by default. */
export async function fetchCounterparties(
  client: ApiClient,
  lang: Lang,
  kind: 'customer' | 'supplier' = 'customer',
  cursor?: string,
  limit: number = CUSTOMERS_PAGE_SIZE,
): Promise<PageResult<Counterparty> & { offline?: boolean }> {
  const result = await call(
    () =>
      client.GET('/v1/counterparties', {
        params: {
          query: { kind, limit, ...(cursor ? { cursor } : {}) },
          header: { 'Accept-Language': lang },
        },
      }),
    LOAD,
  );
  if (!result.ok) return result;
  return { ok: true, items: result.value.items, nextCursor: result.value.next_cursor ?? null };
}

/**
 * One customer by id. The contract has no "get one" operation, so this reads the list page by page
 * (up to 10 pages of 100) until the customer is found.
 */
export async function fetchCounterparty(
  client: ApiClient,
  lang: Lang,
  id: string,
): Promise<Outcome<Counterparty>> {
  let cursor: string | undefined;
  for (let page = 0; page < 10; page += 1) {
    const result = await fetchCounterparties(client, lang, 'customer', cursor, 100);
    if (!result.ok) {
      return {
        ok: false,
        messageKey: result.messageKey,
        unauthenticated: result.unauthenticated,
        offline: result.messageKey === LOAD.offline,
        code: null,
        status: 0,
      };
    }
    const found = result.items.find((item) => item.id === id);
    if (found) return { ok: true, value: found };
    if (result.nextCursor === null) break;
    cursor = result.nextCursor;
  }
  return {
    ok: false,
    messageKey: 'books.customers.error.notFound',
    unauthenticated: false,
    offline: false,
    code: null,
    status: 404,
  };
}

/** POST /v1/counterparties: adds a customer. */
export function createCounterparty(
  client: ApiClient,
  lang: Lang,
  body: CreateCounterpartyBody,
  key: string,
) {
  return call<Counterparty>(
    () =>
      client.POST('/v1/counterparties', {
        params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
        body,
      }),
    {
      generic: 'books.customers.error.save',
      offline: 'books.customers.error.saveOffline',
    },
  );
}

/**
 * The sales recorded for one customer. The contract cannot filter entries by customer, so this reads
 * income entries (up to 5 pages of 100, newest first) and keeps those linked to the customer.
 */
export async function fetchPurchases(
  client: ApiClient,
  lang: Lang,
  counterpartyId: string,
): Promise<Outcome<BookEntry[]>> {
  const options: FailureOptions = {
    generic: 'books.customers.error.ledger',
    offline: 'books.customers.error.offline',
  };
  const found: BookEntry[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 5; page += 1) {
    const result = await call(
      () =>
        client.GET('/v1/books/entries', {
          params: {
            query: { kind: 'income', limit: 100, ...(cursor ? { cursor } : {}) },
            header: { 'Accept-Language': lang },
          },
        }),
      options,
    );
    if (!result.ok) return result;
    found.push(...result.value.items.filter((entry) => entry.counterparty_id === counterpartyId));
    cursor = result.value.next_cursor ?? undefined;
    if (!cursor) break;
  }
  return { ok: true, value: found.filter((entry) => entry.status === 'SAVED') };
}
