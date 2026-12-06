import type { ApiClient, components } from '@wassla/api-client';
import type { Lang } from '@wassla/ui';
import { failure } from '../account/account-api';
import type { PageResult } from '../../lib/usePaged';
import type { ResourceResult } from '../../lib/useResource';

export type Notification = components['schemas']['Notification'];
export type NotificationList = components['schemas']['NotificationList'];

export const NOTIFICATIONS_PAGE_SIZE = 25;

/** GET /v1/notifications, one page. `onUnreadCount` receives the server's unread total. */
export async function fetchNotifications(
  client: ApiClient,
  lang: Lang,
  options: { unread: boolean; cursor?: string | undefined },
  onUnreadCount?: (count: number) => void,
): Promise<PageResult<Notification>> {
  try {
    const { data, error, response } = await client.GET('/v1/notifications', {
      params: {
        query: {
          limit: NOTIFICATIONS_PAGE_SIZE,
          ...(options.unread ? { unread: true } : {}),
          ...(options.cursor ? { cursor: options.cursor } : {}),
        },
        header: { 'Accept-Language': lang },
      },
    });
    if (data) {
      onUnreadCount?.(data.unread_count);
      return { ok: true, items: data.items, nextCursor: data.next_cursor ?? null };
    }
    return failure(
      error,
      response.status,
      'account.notifications.error.load',
      'account.notifications.error.offline',
    ) as PageResult<Notification>;
  } catch {
    return failure(
      null,
      0,
      'account.notifications.error.load',
      'account.notifications.error.offline',
      true,
    ) as PageResult<Notification>;
  }
}

/** POST /v1/notifications/{id}/read. */
export async function markNotificationRead(
  client: ApiClient,
  lang: Lang,
  id: string,
  idempotencyKey: string,
): Promise<ResourceResult<Notification>> {
  try {
    const { data, error, response } = await client.POST('/v1/notifications/{id}/read', {
      params: {
        path: { id },
        header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang },
      },
    });
    if (data) return { ok: true, value: data };
    return failure(
      error,
      response.status,
      'account.notifications.error.markFailed',
      'account.notifications.error.markOffline',
    );
  } catch {
    return failure(
      null,
      0,
      'account.notifications.error.markFailed',
      'account.notifications.error.markOffline',
      true,
    );
  }
}

/** POST /v1/notifications/read-all. */
export async function markAllNotificationsRead(
  client: ApiClient,
  lang: Lang,
  idempotencyKey: string,
): Promise<ResourceResult<number>> {
  try {
    const { data, error, response } = await client.POST('/v1/notifications/read-all', {
      params: { header: { 'Idempotency-Key': idempotencyKey, 'Accept-Language': lang } },
    });
    if (data) return { ok: true, value: data.marked };
    return failure(
      error,
      response.status,
      'account.notifications.error.markFailed',
      'account.notifications.error.markOffline',
    );
  } catch {
    return failure(
      null,
      0,
      'account.notifications.error.markFailed',
      'account.notifications.error.markOffline',
      true,
    );
  }
}

/** GET /v1/notifications?unread=true&limit=1 and read the unread total. Null on any failure. */
export async function fetchUnreadTotal(client: ApiClient, lang: Lang): Promise<number | null> {
  try {
    const { data } = await client.GET('/v1/notifications', {
      params: { query: { unread: true, limit: 1 }, header: { 'Accept-Language': lang } },
    });
    return data ? data.unread_count : null;
  } catch {
    return null;
  }
}
