import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Screen, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime } from '../../lib/money-input';
import { notificationPath } from './deep-link';
import { fetchNotifications, markNotificationRead, type Notification } from './notifications-api';

type State =
  | { kind: 'loading' }
  | {
      kind: 'ready';
      items: Notification[];
      nextCursor: string | null;
      unreadCount: number;
      loadingMore: boolean;
    }
  | { kind: 'failed'; messageKey: MessageKey };

/** M-20 in-app inbox: order updates and reminders, newest first. */
export function NotificationsScreen({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  /** Receives an app path such as `/orders/<id>`, or nothing for an unknown link. */
  onOpen?: (path: string) => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [markError, setMarkError] = useState(false);
  // Ignores a page that arrives after the screen left or the list reloaded.
  const generation = useRef(0);

  const loadFirst = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    setMarkError(false);
    const result = await fetchNotifications(client);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        unreadCount: result.unreadCount,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [client, signOut]);

  useEffect(() => {
    void loadFirst();
    return () => {
      generation.current++;
    };
  }, [loadFirst]);

  const loadMore = async () => {
    if (state.kind !== 'ready' || state.nextCursor === null || state.loadingMore) return;
    const { items, nextCursor, unreadCount } = state;
    const mine = generation.current;
    setState({ kind: 'ready', items, nextCursor, unreadCount, loadingMore: true });
    const result = await fetchNotifications(client, nextCursor);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: [...items, ...result.items],
        nextCursor: result.nextCursor,
        unreadCount: result.unreadCount,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'ready', items, nextCursor, unreadCount, loadingMore: false });
    }
  };

  const open = (item: Notification) => {
    if (item.read_at === null) {
      setMarkError(false);
      // Optimistic: the row is read at once; a failure puts it back.
      setState((current) =>
        current.kind === 'ready'
          ? {
              ...current,
              items: current.items.map((n) =>
                n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n,
              ),
              unreadCount: Math.max(0, current.unreadCount - 1),
            }
          : current,
      );
      void markNotificationRead(client, item.id, newIdempotencyKey()).then((result) => {
        if (result.ok) return;
        if (result.unauthenticated) {
          signOut();
          return;
        }
        setMarkError(true);
        setState((current) =>
          current.kind === 'ready'
            ? {
                ...current,
                items: current.items.map((n) => (n.id === item.id ? item : n)),
                unreadCount: current.unreadCount + 1,
              }
            : current,
        );
      });
    }
    const path = notificationPath(item.deep_link);
    if (path !== null && onOpen !== undefined) onOpen(path);
  };

  const empty = state.kind === 'ready' && state.items.length === 0;

  return (
    <Screen>
      <Button
        label={t('notifications.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-from-notifications"
      />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s3 }}>
        <Text variant="title-l">{t('notifications.title')}</Text>
        {state.kind === 'ready' && state.unreadCount > 0 ? (
          <Text tone="secondary" testID="notifications-unread">
            {t('notifications.unread', { count: state.unreadCount })}
          </Text>
        ) : null}
      </View>

      {state.kind === 'loading' ? (
        <View
          testID="notifications-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('notifications.loading')}</Text>
        </View>
      ) : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <View
            accessibilityRole="alert"
            style={{
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.dangerBackground,
            }}
          >
            <Text tone="danger" testID="notifications-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('notifications.action.retry')}
            variant="secondary"
            onPress={() => void loadFirst()}
            testID="retry-notifications"
          />
        </View>
      ) : null}

      {markError ? (
        <Text tone="danger" testID="notifications-mark-error">
          {t('notifications.error.markRead')}
        </Text>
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
          <Text variant="heading">{t('notifications.empty.title')}</Text>
          <Text tone="secondary">{t('notifications.empty.body')}</Text>
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((item) => (
            <Pressable
              key={item.id}
              testID={`notification-${item.id}`}
              accessibilityRole="button"
              onPress={() => open(item)}
              style={({ pressed }) => ({
                gap: space.s1,
                padding: space.s4,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: color.borderSubtle,
                backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
              })}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  gap: space.s3,
                }}
              >
                <Text variant="heading">{item.title}</Text>
                {item.read_at === null ? (
                  <View
                    accessible
                    accessibilityLabel={t('notifications.unreadLabel')}
                    testID={`unread-${item.id}`}
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: radius.full,
                      backgroundColor: color.actionPrimary,
                      marginTop: space.s2,
                    }}
                  />
                ) : null}
              </View>
              <Text tone="secondary">{item.body}</Text>
              <Text variant="caption" tone="muted">
                {formatDateTime(item.created_at, lang)}
              </Text>
            </Pressable>
          ))
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('notifications.action.more')}
          variant="secondary"
          onPress={() => void loadMore()}
          loading={state.loadingMore}
          testID="more-notifications"
        />
      ) : null}
    </Screen>
  );
}
