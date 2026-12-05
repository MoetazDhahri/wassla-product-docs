import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

export type Link = components['schemas']['Link'];
export type LinkStatus = components['schemas']['LinkStatus'];

export const PAGE_SIZE = 25;

export type FetchLinksResult =
  | { ok: true; items: Link[]; nextCursor: string | null }
  | { ok: false; messageKey: MessageKey; unauthenticated: boolean };

/**
 * GET /v1/links, one page. Pass the previous `nextCursor` to continue. A 401 is
 * reported separately so the app can send the seller back to sign-in.
 */
export async function fetchLinks(
  client: ApiClient,
  lang: Lang,
  cursor?: string,
): Promise<FetchLinksResult> {
  try {
    const { data, error, response } = await client.GET('/v1/links', {
      params: {
        query: { limit: PAGE_SIZE, ...(cursor ? { cursor } : {}) },
        header: { 'Accept-Language': lang },
      },
    });

    if (data) {
      return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    }

    const unauthenticated =
      response.status === 401 ||
      (isProblem(error) && error.message_key === 'error.unauthenticated');
    if (unauthenticated) {
      return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
    }
    if (isProblem(error) && error.message_key === 'error.rate_limited') {
      return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
    }
    return { ok: false, messageKey: 'links.error.generic', unauthenticated: false };
  } catch {
    return { ok: false, messageKey: 'links.error.offline', unauthenticated: false };
  }
}
