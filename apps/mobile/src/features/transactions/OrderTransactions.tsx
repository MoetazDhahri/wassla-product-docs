import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, ChipTabs, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { usePaged } from '../../lib/usePaged';
import { fetchTransactions, type TransactionQuery } from '../money/money-api';
import { ORDER_FILTERS, type OrderFilter } from '../orders/look';
import { DateRangeFilter, type AppliedRange } from './DateRangeFilter';
import { TransactionRow } from './TransactionRow';

/** Orders view of the history: every order's money, filtered by order state and by date. */
export function OrderTransactions() {
  const client = useApi();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  // Only the applied range is sent; typing alone never reloads the list.
  const [applied, setApplied] = useState<AppliedRange>({});

  const query: TransactionQuery = {
    ...(filter === 'ALL' ? {} : { state: filter }),
    ...applied,
  };
  const key = JSON.stringify(query);
  const fetchPage = useCallback(
    (cursor?: string) =>
      fetchTransactions(client, lang, JSON.parse(key) as TransactionQuery, cursor),
    [client, lang, key],
  );
  const list = usePaged(fetchPage);
  const state = list.state;
  const filtered = filter !== 'ALL' || applied.from !== undefined || applied.to !== undefined;

  return (
    <>
      <ChipTabs
        testID="transaction-filter"
        accessibilityLabel={t('transactions.filter.label')}
        active={filter}
        onSelect={(next) => setFilter(next as OrderFilter)}
        items={ORDER_FILTERS.map((item) => ({
          key: item,
          label: t(`orders.filter.${item}` as MessageKey),
        }))}
      />
      <DateRangeFilter onApply={setApplied} />

      {state.kind === 'loading' ? (
        <View
          testID="transactions-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('transactions.loading')}</Text>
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
            <Text tone="danger" testID="transactions-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('transactions.action.retry')}
            variant="secondary"
            onPress={() => void list.reload()}
            testID="retry-transactions"
          />
        </View>
      ) : null}

      {state.kind === 'ready' && state.items.length === 0 ? (
        <View
          testID="transactions-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">
            {t(filtered ? 'transactions.empty.title' : 'home.recent.empty')}
          </Text>
          {filtered ? <Text tone="secondary">{t('transactions.empty.body')}</Text> : null}
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((item) => <TransactionRow key={item.order_id} transaction={item} />)
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('transactions.action.more')}
          variant="secondary"
          onPress={() => void list.loadMore()}
          loading={state.loadingMore}
          testID="more-transactions"
        />
      ) : null}
    </>
  );
}
