import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { Link } from './fetch-links';

export type UpdateLinkRequest = components['schemas']['UpdateLinkRequest'];

export type LinkFailure = { ok: false; messageKey: MessageKey; unauthenticated: boolean };
export type LinkResult = { ok: true; link: Link } | LinkFailure;

/** What a failed request means for the seller, in terms of their link and their money. */
function describe(
  error: unknown,
  status: number,
  fallback: MessageKey,
  invalid: MessageKey,
): LinkFailure {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 404) {
    return { ok: false, messageKey: 'linkDetail.error.notFound', unauthenticated: false };
  }
  // 403 and 409: a paid order exists or the link is already in another state.
  if (status === 403 || status === 409) {
    return { ok: false, messageKey: 'linkDetail.error.locked', unauthenticated: false };
  }
  if (status === 400 || status === 422) {
    return { ok: false, messageKey: invalid, unauthenticated: false };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

function offline(messageKey: MessageKey): LinkFailure {
  return { ok: false, messageKey, unauthenticated: false };
}

/** GET /v1/links/{id}. */
export async function fetchLink(client: ApiClient, id: string, lang: Lang): Promise<LinkResult> {
  try {
    const { data, error, response } = await client.GET('/v1/links/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, link: data };
    return describe(error, response.status, 'linkDetail.error.generic', 'linkDetail.error.generic');
  } catch {
    return offline('linkDetail.error.offline');
  }
}

/** PATCH /v1/links/{id}. Only the fields that changed are sent. */
export async function updateLink(
  client: ApiClient,
  id: string,
  body: UpdateLinkRequest,
  idempotencyKey: string,
): Promise<LinkResult> {
  try {
    const { data, error, response } = await client.PATCH('/v1/links/{id}', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
      body,
    });
    if (data) return { ok: true, link: data };
    return describe(error, response.status, 'linkDetail.error.saveFailed', 'error.amount_invalid');
  } catch {
    return offline('linkDetail.error.saveOffline');
  }
}

/** POST /v1/links/{id}/disable. */
export async function disableLink(
  client: ApiClient,
  id: string,
  idempotencyKey: string,
): Promise<LinkResult> {
  try {
    const { data, error, response } = await client.POST('/v1/links/{id}/disable', {
      params: { path: { id }, header: { 'Idempotency-Key': idempotencyKey } },
    });
    if (data) return { ok: true, link: data };
    return describe(
      error,
      response.status,
      'linkDetail.error.disableFailed',
      'linkDetail.error.disableFailed',
    );
  } catch {
    return offline('linkDetail.error.disableOffline');
  }
}
