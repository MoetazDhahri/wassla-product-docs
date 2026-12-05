import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatEuro } from '../../lib/money-input';
import { fetchOrders, type Order, type OrderState } from './fetch-orders';
import { ORDER_FILTERS, orderStateLook, type OrderFilter } from './look';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; items: Order[]; nextCursor: string | null; loadingMore: boolean }
  | { kind: 'failed'; messageKey: MessageKey };

/** My orders: every order on the seller's links, newest first, filterable by state. */
export function OrdersScreen({
  onOpen,
  onShip,
  onOpenDisputes,
}: {
  onOpen: (orderId: string) => void;
  /** Opens SC-17 for a paid order ("Add shipping details" on its card). */
  onShip?: (orderId: string) => void;
  /** Opens the list of problems buyers reported. */
  onOpenDisputes?: () => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [state, setState] = useState<State>({ kind: 'loading' });
  // Ignores a response that arrives after the filter changed or the screen left.
  const generation = useRef(0);

  const stateParam = (value: OrderFilter): { state?: OrderState } =>
    value === 'ALL' ? {} : { state: value };

  const loadFirst = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await fetchOrders(client, stateParam(filter));
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [client, filter, signOut]);

  useEffect(() => {
    void loadFirst();
    return () => {
      generation.current++;
    };
  }, [loadFirst]);

  const loadMore = async () => {
    if (state.kind !== 'ready' || state.nextCursor === null || state.loadingMore) return;
    const { items, nextCursor } = state;
    const mine = generation.current;
    setState({ kind: 'ready', items, nextCursor, loadingMore: true });
    const result = await fetchOrders(client, { ...stateParam(filter), cursor: nextCursor });
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: [...items, ...result.items],
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      // Keep what is on screen and let the seller try the next page again.
      setState({ kind: 'ready', items, nextCursor, loadingMore: false });
    }
  };

  const empty = state.kind === 'ready' && state.items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('orders.title')}</Text>
      {onOpenDisputes ? (
        <Button
          label={t('fulfilment.orders.action.problems')}
          variant="secondary"
          onPress={onOpenDisputes}
          testID="open-disputes"
        />
      ) : null}

      <ChipTabs
        testID="order-filter"
        accessibilityLabel={t('orders.filter.label')}
        active={filter}
        onSelect={(key) => setFilter(key as OrderFilter)}
        items={ORDER_FILTERS.map((key) => ({
          key,
          label: t(`orders.filter.${key}` as MessageKey),
        }))}
      />

      {state.kind === 'loading' ? (
        <View
          testID="orders-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('orders.loading')}</Text>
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
            <Text tone="danger" testID="orders-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('orders.action.retry')}
            variant="secondary"
            onPress={() => void loadFirst()}
            testID="retry-orders"
          />
        </View>
      ) : null}

      {empty ? (
        <View
          testID="orders-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">
            {t(filter === 'ALL' ? 'orders.empty.title' : 'orders.emptyFiltered.title')}
          </Text>
          <Text tone="secondary">
            {t(filter === 'ALL' ? 'orders.empty.body' : 'orders.emptyFiltered.body')}
          </Text>
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((order) => (
            <OrderRow
              key={order.id}
              order={order}
              onOpen={() => onOpen(order.id)}
              onShip={onShip ? () => onShip(order.id) : undefined}
            />
          ))
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('orders.action.more')}
          variant="secondary"
          onPress={() => void loadMore()}
          loading={state.loadingMore}
          testID="more-orders"
        />
      ) : null}
    </Screen>
  );
}

function OrderRow({
  order,
  onOpen,
  onShip,
}: {
  order: Order;
  onOpen: () => void;
  onShip: (() => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const look = orderStateLook(order.state);
  return (
    <View style={{ gap: space.s2 }}>
      <Pressable
        testID={`order-${order.id}`}
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => ({
          gap: space.s2,
          minHeight: 48,
          padding: space.s4,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: color.borderSubtle,
          backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
        })}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="heading">{order.public_ref}</Text>
          <Text variant="heading">{formatEuro(order.total_minor, lang)}</Text>
        </View>
        <Text variant="caption" tone="muted">
          {t('orders.row.placed', { date: formatDate(order.created_at, lang) })}
        </Text>
        <StatusChip
          label={t(look.labelKey)}
          tone={look.tone}
          glyph={look.glyph}
          testID={`state-${order.id}`}
        />
      </Pressable>
      {onShip && order.state === 'PAID_HELD' ? (
        <Button
          label={t('fulfilment.orders.action.ship')}
          variant="secondary"
          onPress={onShip}
          testID={`ship-${order.id}`}
        />
      ) : null}
    </View>
  );
}
