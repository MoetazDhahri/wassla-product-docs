import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

export type Dispute = components['schemas']['Dispute'];
export type DisputeState = components['schemas']['DisputeState'];
export type DisputeReason = components['schemas']['DisputeReason'];

export const DISPUTES_PAGE_SIZE = 25;

export type DisputesFailure = {
  ok: false;
  messageKey: MessageKey;
  unauthenticated: boolean;
};

export type FetchDisputesResult =
  { ok: true; items: Dispute[]; nextCursor: string | null } | DisputesFailure;

export type FetchDisputeResult = { ok: true; dispute: Dispute } | DisputesFailure;

function describe(error: unknown, status: number, generic: MessageKey): DisputesFailure {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (status === 404) {
    return { ok: false, messageKey: 'disputes.error.notFound', unauthenticated: false };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: generic, unauthenticated: false };
}

const OFFLINE: DisputesFailure = {
  ok: false,
  messageKey: 'disputes.error.offline',
  unauthenticated: false,
};

/** GET /v1/disputes, one page, newest first. */
export async function fetchDisputes(
  client: ApiClient,
  cursor?: string,
): Promise<FetchDisputesResult> {
  try {
    const { data, error, response } = await client.GET('/v1/disputes', {
      params: {
        query: {
          limit: DISPUTES_PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
        },
      },
    });
    if (data) return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    return describe(error, response.status, 'disputes.error.generic');
  } catch {
    return OFFLINE;
  }
}

/** GET /v1/disputes/{id}, including the buyer's report. */
export async function fetchDispute(client: ApiClient, id: string): Promise<FetchDisputeResult> {
  try {
    const { data, error, response } = await client.GET('/v1/disputes/{id}', {
      params: { path: { id } },
    });
    if (data) return { ok: true, dispute: data };
    return describe(error, response.status, 'disputes.error.generic');
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/disputes/{id}/response; the seller has 72 hours (`BR-DSP-02`). */
export async function respondToDispute(
  client: ApiClient,
  id: string,
  text: string,
  idempotencyKey: string,
): Promise<FetchDisputeResult> {
  try {
    const { data, error, response } = await client.POST('/v1/disputes/{id}/response', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': idempotencyKey },
      },
      body: { text } as never,
    });
    if (data) return { ok: true, dispute: data };
    return describe(error, response.status, 'disputes.reply.error');
  } catch {
    return { ok: false, messageKey: 'disputes.reply.error', unauthenticated: false };
  }
}
