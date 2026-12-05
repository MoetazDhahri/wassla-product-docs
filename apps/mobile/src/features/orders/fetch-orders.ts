import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

export type Order = components['schemas']['Order'];
export type OrderState = components['schemas']['OrderState'];
export type OrderEvent = components['schemas']['OrderEvent'];

export const ORDERS_PAGE_SIZE = 25;

export type Failure = { ok: false; messageKey: MessageKey; unauthenticated: boolean };

export type FetchOrdersResult = { ok: true; items: Order[]; nextCursor: string | null } | Failure;

export type FetchOrderResult = { ok: true; order: Order; events: OrderEvent[] } | Failure;

function describe(error: unknown, status: number, generic: MessageKey): Failure {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 404) {
    return { ok: false, messageKey: 'orders.error.notFound', unauthenticated: false };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: generic, unauthenticated: false };
}

const OFFLINE: Failure = { ok: false, messageKey: 'orders.error.offline', unauthenticated: false };

/** GET /v1/orders, one page, optionally filtered to one state. */
export async function fetchOrders(
  client: ApiClient,
  options: { state?: OrderState; cursor?: string } = {},
): Promise<FetchOrdersResult> {
  try {
    const { data, error, response } = await client.GET('/v1/orders', {
      params: {
        query: {
          limit: ORDERS_PAGE_SIZE,
          ...(options.state ? { state: options.state } : {}),
          ...(options.cursor ? { cursor: options.cursor } : {}),
        },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return describe(error, response.status, 'orders.error.generic');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/orders/{id} and its event timeline together, so the screen shows both or neither. */
export async function fetchOrder(client: ApiClient, orderId: string): Promise<FetchOrderResult> {
  try {
    const params = { path: { id: orderId } };
    const [order, events] = await Promise.all([
      client.GET('/v1/orders/{id}', { params }),
      client.GET('/v1/orders/{id}/events', { params }),
    ]);
    if (order.data && events.data) {
      return { ok: true, order: order.data, events: events.data.items };
    }
    return order.data
      ? describe(events.error, events.response.status, 'orders.error.generic')
      : describe(order.error, order.response.status, 'orders.error.generic');
  } catch {
    return OFFLINE;
  }
}
