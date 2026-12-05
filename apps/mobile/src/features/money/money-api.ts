import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { PageResult } from '../../lib/usePaged';
import type { ResourceResult } from '../../lib/useResource';
import type { OrderState } from '../orders/fetch-orders';

export type Dashboard = components['schemas']['Dashboard'];
export type Transaction = components['schemas']['Transaction'];

export const TRANSACTIONS_PAGE_SIZE = 25;

function failure(
  error: unknown,
  status: number,
  fallback: MessageKey,
): { ok: false; messageKey: MessageKey; unauthenticated: boolean } {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

/** GET /v1/dashboard: money held, in transit and paid out, in the seller's one currency. */
export async function fetchDashboard(
  client: ApiClient,
  lang: Lang,
): Promise<ResourceResult<Dashboard>> {
  try {
    const { data, error, response } = await client.GET('/v1/dashboard', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failure(error, response.status, 'home.error.load');
  } catch {
    return { ok: false, messageKey: 'home.error.offline', unauthenticated: false };
  }
}

export interface TransactionQuery {
  state?: OrderState;
  /** Inclusive start date, `YYYY-MM-DD`, in UTC. */
  from?: string;
  /** Inclusive end date, `YYYY-MM-DD`, in UTC. */
  to?: string;
  limit?: number;
}

/** GET /v1/transactions, one page. */
export async function fetchTransactions(
  client: ApiClient,
  lang: Lang,
  query: TransactionQuery,
  cursor?: string,
): Promise<PageResult<Transaction>> {
  try {
    const { data, error, response } = await client.GET('/v1/transactions', {
      params: {
        query: {
          limit: query.limit ?? TRANSACTIONS_PAGE_SIZE,
          ...(query.state ? { state: query.state } : {}),
          ...(query.from ? { from: query.from } : {}),
          ...(query.to ? { to: query.to } : {}),
          ...(cursor ? { cursor } : {}),
        },
        header: { 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return failure(error, response.status, 'transactions.error.generic');
  } catch {
    return { ok: false, messageKey: 'transactions.error.offline', unauthenticated: false };
  }
}
