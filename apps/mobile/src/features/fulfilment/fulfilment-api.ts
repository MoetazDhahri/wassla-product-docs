import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { ResourceResult } from '../../lib/useResource';

export type Carrier = components['schemas']['Carrier'];
export type SellerDispute = components['schemas']['SellerDispute'];
export type DisputeState = components['schemas']['DisputeState'];
export type DisputeResponseChoice = components['schemas']['DisputeResponseChoice'];
export type Order = components['schemas']['Order'];

export const CARRIERS: readonly Carrier[] = ['LA_POSTE', 'ARAMEX', 'DHL', 'OTHER'];
export const DISPUTES_PAGE_SIZE = 25;

/** What a state-changing call answered: the server's record, or a reason in words. */
export type ActionResult<T> =
  | { ok: true; value: T }
  | { ok: false; messageKey: MessageKey; unauthenticated: boolean; offline: boolean };

interface ActionKeys {
  generic: MessageKey;
  conflict: MessageKey;
  refused?: MessageKey;
}

function fail(
  error: unknown,
  status: number,
  keys: ActionKeys,
): Extract<ActionResult<never>, { ok: false }> {
  const base = { unauthenticated: false, offline: false };
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', ...base, unauthenticated: true };
  }
  if (status === 404) return { ok: false, messageKey: 'fulfilment.error.notFound', ...base };
  if (status === 409) return { ok: false, messageKey: keys.conflict, ...base };
  if (status === 422 && keys.refused) return { ok: false, messageKey: keys.refused, ...base };
  if (status === 429 || (isProblem(error) && error.message_key === 'error.rate_limited')) {
    return { ok: false, messageKey: 'error.rate_limited', ...base };
  }
  return { ok: false, messageKey: keys.generic, ...base };
}

const OFFLINE = {
  ok: false,
  messageKey: 'fulfilment.error.offline',
  unauthenticated: false,
  offline: true,
} as const;

const SHIP_KEYS: ActionKeys = {
  generic: 'fulfilment.error.shipFailed',
  conflict: 'fulfilment.error.shipConflict',
  refused: 'fulfilment.error.shipRefused',
};
const DECLARE_KEYS: ActionKeys = {
  generic: 'fulfilment.error.declareFailed',
  conflict: 'fulfilment.error.declareConflict',
};
const RESPOND_KEYS: ActionKeys = {
  generic: 'fulfilment.error.respondFailed',
  conflict: 'fulfilment.error.respondConflict',
  refused: 'fulfilment.error.respondConflict',
};
const APPEAL_KEYS: ActionKeys = {
  generic: 'fulfilment.error.appealFailed',
  conflict: 'fulfilment.error.appealConflict',
  refused: 'fulfilment.error.appealConflict',
};

/** POST /v1/orders/{id}/shipment. */
export async function addShipment(
  client: ApiClient,
  orderId: string,
  body: components['schemas']['ShipmentRequest'],
  key: string,
  lang: Lang,
): Promise<ActionResult<Order>> {
  try {
    const { data, error, response } = await client.POST('/v1/orders/{id}/shipment', {
      params: {
        path: { id: orderId },
        header: { 'Idempotency-Key': key, 'Accept-Language': lang },
      },
      body,
    });
    return data ? { ok: true, value: data } : fail(error, response.status, SHIP_KEYS);
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/orders/{id}/delivery-declaration. */
export async function declareDelivery(
  client: ApiClient,
  orderId: string,
  body: components['schemas']['OrderDeliveryDeclarationRequest'],
  key: string,
  lang: Lang,
): Promise<ActionResult<Order>> {
  try {
    const { data, error, response } = await client.POST('/v1/orders/{id}/delivery-declaration', {
      params: {
        path: { id: orderId },
        header: { 'Idempotency-Key': key, 'Accept-Language': lang },
      },
      body,
    });
    return data ? { ok: true, value: data } : fail(error, response.status, DECLARE_KEYS);
  } catch {
    return OFFLINE;
  }
}

function listFailure(
  error: unknown,
  status: number,
  generic: MessageKey,
  threw: boolean,
): { ok: false; messageKey: MessageKey; unauthenticated: boolean } {
  if (threw) return { ok: false, messageKey: 'fulfilment.error.offline', unauthenticated: false };
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 404) {
    return { ok: false, messageKey: 'fulfilment.error.notFound', unauthenticated: false };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: generic, unauthenticated: false };
}

/** GET /v1/disputes, one page, optionally one state. */
export async function fetchDisputes(
  client: ApiClient,
  lang: Lang,
  options: { state?: DisputeState; cursor?: string } = {},
): Promise<
  | { ok: true; items: SellerDispute[]; nextCursor: string | null }
  | { ok: false; messageKey: MessageKey; unauthenticated: boolean }
> {
  try {
    const { data, error, response } = await client.GET('/v1/disputes', {
      params: {
        header: { 'Accept-Language': lang },
        query: {
          limit: DISPUTES_PAGE_SIZE,
          ...(options.state ? { state: options.state } : {}),
          ...(options.cursor ? { cursor: options.cursor } : {}),
        },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return listFailure(error, response.status, 'fulfilment.error.loadDisputes', false);
  } catch {
    return listFailure(null, 0, 'fulfilment.error.loadDisputes', true);
  }
}

/** GET /v1/disputes/{id}. */
export async function fetchDispute(
  client: ApiClient,
  id: string,
  lang: Lang,
): Promise<ResourceResult<SellerDispute>> {
  try {
    const { data, error, response } = await client.GET('/v1/disputes/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return listFailure(error, response.status, 'fulfilment.error.loadDispute', false);
  } catch {
    return listFailure(null, 0, 'fulfilment.error.loadDispute', true);
  }
}

/** POST /v1/disputes/{id}/response. */
export async function respondToDispute(
  client: ApiClient,
  id: string,
  body: components['schemas']['DisputeResponseRequest'],
  key: string,
  lang: Lang,
): Promise<ActionResult<SellerDispute>> {
  try {
    const { data, error, response } = await client.POST('/v1/disputes/{id}/response', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body,
    });
    return data ? { ok: true, value: data } : fail(error, response.status, RESPOND_KEYS);
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/disputes/{id}/appeal. */
export async function appealDispute(
  client: ApiClient,
  id: string,
  body: components['schemas']['DisputeAppealRequest'],
  key: string,
  lang: Lang,
): Promise<ActionResult<SellerDispute>> {
  try {
    const { data, error, response } = await client.POST('/v1/disputes/{id}/appeal', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body,
    });
    return data ? { ok: true, value: data } : fail(error, response.status, APPEAL_KEYS);
  } catch {
    return OFFLINE;
  }
}
