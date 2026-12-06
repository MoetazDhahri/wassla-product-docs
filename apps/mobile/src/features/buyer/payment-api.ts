import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { Failure } from './buyer-api';

export type PaymentSession = components['schemas']['PaymentSession'];
export type PaymentSessionState = components['schemas']['PaymentSessionState'];

/** The states a session ends in. `PENDING` is the only one that can still change. */
export function isFinalPaymentState(state: string): boolean {
  return state === 'PAID' || state === 'NOT_COMPLETED' || state === 'EXPIRED';
}

/**
 * POST /v1/public/orders/{id}/payment-session. The same key, or a second tap while a
 * session is pending, returns the existing session (200) instead of charging twice.
 */
export async function startPaymentSession(
  client: ApiClient,
  orderId: string,
  returnUrl: string,
  idempotencyKey: string,
  lang: Lang,
): Promise<{ ok: true; session: PaymentSession } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/public/orders/{id}/payment-session', {
      params: {
        path: { id: orderId },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
      body: { return_url: returnUrl },
    });
    if (data) return { ok: true, session: data };
    if (response.status === 409) {
      const code = isProblem(error) ? error.code : '';
      if (code === 'link_expired') return { ok: false, messageKey: 'buyer.pay.error.expired' };
      if (code === 'out_of_stock') return { ok: false, messageKey: 'buyer.pay.error.outOfStock' };
      return { ok: false, messageKey: 'buyer.pay.error.notPayable' };
    }
    if (response.status === 401) return { ok: false, messageKey: 'buyer.order.error.link' };
    if (response.status === 404) return { ok: false, messageKey: 'buyer.order.error.notFound' };
    if (isProblem(error) && error.message_key === 'error.rate_limited') {
      return { ok: false, messageKey: 'error.rate_limited' };
    }
    return { ok: false, messageKey: 'buyer.pay.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.pay.error.offline' };
  }
}

/** GET /v1/public/orders/{id}/payment-session. `PAID` shows only after the partner confirms capture. */
export async function fetchPaymentSession(
  client: ApiClient,
  orderId: string,
  lang: Lang,
): Promise<{ ok: true; session: PaymentSession } | Failure> {
  try {
    const { data, error, response } = await client.GET('/v1/public/orders/{id}/payment-session', {
      params: { path: { id: orderId }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, session: data };
    if (response.status === 401) return { ok: false, messageKey: 'buyer.order.error.link' };
    if (response.status === 404) return { ok: false, messageKey: 'buyer.order.error.notFound' };
    if (isProblem(error) && error.message_key === 'error.rate_limited') {
      return { ok: false, messageKey: 'error.rate_limited' };
    }
    return { ok: false, messageKey: 'buyer.return.error.generic' };
  } catch {
    return { ok: false, messageKey: 'buyer.return.error.offline' };
  }
}

/** Orders in these states can still be paid. */
export function canPay(state: string): boolean {
  return state === 'CREATED' || state === 'AWAITING_PAYMENT';
}
