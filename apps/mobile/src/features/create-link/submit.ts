import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { CreateLinkRequest } from './validate';

export type Link = components['schemas']['Link'];

export type SubmitResult = { ok: true; link: Link } | { ok: false; messageKey: MessageKey };

const KNOWN_ERRORS: Partial<Record<string, MessageKey>> = {
  'error.limit_exceeded': 'error.limit_exceeded',
  'error.rate_limited': 'error.rate_limited',
  'error.unauthenticated': 'error.unauthenticated',
  'error.partner_unavailable': 'error.partner_unavailable',
  'error.validation_failed': 'error.validation_failed',
  'error.amount_invalid': 'error.amount_invalid',
};

/**
 * POST /v1/links through the typed client. The same Idempotency-Key must be
 * reused for a retry of the same payload so a lost response never creates a
 * second link. Every failure maps to a message that says what happened to the
 * money (nothing moved) and what to do next.
 */
export async function submitCreateLink(
  client: ApiClient,
  body: CreateLinkRequest,
  idempotencyKey: string,
  lang: Lang,
): Promise<SubmitResult> {
  try {
    const { data, error } = await client.POST('/v1/links', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body,
    });

    if (data) {
      return { ok: true, link: data };
    }

    if (isProblem(error)) {
      return { ok: false, messageKey: KNOWN_ERRORS[error.message_key] ?? 'error.generic' };
    }
    return { ok: false, messageKey: 'error.generic' };
  } catch {
    // fetch rejected: no connection, or the host is unreachable.
    return { ok: false, messageKey: 'error.offline' };
  }
}
