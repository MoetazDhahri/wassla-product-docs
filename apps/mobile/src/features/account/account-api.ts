import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { ResourceResult } from '../../lib/useResource';

export type DeviceSession = components['schemas']['DeviceSession'];
export type EnvironmentInfo = components['schemas']['EnvironmentInfo'];
export type SupportRequest = components['schemas']['SupportRequest'];
export type SupportTopic = components['schemas']['SupportTopic'];
export type CreateSupportRequest = components['schemas']['CreateSupportRequest'];

/**
 * Turns a failed call into one message key. `threw` means the request never got an
 * answer (offline). A refused token asks the caller to end the session.
 */
export function failure<T>(
  error: unknown,
  status: number,
  fallback: MessageKey,
  offline: MessageKey,
  threw = false,
): ResourceResult<T> {
  if (threw) return { ok: false, messageKey: offline, unauthenticated: false };
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 429 || (isProblem(error) && error.message_key === 'error.rate_limited')) {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

/** GET /v1/sessions: the devices signed in to this account. */
export async function fetchSessions(
  client: ApiClient,
  lang: Lang,
): Promise<ResourceResult<DeviceSession[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/sessions', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items };
    return failure(
      error,
      response.status,
      'account.security.error.load',
      'account.security.error.offline',
    );
  } catch {
    return failure(null, 0, 'account.security.error.load', 'account.security.error.offline', true);
  }
}

/** DELETE /v1/sessions/{id}: signs one device out. Returns the devices that remain. */
export async function revokeSession(
  client: ApiClient,
  lang: Lang,
  sessionId: string,
  idempotencyKey: string,
): Promise<ResourceResult<DeviceSession[]>> {
  try {
    const { data, error, response } = await client.DELETE('/v1/sessions/{id}', {
      params: {
        path: { id: sessionId },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, value: data.items };
    return failure(
      error,
      response.status,
      'account.security.error.remove',
      'account.security.error.removeOffline',
    );
  } catch {
    return failure(
      null,
      0,
      'account.security.error.remove',
      'account.security.error.removeOffline',
      true,
    );
  }
}

/** GET /v1/meta/environment: Simulation or live, the clock and the service version. */
export async function fetchEnvironment(
  client: ApiClient,
): Promise<ResourceResult<EnvironmentInfo>> {
  try {
    const { data, error, response } = await client.GET('/v1/meta/environment', {});
    if (data) return { ok: true, value: data };
    return failure(
      error,
      response.status,
      'account.about.env.error.load',
      'account.about.env.error.offline',
    );
  } catch {
    return failure(
      null,
      0,
      'account.about.env.error.load',
      'account.about.env.error.offline',
      true,
    );
  }
}

/** POST /v1/support/requests: opens a support request and returns its reference. */
export async function createSupportRequest(
  client: ApiClient,
  lang: Lang,
  body: CreateSupportRequest,
  idempotencyKey: string,
): Promise<ResourceResult<SupportRequest>> {
  try {
    const { data, error, response } = await client.POST('/v1/support/requests', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body,
    });
    if (data) return { ok: true, value: data };
    if (response.status === 400 || response.status === 422) {
      return { ok: false, messageKey: 'error.validation_failed', unauthenticated: false };
    }
    return failure(error, response.status, 'account.help.error.send', 'account.help.error.offline');
  } catch {
    return failure(null, 0, 'account.help.error.send', 'account.help.error.offline', true);
  }
}
