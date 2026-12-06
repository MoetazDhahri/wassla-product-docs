import { isProblem, type ApiClient, type components } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

export type Notification = components['schemas']['Notification'];

export const NOTIFICATIONS_PAGE_SIZE = 25;

export type NotificationsFailure = {
  ok: false;
  messageKey: MessageKey;
  unauthenticated: boolean;
};

export type FetchNotificationsResult =
  | {
      ok: true;
      items: Notification[];
      nextCursor: string | null;
      unreadCount: number;
    }
  | NotificationsFailure;

export type MarkReadResult = { ok: true; notification: Notification } | NotificationsFailure;

function describe(error: unknown, status: number, generic: MessageKey): NotificationsFailure {
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true };
  }
  if (isProblem(error) && error.message_key === 'error.rate_limited') {
    return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false };
  }
  return { ok: false, messageKey: generic, unauthenticated: false };
}

const OFFLINE: NotificationsFailure = {
  ok: false,
  messageKey: 'notifications.error.offline',
  unauthenticated: false,
};

/** GET /v1/notifications, one page, newest first. */
export async function fetchNotifications(
  client: ApiClient,
  cursor?: string,
): Promise<FetchNotificationsResult> {
  try {
    const { data, error, response } = await client.GET('/v1/notifications', {
      params: {
        query: {
          limit: NOTIFICATIONS_PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
        },
      },
    });
    if (data) {
      return {
        ok: true,
        items: data.items,
        nextCursor: data.next_cursor ?? null,
        unreadCount: data.unread_count,
      };
    }
    return describe(error, response.status, 'notifications.error.generic');
  } catch {
    return OFFLINE;
  }
}

/** POST /v1/notifications/{id}/read. */
export async function markNotificationRead(
  client: ApiClient,
  id: string,
  idempotencyKey: string,
): Promise<MarkReadResult> {
  try {
    const { data, error, response } = await client.POST('/v1/notifications/{id}/read', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': idempotencyKey },
      },
    });
    if (data) return { ok: true, notification: data };
    return describe(error, response.status, 'notifications.error.markRead');
  } catch {
    return { ok: false, messageKey: 'notifications.error.markRead', unauthenticated: false };
  }
}
