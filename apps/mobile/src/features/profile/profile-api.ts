import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';
import type { ResourceResult } from '../../lib/useResource';
import type { ApiLang } from '../verification/kyc-api';

export type BusinessProfile = components['schemas']['BusinessProfile'];
export type BusinessProfileUpdate = components['schemas']['UpdateBusinessProfileRequest'];

function failure<T>(
  error: unknown,
  status: number,
  fallback: MessageKey,
  offlineKey: MessageKey,
  threw = false,
): ResourceResult<T> {
  if (threw) return { ok: false, messageKey: offlineKey, unauthenticated: false };
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

/** GET /v1/me/business. */
export async function fetchBusinessProfile(
  client: ApiClient,
  lang: ApiLang,
): Promise<ResourceResult<BusinessProfile>> {
  try {
    const { data, error, response } = await client.GET('/v1/me/business', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failure(error, response.status, 'verification.error.load', 'verification.error.offline');
  } catch {
    return failure(null, 0, 'verification.error.load', 'verification.error.offline', true);
  }
}

/** PATCH /v1/me/business. Returns the profile as the server now has it. */
export async function saveBusinessProfile(
  client: ApiClient,
  body: BusinessProfileUpdate,
  idempotencyKey: string,
  lang: ApiLang,
): Promise<ResourceResult<BusinessProfile>> {
  try {
    const { data, error, response } = await client.PATCH('/v1/me/business', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body,
    });
    if (data) return { ok: true, value: data };
    return failure(
      error,
      response.status,
      'verification.error.saveFailed',
      'verification.error.saveOffline',
    );
  } catch {
    return failure(
      null,
      0,
      'verification.error.saveFailed',
      'verification.error.saveOffline',
      true,
    );
  }
}
