import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { PageResult } from '../../lib/usePaged';
import type { ResourceResult } from '../../lib/useResource';
import { failureFor, offlineFailure, type Failure } from '../passport/api-failure';

export type Partner = components['schemas']['Partner'];
export type Consent = components['schemas']['Consent'];
export type ConsentField = components['schemas']['ConsentField'];
export type CreateConsentRequest = components['schemas']['CreateConsentRequest'];
export type StepUpChallenge = components['schemas']['StepUpChallenge'];
export type StepUpPurpose = components['schemas']['StepUpPurpose'];

/**
 * CONTRACT GAP: `StepUpPurpose` has no value for sharing a file (`POST /v1/consents` needs a
 * grant "for the matching purpose", BR-SEC-11). The closest existing purpose is used so the
 * request stays valid against the contract. Change this one constant when the contract adds
 * a consent purpose.
 */
export const CONSENT_STEP_UP_PURPOSE: StepUpPurpose = 'assistant_confirm';

/** GET /v1/consents/partners. */
export async function fetchPartners(
  client: ApiClient,
  lang: Lang,
): Promise<ResourceResult<Partner[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/consents/partners', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items };
    return failureFor(error, response.status, 'passport.common.error.generic');
  } catch {
    return offlineFailure('passport.common.error.offline');
  }
}

/** GET /v1/consents, one page. */
export async function fetchConsentsPage(
  client: ApiClient,
  lang: Lang,
  cursor?: string,
): Promise<PageResult<Consent>> {
  try {
    const { data, error, response } = await client.GET('/v1/consents', {
      params: {
        query: cursor ? { cursor } : {},
        header: { 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return failureFor(error, response.status, 'passport.common.error.generic');
  } catch {
    return offlineFailure('passport.common.error.offline');
  }
}

/** POST /v1/auth/step-up/challenge. */
export async function startStepUp(
  client: ApiClient,
  lang: Lang,
  purpose: StepUpPurpose,
  key: string,
): Promise<ResourceResult<StepUpChallenge>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/challenge', {
      params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body: { purpose },
    });
    if (data) return { ok: true, value: data };
    return failureFor(error, response.status, 'passport.stepUp.error.start');
  } catch {
    return offlineFailure('passport.stepUp.error.offline');
  }
}

/** POST /v1/auth/step-up/verify: returns the grant sent later in `X-Step-Up-Grant`. */
export async function verifyStepUp(
  client: ApiClient,
  lang: Lang,
  body: { challenge_id: string; proof: string },
  key: string,
): Promise<ResourceResult<string>> {
  try {
    const { data, error, response } = await client.POST('/v1/auth/step-up/verify', {
      params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body: { challenge_id: body.challenge_id, method: 'otp', proof: body.proof },
    });
    if (data) return { ok: true, value: data.grant };
    if (response.status === 422 || (isProblem(error) && error.code === 'otp_invalid')) {
      return { ok: false, messageKey: 'passport.stepUp.error.codeWrong', unauthenticated: false };
    }
    return failureFor(error, response.status, 'passport.stepUp.error.start');
  } catch {
    return offlineFailure('passport.stepUp.error.offline');
  }
}

export type CreateConsentResult =
  { ok: true; consent: Consent } | Failure | { ok: false; stepUpRequired: true };

/** POST /v1/consents. A missing or stale grant comes back as `stepUpRequired`. */
export async function createConsent(
  client: ApiClient,
  lang: Lang,
  body: CreateConsentRequest,
  grant: string,
  key: string,
): Promise<CreateConsentResult> {
  try {
    const { data, error, response } = await client.POST('/v1/consents', {
      params: {
        header: { 'Idempotency-Key': key, 'X-Step-Up-Grant': grant, 'Accept-Language': lang },
      },
      body,
    });
    if (data) return { ok: true, consent: data };
    if (isProblem(error) && error.code === 'step_up_required') {
      return { ok: false, stepUpRequired: true };
    }
    if (response.status === 401) return failureFor(error, 401, 'passport.share.error.generic');
    let fallback: MessageKey = 'passport.share.error.generic';
    if (response.status === 422 || response.status === 400) fallback = 'passport.share.error.rule';
    else if (response.status === 502 || response.status === 503) {
      fallback = 'passport.share.error.partnerUnavailable';
    } else if (isProblem(error) && error.code === 'partner_unavailable') {
      fallback = 'passport.share.error.partnerUnavailable';
    }
    return failureFor(error, response.status, fallback);
  } catch {
    return offlineFailure('passport.share.error.offline');
  }
}

export type RevokeResult =
  { ok: true; consent: Consent } | Failure | { ok: false; alreadyEnded: true };

/** DELETE /v1/consents/{id}. A 409 means the sharing had already ended. */
export async function revokeConsent(
  client: ApiClient,
  lang: Lang,
  id: string,
  key: string,
): Promise<RevokeResult> {
  try {
    const { data, error, response } = await client.DELETE('/v1/consents/{id}', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': key, 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, consent: data };
    if (response.status === 409 || response.status === 404) {
      return { ok: false, alreadyEnded: true };
    }
    return failureFor(error, response.status, 'passport.consents.stop.error');
  } catch {
    return offlineFailure('passport.consents.stop.offline');
  }
}
