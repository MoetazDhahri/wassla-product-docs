import { useCallback } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Screen, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { SectionNav, type Section } from '../../components/SectionNav';
import { SimulationNotice } from '../../components/SimulationBanner';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource, type ResourceResult } from '../../lib/useResource';
import {
  fetchDashboard,
  fetchTransactions,
  type Dashboard,
  type Transaction,
} from '../money/money-api';
import { orderStateLook } from '../orders/look';
import { ORDER_FILTERS, type OrderFilter } from '../orders/look';
import { HomeTools } from './HomeTools';
import { TransactionRow } from '../transactions/TransactionRow';

/** A state the order list can filter, or undefined for one it cannot. */
function asOrderFilter(state: string): OrderFilter | undefined {
  return (ORDER_FILTERS as readonly string[]).includes(state) ? (state as OrderFilter) : undefined;
}

const RECENT_COUNT = 5;

/** Home: where the seller's money is right now, how many orders are in each state, and what just happened. */
export function HomeScreen({
  onCreate,
  onSeeAll,
  onNavigate,
  onOpen,
  onOpenOrders,
}: {
  onCreate: () => void;
  onSeeAll: () => void;
  onNavigate?: (section: Section) => void;
  /** Opens a shortcut (wallet, assistant, books and the other tools). Hidden when absent. */
  onOpen?: (path: string) => void;
  /** Opens the order list filtered by the state that was tapped. */
  onOpenOrders?: (filter: OrderFilter) => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const dashboard = useResource(useCallback(() => fetchDashboard(client, lang), [client, lang]));
  const recent = useResource(
    useCallback(async (): Promise<ResourceResult<Transaction[]>> => {
      const page = await fetchTransactions(client, lang, { limit: RECENT_COUNT });
      return page.ok ? { ok: true, value: page.items } : page;
    }, [client, lang]),
  );

  return (
    <Screen>
      <SectionNav active="home" onNavigate={onNavigate} />
      <SimulationNotice />
      <Text variant="title-l">{t('home.title')}</Text>

      {dashboard.state.kind === 'loading' ? (
        <View
          testID="dashboard-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('home.loading')}</Text>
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
        <Money dashboard={dashboard.state.value} onOpenOrders={onOpenOrders} />
      ) : null}

      <Button label={t('home.action.newLink')} onPress={onCreate} testID="home-new-link" />

      {onOpen ? <HomeTools onOpen={onOpen} /> : null}

      <Text variant="heading">{t('home.recent.title')}</Text>
      {recent.state.kind === 'loading' ? (
        <View testID="recent-loading" accessibilityRole="progressbar">
          <ActivityIndicator color={color.actionPrimary} />
        </View>
      ) : null}
      {recent.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="recent-error" text={t(recent.state.messageKey)} />
          <Button
            label={t('transactions.action.retry')}
            variant="secondary"
            onPress={() => void recent.reload()}
            testID="retry-recent"
          />
        </View>
      ) : null}
      {recent.state.kind === 'ready' && recent.state.value.length === 0 ? (
        <Text tone="secondary" testID="recent-empty">
          {t('home.recent.empty')}
        </Text>
      ) : null}
      {recent.state.kind === 'ready'
        ? recent.state.value.map((item) => (
            <TransactionRow key={item.order_id} transaction={item} />
          ))
        : null}
      <Button
        label={t('home.action.seeAll')}
        variant="secondary"
        onPress={onSeeAll}
        testID="see-all-transactions"
      />
    </Screen>
  );
}

function Money({
  dashboard,
  onOpenOrders,
}: {
  dashboard: Dashboard;
  onOpenOrders?: ((filter: OrderFilter) => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const counts = Object.entries<number>(dashboard.counts_by_state).filter(([, count]) => count > 0);
  return (
    <>
      <View testID="money-cards" style={{ gap: space.s3 }}>
        <MoneyCard
          testID="money-held"
          label={t('home.held')}
          hint={t('home.heldHint')}
          value={formatMoney(dashboard.held_minor, dashboard.currency, lang)}
          strong
        />
        <MoneyCard
          testID="money-in-transit"
          label={t('home.inTransit')}
          hint={t('home.inTransitHint')}
          value={formatMoney(dashboard.in_transit_minor, dashboard.currency, lang)}
        />
        <MoneyCard
          testID="money-released"
          label={t('home.released')}
          hint={t('home.releasedHint')}
          value={formatMoney(dashboard.released_minor, dashboard.currency, lang)}
        />
      </View>
      <Text variant="caption" tone="muted" testID="dashboard-updated">
        {t('home.updated', { time: formatDateTime(dashboard.updated_at, lang) })}
      </Text>

      <Text variant="heading">{t('home.orders.title')}</Text>
      {counts.length === 0 ? (
        <Text tone="secondary" testID="counts-empty">
          {t('home.orders.none')}
        </Text>
      ) : (
        <View testID="order-counts" style={{ gap: space.s2 }}>
          {counts.map(([state, count]) => {
            const filter = asOrderFilter(state);
            const row = (
              <>
                <Text tone="secondary">{t(orderStateLook(state).labelKey)}</Text>
                <Text>{count}</Text>
              </>
            );
            const rowStyle = {
              flexDirection: 'row' as const,
              justifyContent: 'space-between' as const,
              gap: space.s3,
            };

            // Only a state the order list can filter opens a list; the rest
            // stay plain text rather than jumping to an unfiltered page.
            return onOpenOrders !== undefined && filter !== undefined ? (
              <Pressable
                key={state}
                testID={`count-${state}`}
                accessibilityRole="button"
                onPress={() => onOpenOrders(filter)}
                style={rowStyle}
              >
                {row}
              </Pressable>
            ) : (
              <View key={state} testID={`count-${state}`} style={rowStyle}>
                {row}
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

function MoneyCard({
  label,
  hint,
  value,
  strong = false,
  testID,
}: {
  label: string;
  hint: string;
  value: string;
  strong?: boolean;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s1,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: strong ? color.surface : color.surfaceRaised,
      }}
    >
      <Text tone="secondary">{label}</Text>
      <Text variant={strong ? 'money-display' : 'title'}>{value}</Text>
      <Text variant="caption" tone="muted">
        {hint}
      </Text>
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
