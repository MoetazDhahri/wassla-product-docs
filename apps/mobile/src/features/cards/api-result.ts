import { isProblem } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

/** A failed call, reduced to what a screen needs: words, whether to sign out, and the contract code. */
export interface ApiFailure {
  ok: false;
  messageKey: MessageKey;
  /** The token was refused: the seller must sign in again. */
  unauthenticated: boolean;
  /** The contract's `code`, for example `step_up_required` or `otp_invalid`. Null when offline. */
  code: string | null;
  status: number;
  /** The request never reached the server. */
  offline: boolean;
  retryAfterSeconds: number | null;
}

export type ApiResult<T> = { ok: true; value: T } | ApiFailure;

/** Turns an error response into a failure. `fallback` is the screen's own words for "something went wrong". */
export function failureFrom(error: unknown, status: number, fallback: MessageKey): ApiFailure {
  const problem = isProblem(error) ? error : null;
  const code = problem?.code ?? null;
  const base = {
    code,
    status,
    offline: false,
    retryAfterSeconds: problem?.retry_after_seconds ?? null,
  };
  const stepUp = code === 'step_up_required';
  if (!stepUp && (status === 401 || problem?.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true, ...base };
  }
  if (status === 429 || problem?.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false, ...base };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false, ...base };
}

/** The request threw: there is no network. */
export function offlineFailure(offlineKey: MessageKey): ApiFailure {
  return {
    ok: false,
    messageKey: offlineKey,
    unauthenticated: false,
    code: null,
    status: 0,
    offline: true,
    retryAfterSeconds: null,
  };
}
