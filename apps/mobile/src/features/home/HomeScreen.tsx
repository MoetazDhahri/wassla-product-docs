import { useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { Button, Screen, Skeleton, Text, chipColor, color, radius, size, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { SimulationNotice } from '../../components/SimulationBanner';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate, formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource, type ResourceResult } from '../../lib/useResource';
import {
  fetchDashboard,
  fetchTransactions,
  type Dashboard,
  type Transaction,
} from '../money/money-api';
import { ORDER_FILTERS, orderStateLook, type OrderFilter } from '../orders/look';
import { HomeTools } from './HomeTools';

/** A state the order list can filter, or undefined for one it cannot. */
function asOrderFilter(state: string): OrderFilter | undefined {
  return (ORDER_FILTERS as readonly string[]).includes(state) ? (state as OrderFilter) : undefined;
}

const RECENT_COUNT = 5;

/** Home: the seller's money, the next action and what just happened. */
export function HomeScreen({
  onCreate,
  onSeeAll,
  onOpen,
  onOpenOrders,
}: {
  onCreate: () => void;
  onSeeAll: () => void;
  /** Opens a shortcut (wallet, assistant, books and the other tools). Hidden when absent. */
  onOpen?: (path: string) => void;
  /** Opens the order list filtered by the state that was tapped. */
  onOpenOrders?: (filter: OrderFilter) => void;
}) {
  const client = useApi();
  const { session } = useSession();
  const { t, lang } = useI18n();
  const dashboard = useResource(useCallback(() => fetchDashboard(client, lang), [client, lang]));
  const recent = useResource(
    useCallback(async (): Promise<ResourceResult<Transaction[]>> => {
      const page = await fetchTransactions(client, lang, { limit: RECENT_COUNT });
      return page.ok ? { ok: true, value: page.items } : page;
    }, [client, lang]),
  );

  return (
    <Screen background={color.actionSubtle}>
      <SimulationNotice />

      {dashboard.state.kind === 'loading' ? (
        <View
          testID="dashboard-loading"
          accessibilityRole="progressbar"
          accessibilityLabel={t('home.loading')}
          style={{ gap: space.s3 }}
        >
          <Skeleton height={224} style={{ borderRadius: 28 }} />
          <View style={styles.statRow}>
            <Skeleton width="48%" height={76} style={{ borderRadius: 20 }} />
            <Skeleton width="48%" height={76} style={{ borderRadius: 20 }} />
          </View>
        </View>
      ) : null}

      {dashboard.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="dashboard-error" text={t(dashboard.state.messageKey)} />
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void dashboard.reload()}
            testID="retry-dashboard"
          />
        </View>
      ) : null}

      {dashboard.state.kind === 'ready' ? (
        <BalanceHero
          dashboard={dashboard.state.value}
          sellerName={session?.seller.display_name ?? ''}
          onCreate={onCreate}
          onOpen={onOpen}
        />
      ) : null}

      {dashboard.state.kind === 'ready' ? (
        <OrdersCard dashboard={dashboard.state.value} onOpenOrders={onOpenOrders} />
      ) : null}

      {onOpen ? <HomeTools onOpen={onOpen} /> : null}

      <RecentCard state={recent.state} onReload={() => void recent.reload()} onSeeAll={onSeeAll} />
    </Screen>
  );
}

function BalanceHero({
  dashboard,
  sellerName,
  onCreate,
  onOpen,
}: {
  dashboard: Dashboard;
  sellerName: string;
  onCreate: () => void;
  onOpen?: (path: string) => void;
}) {
  const { t, lang } = useI18n();
  return (
    <View testID="money-cards" style={{ gap: space.s3 }}>
      <LinearGradient
        colors={[color.heroStart, color.heroEnd, color.heroDeep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View
          pointerEvents="none"
          className="absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10"
        />
        <View
          pointerEvents="none"
          className="absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-black/10"
        />
        <View style={styles.heroTop}>
          <View style={{ gap: space.s5 }}>
            <Text variant="title" tone="onAction" style={styles.wordmark}>
              wassla
            </Text>
            <View style={styles.accountRow}>
              <View style={styles.accountIcon}>
                <Ionicons name="business-outline" size={15} color={color.onAction} />
              </View>
              <Text variant="label" tone="onAction" style={styles.heroMuted}>
                {sellerName === '' ? t('home.title') : sellerName}
              </Text>
            </View>
          </View>
          <View testID="money-held" style={{ alignItems: 'flex-end', gap: space.s1 }}>
            <Text
              variant="money-display"
              tone="onAction"
              style={styles.heroMoney}
              numberOfLines={1}
            >
              {formatMoney(dashboard.held_minor, dashboard.currency, lang)}
            </Text>
            <Text variant="caption" tone="onAction" style={styles.heroMuted}>
              {t('home.held')}
            </Text>
          </View>
        </View>

        <View style={styles.heroActions}>
          <Pressable
            testID="home-new-link"
            accessibilityRole="button"
            accessibilityLabel={t('home.action.newLink')}
            onPress={onCreate}
            style={({ pressed }) => [styles.heroAction, pressed && styles.heroActionPressed]}
          >
            <Ionicons name="add" size={18} color={color.onAction} />
            <Text variant="label" tone="onAction">
              {t('home.action.newLink')}
            </Text>
          </Pressable>

          {onOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chrome.tab.wallet')}
              onPress={() => onOpen('/wallet')}
              style={({ pressed }) => [styles.heroAction, pressed && styles.heroActionPressed]}
            >
              <Ionicons name="wallet-outline" size={17} color={color.onAction} />
              <Text variant="label" tone="onAction">
                {t('chrome.tab.wallet')}
              </Text>
            </Pressable>
          ) : null}

          {onOpen ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chrome.top.account')}
              onPress={() => onOpen('/settings')}
              style={({ pressed }) => [styles.heroRound, pressed && styles.heroActionPressed]}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={color.onAction} />
            </Pressable>
          ) : null}
        </View>
      </LinearGradient>

      <View style={styles.statRow}>
        <MiniStat
          testID="money-in-transit"
          label={t('home.inTransit')}
          value={formatMoney(dashboard.in_transit_minor, dashboard.currency, lang)}
          icon="arrow-up-outline"
          tone="warning"
        />
        <MiniStat
          testID="money-released"
          label={t('home.released')}
          value={formatMoney(dashboard.released_minor, dashboard.currency, lang)}
          icon="checkmark-circle-outline"
          tone="success"
        />
      </View>
      <Text variant="caption" tone="muted" testID="dashboard-updated">
        {t('home.updated', { time: formatDateTime(dashboard.updated_at, lang) })}
      </Text>
    </View>
  );
}

function MiniStat({
  testID,
  label,
  value,
  icon,
  tone,
}: {
  testID: string;
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'warning' | 'success';
}) {
  const palette = chipColor[tone];
  return (
    <View testID={testID} style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: palette.background }]}>
        <Ionicons name={icon} size={17} color={palette.foreground} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="heading" numberOfLines={1}>
          {value}
        </Text>
      </View>
    </View>
  );
}

function OrdersCard({
  dashboard,
  onOpenOrders,
}: {
  dashboard: Dashboard;
  onOpenOrders?: ((filter: OrderFilter) => void) | undefined;
}) {
  const { t } = useI18n();
  const counts = Object.entries<number>(dashboard.counts_by_state).filter(([, count]) => count > 0);
  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text variant="heading">{t('home.orders.title')}</Text>
        <Text variant="caption" tone="muted">
          {counts.reduce((total, [, count]) => total + count, 0)}
        </Text>
      </View>
      {counts.length === 0 ? (
        <Text tone="secondary" testID="counts-empty">
          {t('home.orders.none')}
        </Text>
      ) : (
        <View testID="order-counts" style={{ gap: space.s2 }}>
          {counts.map(([state, count]) => {
            const filter = asOrderFilter(state);
            const look = orderStateLook(state);
            const chip = chipColor[look.tone] ?? chipColor.neutral;
            const content = (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
                  <View style={[styles.orderDot, { backgroundColor: chip.line }]} />
                  <Text>{t(look.labelKey)}</Text>
                </View>
                <Text variant="heading">{count}</Text>
              </>
            );
            return onOpenOrders !== undefined && filter !== undefined ? (
              <Pressable
                key={state}
                testID={`count-${state}`}
                accessibilityRole="button"
                onPress={() => onOpenOrders(filter)}
                style={styles.countRow}
              >
                {content}
              </Pressable>
            ) : (
              <View key={state} testID={`count-${state}`} style={styles.countRow}>
                {content}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function RecentCard({
  state,
  onReload,
  onSeeAll,
}: {
  state: ReturnType<typeof useResource<Transaction[]>>['state'];
  onReload: () => void;
  onSeeAll: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={styles.feedCard}>
      <View style={styles.sectionHeader}>
        <Text variant="heading">{t('home.recent.title')}</Text>
        <Pressable
          testID="see-all-transactions"
          accessibilityRole="button"
          accessibilityLabel={t('home.action.seeAll')}
          onPress={onSeeAll}
          style={styles.seeAll}
        >
          <Text variant="label" style={{ color: color.actionPrimary }}>
            {t('home.action.seeAll')}
          </Text>
        </Pressable>
      </View>

      {state.kind === 'loading' ? (
        <View
          testID="recent-loading"
          accessibilityRole="progressbar"
          accessibilityLabel={t('home.loading')}
          style={{ gap: space.s3 }}
        >
          <Skeleton height={56} style={{ borderRadius: 18 }} />
          <Skeleton height={56} style={{ borderRadius: 18 }} />
          <Skeleton height={56} style={{ borderRadius: 18 }} />
        </View>
      ) : null}
      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="recent-error" text={t(state.messageKey)} />
          <Button
            label={t('transactions.action.retry')}
            variant="secondary"
            onPress={onReload}
            testID="retry-recent"
          />
        </View>
      ) : null}
      {state.kind === 'ready' && state.value.length === 0 ? (
        <Text tone="secondary" testID="recent-empty">
          {t('home.recent.empty')}
        </Text>
      ) : null}
      {state.kind === 'ready'
        ? state.value.map((item, index) => (
            <HomeTransactionRow key={item.order_id} transaction={item} index={index} />
          ))
        : null}
    </View>
  );
}

function HomeTransactionRow({ transaction, index }: { transaction: Transaction; index: number }) {
  const { t, lang } = useI18n();
  const look = orderStateLook(transaction.state);
  const released = transaction.net_minor !== null && transaction.fee_minor !== null;
  const amountMinor = released ? (transaction.net_minor ?? 0) : transaction.total_minor;
  const avatarPalettes = [
    chipColor.success,
    chipColor.warning,
    chipColor.danger,
    chipColor.neutral,
  ] as const;
  const avatar = avatarPalettes[index % avatarPalettes.length] ?? chipColor.neutral;
  const initial =
    transaction.counterparty_first_name.trim().charAt(0).toUpperCase() ||
    transaction.public_ref.charAt(0).toUpperCase();

  return (
    <View testID={`transaction-${transaction.order_id}`} style={styles.transactionRow}>
      <View style={[styles.avatar, { backgroundColor: avatar.background }]}>
        <Text variant="label" style={{ color: avatar.foreground }}>
          {initial}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="heading">{transaction.public_ref}</Text>
        <Text variant="caption" tone="secondary">
          {t('transactions.row.from', { name: transaction.counterparty_first_name })} ·{' '}
          {formatDate(transaction.created_at, lang)}
        </Text>
        {released ? (
          <View testID={`transaction-net-${transaction.order_id}`} style={{ gap: 1 }}>
            <Text variant="caption" tone="muted">
              {t('transactions.row.fee', {
                amount: formatMoney(transaction.fee_minor ?? 0, transaction.currency, lang),
              })}
            </Text>
            <Text variant="caption" tone="secondary">
              {t('transactions.row.net', {
                amount: formatMoney(transaction.net_minor ?? 0, transaction.currency, lang),
              })}
            </Text>
          </View>
        ) : (
          <Text
            variant="caption"
            tone="muted"
            testID={`transaction-pending-${transaction.order_id}`}
          >
            {t('transactions.row.pending')}
          </Text>
        )}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text
          variant="title"
          style={released ? { color: chipColor.success.foreground } : undefined}
        >
          {released ? '+' : ''}
          {formatMoney(amountMinor, transaction.currency, lang)}
        </Text>
        <Text variant="caption" tone="muted">
          {t(look.labelKey)}
        </Text>
      </View>
    </View>
  );
}

function Alert({ text, testID }: { text: string; testID: string }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.dangerBackground,
      }}
    >
      <Text tone="danger" testID={testID}>
        {text}
      </Text>
    </View>
  );
}

const styles = {
  loadingRow: {
    flexDirection: 'row' as const,
    gap: space.s2,
    alignItems: 'center' as const,
  },
  hero: {
    gap: space.s5,
    padding: space.s5,
    borderRadius: 30,
    overflow: 'hidden' as const,
  },
  heroTop: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    justifyContent: 'space-between' as const,
    gap: space.s3,
  },
  wordmark: {
    letterSpacing: -0.8,
  },
  accountRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s2,
  },
  accountIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: color.actionPrimaryPressed,
  },
  heroMuted: {
    opacity: 0.78,
  },
  heroMoney: {
    letterSpacing: -1,
  },
  heroActions: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    gap: space.s2,
  },
  heroAction: {
    minHeight: 44,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s2,
    paddingHorizontal: space.s4,
    borderRadius: radius.full,
    backgroundColor: color.actionPrimaryPressed,
  },
  heroRound: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: color.actionPrimaryPressed,
  },
  heroActionPressed: {
    opacity: 0.82,
  },
  statRow: {
    flexDirection: 'row' as const,
    gap: space.s2,
  },
  statCard: {
    flex: 1,
    minHeight: 76,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s2,
    padding: space.s3,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  sectionCard: {
    gap: space.s3,
    padding: space.s4,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  feedCard: {
    gap: space.s4,
    padding: space.s4,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  sectionHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: space.s3,
  },
  seeAll: {
    minHeight: size.targetMin,
    justifyContent: 'center' as const,
  },
  countRow: {
    minHeight: 44,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: space.s3,
  },
  orderDot: {
    width: 9,
    height: 9,
    borderRadius: radius.full,
  },
  transactionRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s3,
    paddingVertical: space.s2,
    borderBottomWidth: 1,
    borderBottomColor: color.surface,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
} as const;
