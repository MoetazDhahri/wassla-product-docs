import { isProblem } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

export type Failure = { ok: false; messageKey: MessageKey; unauthenticated: boolean };

/** What a failed answer means for the seller, in plain words about their data. */
export function failureFor(error: unknown, status: number, fallback: MessageKey): Failure {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

/** A request that threw never reached the server: the seller is offline. */
export function offlineFailure(messageKey: MessageKey): Failure {
  return { ok: false, messageKey, unauthenticated: false };
}
