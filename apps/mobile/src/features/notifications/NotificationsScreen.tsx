import { useCallback, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { useSimulation } from '../../api/EnvironmentProvider';
import { Alert, BackButton, Failed, Loading, Note } from '../account/ui';
import { useSession } from '../../auth/SessionProvider';
import {
  bodyKey,
  groupOf,
  GROUP_ORDER,
  knownKind,
  moneyChip,
  notificationPath,
  titleKey,
  type Notification,
  type NotificationGroup,
} from './look';
import { notificationPath as deepLinkPath } from './deep-link';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications-api';

type LegacyNotification = Notification & {
  title?: string;
  body?: string;
  read_at?: string | null;
  deep_link?: string | null;
};

type Filter = 'all' | 'unread';

/**
 * SC-43 Notification centre: everything the app told the seller, grouped, newest first.
 * Tapping an item marks it read and opens its screen through `onOpenPath` (an unknown
 * screen only marks it read).
 */
export function NotificationsScreen({
  onOpenPath,
  onOpen,
  onCreateLink,
  onBack,
}: {
  onOpenPath?: (path: string) => void;
  onOpen?: (path: string) => void;
  onCreateLink?: () => void;
  onBack?: () => void;
}) {
  const openPath = onOpenPath ?? onOpen;
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<MessageKey | null>(null);
  const [allMarked, setAllMarked] = useState(false);
  const [busy, setBusy] = useState(false);
  // One key per notification, and one for "mark all"; a retry reuses it until it succeeds.
  const keys = useRef(new Map<string, string>());

  const simulation = useSimulation();

  const fetchPage = useCallback(
    (cursor?: string) =>
      fetchNotifications(client, lang, { unread: filter === 'unread', cursor }, setUnreadCount),
    [client, lang, filter],
  );
  const list = usePaged(fetchPage);

  const keyFor = (name: string): string => {
    const existing = keys.current.get(name);
    if (existing) return existing;
    const fresh = newIdempotencyKey();
    keys.current.set(name, fresh);
    return fresh;
  };

  const isRead = (item: Notification) =>
    item.read || (item as LegacyNotification).read_at != null || readIds.has(item.id);

  const markOne = async (item: Notification) => {
    if (isRead(item)) return;
    const result = await markNotificationRead(client, lang, item.id, keyFor(item.id));
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    keys.current.delete(item.id);
    setReadIds((current) => new Set(current).add(item.id));
    setUnreadCount((count) => (count === null ? count : Math.max(0, count - 1)));
  };

  const open = (item: Notification) => {
    setError(null);
    setAllMarked(false);
    const path = item.target
      ? notificationPath(item.target)
      : deepLinkPath((item as LegacyNotification).deep_link ?? null);
    void markOne(item);
    if (path) openPath?.(path);
  };

  const markAll = async () => {
    setBusy(true);
    setError(null);
    setAllMarked(false);
    const result = await markAllNotificationsRead(client, lang, keyFor('read-all'));
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setError(result.messageKey);
      return;
    }
    keys.current.delete('read-all');
    setAllMarked(true);
    setReadIds(new Set());
    setUnreadCount(0);
    void list.reload();
  };

  const items = list.state.kind === 'ready' ? list.state.items : [];
  const empty = list.state.kind === 'ready' && items.length === 0;
  const grouped = GROUP_ORDER.map((group) => ({
    group,
    rows: items.filter((item) => groupOf(item, isRead(item)) === group),
  })).filter((entry) => entry.rows.length > 0);

  return (
    <Screen>
      <BackButton onBack={onBack} />
      <Text variant="title-l" accessibilityRole="header">
        {t('account.notifications.title')}
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
        {unreadCount !== null && unreadCount > 0 ? (
          <Text tone="secondary" testID="notifications-unread">
            {t('account.notifications.unreadCount', { count: unreadCount })}
          </Text>
        ) : null}
      </View>

      <ChipTabs
        testID="notifications-filter"
        accessibilityLabel={t('account.notifications.filter.label')}
        active={filter}
        onSelect={(key) => setFilter(key as Filter)}
        items={[
          { key: 'all', label: t('account.notifications.filter.all') },
          { key: 'unread', label: t('account.notifications.filter.unread') },
        ]}
      />

      <Button
        label={t('account.notifications.markAll')}
        variant="secondary"
        disabled={unreadCount === 0}
        loading={busy}
        onPress={() => void markAll()}
        testID="mark-all-read"
      />

      {error ? <Alert testID="notifications-mark-error" text={t(error)} /> : null}
      {allMarked ? (
        <Note testID="notifications-all-marked" text={t('account.notifications.markAllDone')} />
      ) : null}

      {list.state.kind === 'loading' ? (
        <Loading testID="notifications-loading" text={t('account.notifications.loading')} />
      ) : null}
      {list.state.kind === 'failed' ? (
        <Failed
          testID="notifications-error"
          retryTestID="retry-notifications"
          text={t(list.state.messageKey)}
          onRetry={() => void list.reload()}
        />
      ) : null}

      {empty ? (
        <View
          testID="notifications-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">
            {t(
              filter === 'all'
                ? 'account.notifications.empty.title'
                : 'account.notifications.emptyUnread.title',
            )}
          </Text>
          <Text tone="secondary">
            {t(
              filter === 'all'
                ? 'account.notifications.empty.body'
                : 'account.notifications.emptyUnread.body',
            )}
          </Text>
          {filter === 'all' && onCreateLink ? (
            <Button
              label={t('account.notifications.empty.action')}
              onPress={onCreateLink}
              testID="notifications-create-link"
            />
          ) : null}
        </View>
      ) : null}

      {grouped.map(({ group, rows }) => (
        <GroupSection key={group} group={group}>
          {rows.map((item) => (
            <Row
              key={item.id}
              item={item}
              read={isRead(item)}
              simulation={simulation}
              onOpen={() => open(item)}
            />
          ))}
        </GroupSection>
      ))}

      {list.state.kind === 'ready' && list.state.nextCursor !== null ? (
        <Button
          label={t('account.notifications.more')}
          variant="secondary"
          loading={list.state.loadingMore}
          onPress={() => void list.loadMore()}
          testID="more-notifications"
        />
      ) : null}
    </Screen>
  );
}

function GroupSection({
  group,
  children,
}: {
  group: NotificationGroup;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <View testID={`notifications-group-${group}`} style={{ gap: space.s2 }}>
      <Text variant="heading" accessibilityRole="header">
        {t(`account.notifications.group.${group}` as MessageKey)}
      </Text>
      {children}
    </View>
  );
}

function Row({
  item,
  read,
  simulation,
  onOpen,
}: {
  item: Notification;
  read: boolean;
  simulation: boolean;
  onOpen: () => void;
}) {
  const { t, lang } = useI18n();
  const legacy = item as LegacyNotification;
  const kind = knownKind(item.kind ?? 'SYSTEM');
  const chip = moneyChip(kind);
  const params = item.params ?? {};
  const title = legacy.title ?? t(titleKey(kind));
  const body =
    legacy.body ?? t(bodyKey(kind), { ref: params['ref'] ?? t('account.notify.yourOrder') });
  const amount = params['amount'];
  const when = formatDateTime(item.created_at, lang);
  return (
    <Pressable
      testID={`notification-${item.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${read ? '' : `${t('account.notifications.new')}. `}${title}. ${body}`}
      onPress={onOpen}
      style={({ pressed }) => ({
        gap: space.s2,
        minHeight: 48,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: read ? color.borderSubtle : color.actionPrimary,
        backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
        {!read ? (
          <View testID={`unread-${item.id}`} style={{ flexDirection: 'row', gap: space.s1 }}>
            <Text variant="caption" tone="danger" aria-hidden>
              ●
            </Text>
            <Text variant="caption" tone="danger">
              {t('account.notifications.new')}
            </Text>
          </View>
        ) : null}
        <Text variant="heading">{title}</Text>
      </View>
      <Text tone="secondary">{body}</Text>
      {amount ? (
        <Text tone="secondary">{t('account.notifications.amount', { amount })}</Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s2 }}>
        {chip ? (
          <StatusChip
            label={t(chip.key)}
            tone="success"
            glyph={chip.glyph}
            testID={`money-chip-${item.id}`}
          />
        ) : null}
        {simulation ? (
          <StatusChip
            label={t('account.notifications.simulation')}
            tone="warning"
            glyph="◆"
            testID={`simulation-${item.id}`}
          />
        ) : null}
        <Text variant="caption" tone="muted">
          {when}
        </Text>
      </View>
    </Pressable>
  );
}
