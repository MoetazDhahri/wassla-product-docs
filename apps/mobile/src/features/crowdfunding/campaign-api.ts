import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';
import type { CreateCampaignRequest, DeliveryBody } from './validate';

export type Campaign = components['schemas']['Campaign'];
export type EscrowContract = components['schemas']['EscrowContract'];
export type ContractEvent = components['schemas']['ContractEvent'];

export const CAMPAIGNS_PAGE_SIZE = 25;

export type Failure = { ok: false; messageKey: MessageKey; unauthenticated: boolean };

function problemCode(error: unknown): string {
  return isProblem(error) ? error.code : '';
}

/** Maps a refusal to a plain sentence. `fallback` is the screen's own generic message. */
function describe(error: unknown, status: number, fallback: MessageKey): Failure {
  const code = problemCode(error);
  const fail = (messageKey: MessageKey): Failure => ({
    ok: false,
    messageKey,
    unauthenticated: false,
  });
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 404) return fail('crowdfunding.error.notFound');
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return fail('error.rate_limited');
  }
  if (code === 'campaign_has_pledges') return fail('crowdfunding.error.hasPledges');
  if (code === 'campaign_not_active') return fail('crowdfunding.error.notActive');
  if (code === 'campaign_deadline_passed') return fail('crowdfunding.error.deadlinePassed');
  if (code === 'version_conflict') return fail('crowdfunding.error.conflict');
  if (code === 'goal_below_minimum') return fail('crowdfunding.create.error.goalTooLow');
  if (code === 'deadline_in_past') return fail('crowdfunding.create.error.deadlinePast');
  if (status === 400) return fail(fallback);
  return fail(fallback);
}

function offline(messageKey: MessageKey): Failure {
  return { ok: false, messageKey, unauthenticated: false };
}

const OFFLINE: Failure = offline('crowdfunding.error.offline');

/** GET /v1/campaigns, one page, newest first. */
export async function fetchCampaigns(
  client: ApiClient,
  options: { cursor?: string; lang: Lang },
): Promise<{ ok: true; items: Campaign[]; nextCursor: string | null } | Failure> {
  try {
    const { data, error, response } = await client.GET('/v1/campaigns', {
      params: {
        query: {
          limit: CAMPAIGNS_PAGE_SIZE,
          ...(options.cursor ? { cursor: options.cursor } : {}),
        },
        header: { 'Accept-Language': options.lang },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return describe(error, response.status, 'crowdfunding.error.load');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/campaigns/{id}. */
export async function fetchCampaign(
  client: ApiClient,
  id: string,
  lang: Lang,
): Promise<{ ok: true; campaign: Campaign } | Failure> {
  try {
    const { data, error, response } = await client.GET('/v1/campaigns/{id}', {
      params: { path: { id }, header: { 'Accept-Language': lang } },
    });
    if (data) return { ok: true, campaign: data };
    return describe(error, response.status, 'crowdfunding.error.load');
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/campaigns. A retry of the same form must reuse `key`. */
export async function createCampaign(
  client: ApiClient,
  body: CreateCampaignRequest,
  key: string,
  lang: Lang,
): Promise<{ ok: true; campaign: Campaign } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/campaigns', {
      params: { header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body,
    });
    if (data) return { ok: true, campaign: data };
    const failure = describe(error, response.status, 'crowdfunding.create.error.generic');
    return response.status === 400
      ? { ...failure, messageKey: 'crowdfunding.create.error.validation' }
      : failure;
  } catch {
    return offline('crowdfunding.create.error.offline');
  }
}

/** POST /v1/campaigns/{id}/activate: open the draft for pledges. */
export async function activateCampaign(
  client: ApiClient,
  id: string,
  key: string,
  lang: Lang,
): Promise<{ ok: true; campaign: Campaign } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/campaigns/{id}/activate', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
    });
    if (data) return { ok: true, campaign: data };
    return describe(error, response.status, 'crowdfunding.error.action');
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/campaigns/{id}/cancel. Refused with `campaign_has_pledges` once anyone has pledged. */
export async function cancelCampaign(
  client: ApiClient,
  id: string,
  key: string,
  lang: Lang,
): Promise<{ ok: true; campaign: Campaign } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/campaigns/{id}/cancel', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
    });
    if (data) return { ok: true, campaign: data };
    return describe(error, response.status, 'crowdfunding.error.action');
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/campaigns/{id}/delivery-declaration. Moves no money: Wassla approves delivery. */
export async function declareDelivery(
  client: ApiClient,
  id: string,
  body: DeliveryBody,
  key: string,
  lang: Lang,
): Promise<{ ok: true; contract: EscrowContract } | Failure> {
  try {
    const { data, error, response } = await client.POST('/v1/campaigns/{id}/delivery-declaration', {
      params: { path: { id }, header: { 'Idempotency-Key': key, 'Accept-Language': lang } },
      body,
    });
    if (data) return { ok: true, contract: data };
    return describe(error, response.status, 'crowdfunding.error.action');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/campaigns/{id}/contract and its event history together: the screen shows both or neither. */
export async function fetchContract(
  client: ApiClient,
  id: string,
  lang: Lang,
): Promise<{ ok: true; contract: EscrowContract; events: ContractEvent[] } | Failure> {
  try {
    const params = { path: { id }, header: { 'Accept-Language': lang } };
    const [contract, events] = await Promise.all([
      client.GET('/v1/campaigns/{id}/contract', { params }),
      client.GET('/v1/campaigns/{id}/contract/events', { params }),
    ]);
    if (contract.data && events.data) {
      return { ok: true, contract: contract.data, events: events.data.items };
    }
    return contract.data
      ? describe(events.error, events.response.status, 'crowdfunding.error.load')
      : describe(contract.error, contract.response.status, 'crowdfunding.error.load');
  } catch {
    return OFFLINE;
  }
}
