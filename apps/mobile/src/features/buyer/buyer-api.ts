import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

export type PublicLink = components['schemas']['PublicLink'];
export type BuyerOrder = components['schemas']['BuyerOrder'];
export type BuyerOrderCreated = components['schemas']['BuyerOrderCreated'];
export type CreateOrderRequest = components['schemas']['CreateOrderRequest'];
export type OpenDisputeRequest = components['schemas']['OpenDisputeRequest'];
export type Dispute = components['schemas']['Dispute'];
export type DisputeReason = components['schemas']['DisputeReason'];

/** A failure carries the message to show; `unavailable` sends the buyer to the "link not available" page. */
export type Failure = { ok: false; messageKey: MessageKey; unavailable?: boolean };

const OFFLINE_ORDER: Failure = { ok: false, messageKey: 'buyer.order.error.offline' };

function rateLimited(error: unknown): boolean {
  return isProblem(error) && error.message_key === 'error.rate_limited';
}

/** GET /v1/public/links/{slug}. 404 and 410 mean the link cannot be used, which is not an error. */
export async function fetchPublicLink(
  client: ApiClient,
  slug: string,
  lang: Lang,
): Promise<{ ok: true; link: PublicLink } | Failure> {
  try {
    const { data, error, response } = await client.GET('/v1/public/links/{slug}', {
      params: { path: { slug }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, link: data };
    if (response.status === 410) {
      return { ok: false, messageKey: 'buyer.unavailable.expired', unavailable: true };
    }
    if (response.status === 404) {
      return { ok: false, messageKey: 'buyer.unavailable.notFound', unavailable: true };
    }
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'buyer.link.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.link.error.offline' };
  }
}

/**
 * POST /v1/public/links/{slug}/orders. Reuse the same Idempotency-Key for a
 * retry of the same form so a lost response never creates a second order.
 */
export async function createBuyerOrder(
  client: ApiClient,
  slug: string,
  body: CreateOrderRequest,
  idempotencyKey: string,
  lang: Lang,
): Promise<{ ok: true; created: BuyerOrderCreated } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/public/links/{slug}/orders', {
      params: {
        path: { slug },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
      body,
    });
    if (data) return { ok: true, created: data };
    if (response.status === 404 || response.status === 409 || response.status === 410) {
      return { ok: false, messageKey: 'buyer.checkout.error.unavailable' };
    }
    if (response.status === 422) {
      return { ok: false, messageKey: 'buyer.checkout.error.country' };
    }
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'buyer.checkout.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.checkout.error.offline' };
  }
}

function describeOrderFailure(error: unknown, status: number): Failure {
  if (status === 401) return { ok: false, messageKey: 'buyer.order.error.link' };
  if (status === 404) return { ok: false, messageKey: 'buyer.order.error.notFound' };
  if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
  return { ok: false, messageKey: 'buyer.order.error.generic' };
}

/** GET /v1/public/orders/{id}. The client must carry this order's buyer token. */
export async function fetchBuyerOrder(
  client: ApiClient,
  orderId: string,
): Promise<{ ok: true; order: BuyerOrder } | Failure> {
  try {
    const { data, error, response } = await client.GET('/v1/public/orders/{id}', {
      params: { path: { id: orderId } },
    });
    if (data) return { ok: true, order: data };
    return describeOrderFailure(error, response.status);
  } catch {
    return OFFLINE_ORDER;
  }
}

/** POST /v1/public/orders/{id}/confirm-delivery. A 409 means the order already moved on. */
export async function confirmBuyerDelivery(
  client: ApiClient,
  orderId: string,
  idempotencyKey: string,
): Promise<{ ok: true; order: BuyerOrder } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/public/orders/{id}/confirm-delivery', {
      params: { path: { id: orderId }, header: { 'Idempotency-Key': idempotencyKey } },
    });
    if (data) return { ok: true, order: data };
    if (response.status === 409) return { ok: false, messageKey: 'buyer.confirm.error.conflict' };
    if (response.status === 401) return { ok: false, messageKey: 'buyer.order.error.link' };
    if (response.status === 404) return { ok: false, messageKey: 'buyer.order.error.notFound' };
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'buyer.confirm.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.confirm.error.offline' };
  }
}

/** POST /v1/public/orders/{id}/disputes. Opening one freezes release. */
export async function openBuyerDispute(
  client: ApiClient,
  orderId: string,
  body: OpenDisputeRequest,
  idempotencyKey: string,
  lang: Lang,
): Promise<{ ok: true; dispute: Dispute } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/public/orders/{id}/disputes', {
      params: {
        path: { id: orderId },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
      body,
    });
    if (data) return { ok: true, dispute: data };
    if (response.status === 409 || response.status === 422) {
      return { ok: false, messageKey: 'buyer.problem.error.conflict' };
    }
    if (response.status === 401) return { ok: false, messageKey: 'buyer.order.error.link' };
    if (response.status === 404) return { ok: false, messageKey: 'buyer.order.error.notFound' };
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'buyer.problem.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.problem.error.offline' };
  }
}
