import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';
import type { ResourceResult } from '../../lib/useResource';

export type SellerProfile = components['schemas']['SellerProfile'];
export type SellerProfileUpdate = components['schemas']['SellerProfileUpdate'];
export type Limits = components['schemas']['Limits'];
export type NotificationPreferences = components['schemas']['NotificationPreferences'];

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

/** GET /v1/me. */
export async function fetchProfile(client: ApiClient): Promise<ResourceResult<SellerProfile>> {
  try {
    const { data, error, response } = await client.GET('/v1/me', {});
    if (data) return { ok: true, value: data };
    return failure(error, response.status, 'settings.error.load', 'settings.error.offline');
  } catch {
    return failure(null, 0, 'settings.error.load', 'settings.error.offline', true);
  }
}

/** GET /v1/limits. */
export async function fetchLimits(client: ApiClient): Promise<ResourceResult<Limits>> {
  try {
    const { data, error, response } = await client.GET('/v1/limits', {});
    if (data) return { ok: true, value: data };
    return failure(error, response.status, 'settings.error.load', 'settings.error.offline');
  } catch {
    return failure(null, 0, 'settings.error.load', 'settings.error.offline', true);
  }
}

/** PATCH /v1/me. Returns the profile as the server now has it. */
export async function saveProfile(
  client: ApiClient,
  body: SellerProfileUpdate,
  idempotencyKey: string,
): Promise<ResourceResult<SellerProfile>> {
  try {
    const { data, error, response } = await client.PATCH('/v1/me', {
      params: { header: { 'Idempotency-Key': idempotencyKey } },
      body,
    });
    if (data) return { ok: true, value: data };
    return failure(
      error,
      response.status,
      'settings.error.saveFailed',
      'settings.error.saveOffline',
    );
  } catch {
    return failure(null, 0, 'settings.error.saveFailed', 'settings.error.saveOffline', true);
  }
}
