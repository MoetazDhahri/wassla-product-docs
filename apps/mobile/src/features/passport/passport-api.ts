import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { ResourceResult } from '../../lib/useResource';
import { failureFor, offlineFailure } from './api-failure';

export type PassportStatus = components['schemas']['PassportStatus'];
export type PassportExport = components['schemas']['PassportExport'];

/** GET /v1/passport: how ready the activity record is. */
export async function fetchPassportStatus(
  client: ApiClient,
  lang: Lang,
): Promise<ResourceResult<PassportStatus>> {
  try {
    const { data, error, response } = await client.GET('/v1/passport', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return failureFor(error, response.status, 'passport.common.error.generic');
  } catch {
    return offlineFailure('passport.common.error.offline');
  }
}

/** POST /v1/passport/exports: generates the PDF. A retry of the same attempt reuses `key`. */
export async function generatePassport(
  client: ApiClient,
  lang: Lang,
  key: string,
): Promise<ResourceResult<PassportExport>> {
  try {
    const { data, error, response } = await client.POST('/v1/passport/exports', {
      params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    if (response.status === 422 || (isProblem(error) && error.code === 'passport_not_ready')) {
      return { ok: false, messageKey: 'passport.generate.error.notReady', unauthenticated: false };
    }
    return failureFor(error, response.status, 'passport.generate.error.generic');
  } catch {
    return offlineFailure('passport.generate.error.offline');
  }
}
