import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { AuthTokens } from '../../auth/SessionProvider';
import type { MessageKey } from '../../i18n/messages';

export type OtpChallenge = components['schemas']['OtpChallenge'];

export type RequestOtpResult =
  { ok: true; challenge: OtpChallenge } | { ok: false; messageKey: MessageKey };

export type VerifyOtpResult =
  { ok: true; tokens: AuthTokens } | { ok: false; messageKey: MessageKey };

function failure(error: unknown, wrongInput: MessageKey): { ok: false; messageKey: MessageKey } {
  if (isProblem(error)) {
    if (error.message_key === 'error.rate_limited') {
      return { ok: false, messageKey: 'error.rate_limited' };
    }
    if (error.message_key === 'error.validation_failed') {
      return { ok: false, messageKey: wrongInput };
    }
    if (error.message_key === 'error.partner_unavailable') {
      return { ok: false, messageKey: 'signIn.error.unavailable' };
    }
  }
  return { ok: false, messageKey: 'signIn.error.generic' };
}

/** POST /v1/auth/otp/request. A retry of the same number reuses the key. */
export async function requestOtp(
  client: ApiClient,
  phoneNumber: string,
  idempotencyKey: string,
  lang: Lang,
): Promise<RequestOtpResult> {
  try {
    const { data, error } = await client.POST('/v1/auth/otp/request', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { phone_number: phoneNumber },
    });
    if (data) return { ok: true, challenge: data };
    return failure(error, 'signIn.error.phoneInvalid');
  } catch {
    return { ok: false, messageKey: 'signIn.error.offline' };
  }
}

/** POST /v1/auth/otp/verify. */
export async function verifyOtp(
  client: ApiClient,
  challengeId: string,
  code: string,
  idempotencyKey: string,
  lang: Lang,
): Promise<VerifyOtpResult> {
  try {
    const { data, error } = await client.POST('/v1/auth/otp/verify', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { challenge_id: challengeId, code },
    });
    if (data) return { ok: true, tokens: data };
    return failure(error, 'signIn.error.codeWrong');
  } catch {
    return { ok: false, messageKey: 'signIn.error.offline' };
  }
}
