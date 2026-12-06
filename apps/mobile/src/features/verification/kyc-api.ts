import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';
import type { ResourceResult } from '../../lib/useResource';

/** The languages the API accepts in `Accept-Language`. */
export type ApiLang = components['schemas']['Language'];

export type KycStatus = components['schemas']['KycStatus'];
export type KycChecklistItem = components['schemas']['KycChecklistItem'];
export type KycDocumentKind = components['schemas']['KycDocumentKind'];
export type KycLevel = components['schemas']['KycLevel'];
export type Limits = components['schemas']['Limits'];
export type PayoutAccount = components['schemas']['PayoutAccount'];

type Fail = { ok: false; messageKey: MessageKey; unauthenticated: boolean };

function fail(error: unknown, status: number, fallback: MessageKey): Fail {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: fallback, unauthenticated: false };
}

const OFFLINE: Fail = {
  ok: false,
  messageKey: 'verification.error.offline',
  unauthenticated: false,
};

/** GET /v1/kyc/status. */
export async function fetchKycStatus(
  client: ApiClient,
  lang: ApiLang,
): Promise<ResourceResult<KycStatus>> {
  try {
    const { data, error, response } = await client.GET('/v1/kyc/status', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    return fail(error, response.status, 'verification.error.load');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/limits. */
export async function fetchLimits(client: ApiClient): Promise<ResourceResult<Limits>> {
  try {
    const { data, error, response } = await client.GET('/v1/limits', {});
    if (data) return { ok: true, value: data };
    return fail(error, response.status, 'verification.error.load');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/kyc/payout-accounts (wallet proposal, read only). */
export async function fetchPayoutAccounts(
  client: ApiClient,
  lang: ApiLang,
): Promise<ResourceResult<PayoutAccount[]>> {
  try {
    const { data, error, response } = await client.GET('/v1/kyc/payout-accounts', {
      params: { header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.items };
    return fail(error, response.status, 'verification.error.load');
  } catch {
    return OFFLINE;
  }
}

/**
 * How many orders were released. The contract has no "released with no dispute" counter, so this
 * counts orders in state RELEASED (a disputed order has another state while it is open).
 */
export async function fetchReleasedCount(client: ApiClient): Promise<ResourceResult<number>> {
  try {
    const { data, error, response } = await client.GET('/v1/orders', {
      params: { query: { limit: 25, state: 'RELEASED' } },
    });
    if (data) return { ok: true, value: data.items.length };
    return fail(error, response.status, 'verification.error.load');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/meta/environment: true in the sandbox. A failure just means "not a simulation". */
export async function fetchIsSimulation(client: ApiClient): Promise<boolean> {
  try {
    const { data } = await client.GET('/v1/meta/environment', {});
    return data?.simulation === true;
  } catch {
    return false;
  }
}

export type ActionResult<T> = { ok: true; value: T } | Fail;

/** POST /v1/kyc/documents: attaches an uploaded photo to the verification file. */
export async function registerDocument(
  client: ApiClient,
  kind: KycDocumentKind,
  uploadId: string,
  idempotencyKey: string,
  lang: ApiLang,
): Promise<ActionResult<KycChecklistItem>> {
  try {
    const { data, error, response } = await client.POST('/v1/kyc/documents', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
      body: { kind, upload_id: uploadId },
    });
    if (data) return { ok: true, value: data };
    if (response.status === 422) {
      return {
        ok: false,
        messageKey: 'verification.error.documentInvalid',
        unauthenticated: false,
      };
    }
    if (response.status === 409) {
      return {
        ok: false,
        messageKey: 'verification.error.alreadyUnderReview',
        unauthenticated: false,
      };
    }
    return fail(error, response.status, 'verification.error.saveFailed');
  } catch {
    return { ok: false, messageKey: 'verification.capture.offlineKept', unauthenticated: false };
  }
}

/** POST /v1/kyc/submit: sends the file for review and returns the new status. */
export async function submitKyc(
  client: ApiClient,
  idempotencyKey: string,
  lang: ApiLang,
): Promise<ActionResult<KycStatus>> {
  try {
    const { data, error, response } = await client.POST('/v1/kyc/submit', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data };
    if (response.status === 422) {
      return { ok: false, messageKey: 'verification.error.submitRefused', unauthenticated: false };
    }
    if (response.status === 409) {
      return {
        ok: false,
        messageKey: 'verification.error.alreadyUnderReview',
        unauthenticated: false,
      };
    }
    return fail(error, response.status, 'verification.error.submitFailed');
  } catch {
    return { ok: false, messageKey: 'verification.error.saveOffline', unauthenticated: false };
  }
}
