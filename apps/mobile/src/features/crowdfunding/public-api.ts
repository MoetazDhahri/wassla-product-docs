import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { PledgeBody } from './validate';

export type PublicCampaign = components['schemas']['PublicCampaign'];
export type PledgeCreated = components['schemas']['PledgeCreated'];
export type BackerPledge = components['schemas']['BackerPledge'];
export type PaymentSession = components['schemas']['PaymentSession'];

/** A public failure carries the message; `unavailable` sends the visitor to the "not found" panel. */
export type PublicFailure = { ok: false; messageKey: MessageKey; unavailable?: boolean };

function rateLimited(error: unknown): boolean {
  return isProblem(error) && error.message_key === 'error.rate_limited';
}

/** GET /v1/public/campaigns/{id}. No account and no token. A 404 is "not found", not an error. */
export async function fetchPublicCampaign(
  client: ApiClient,
  id: string,
  lang: Lang,
): Promise<{ ok: true; campaign: PublicCampaign } | PublicFailure> {
  try {
    const { data, error, response } = await client.GET('/v1/public/campaigns/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, campaign: data };
    if (response.status === 404) {
      return { ok: false, messageKey: 'crowdfunding.pub.notFound', unavailable: true };
    }
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'crowdfunding.pub.error.generic' };
  } catch {
    return { ok: false, messageKey: 'crowdfunding.pub.error.offline' };
  }
}

/**
 * POST /v1/public/campaigns/{id}/pledges. Returns a token for this pledge only and the partner
 * payment session. Reuse the same Idempotency-Key for a retry of the same form.
 */
export async function createPledge(
  client: ApiClient,
  id: string,
  body: PledgeBody,
  returnUrl: string,
  key: string,
  lang: Lang,
): Promise<{ ok: true; created: PledgeCreated } | PublicFailure> {
  try {
    const { data, error, response } = await client.POST('/v1/public/campaigns/{id}/pledges', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body: { ...body, language: lang, return_url: returnUrl },
    });
    if (data) return { ok: true, created: data };
    if (response.status === 409) {
      const code = isProblem(error) ? error.code : '';
      return {
        ok: false,
        messageKey:
          code === 'campaign_deadline_passed'
            ? 'crowdfunding.pledge.error.deadline'
            : 'crowdfunding.pledge.error.notActive',
      };
    }
    if (response.status === 404) {
      return { ok: false, messageKey: 'crowdfunding.pub.notFound', unavailable: true };
    }
    if (response.status === 422) return { ok: false, messageKey: 'crowdfunding.pledge.error.rule' };
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'crowdfunding.pledge.error.generic' };
  } catch {
    return { ok: false, messageKey: 'crowdfunding.pledge.error.offline' };
  }
}

/** GET /v1/public/pledges/{id}. The client must carry this pledge's backer token. */
export async function fetchBackerPledge(
  client: ApiClient,
  pledgeId: string,
  lang: Lang,
): Promise<{ ok: true; pledge: BackerPledge } | PublicFailure> {
  try {
    const { data, error, response } = await client.GET('/v1/public/pledges/{id}', {
      params: { path: { id: pledgeId }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, pledge: data };
    if (response.status === 401)
      return { ok: false, messageKey: 'crowdfunding.pledgeStatus.error.link' };
    if (response.status === 404) {
      return { ok: false, messageKey: 'crowdfunding.pledgeStatus.error.notFound' };
    }
    if (rateLimited(error)) return { ok: false, messageKey: 'error.rate_limited' };
    return { ok: false, messageKey: 'crowdfunding.pledgeStatus.error.generic' };
  } catch {
    return { ok: false, messageKey: 'crowdfunding.pledgeStatus.error.offline' };
  }
}
