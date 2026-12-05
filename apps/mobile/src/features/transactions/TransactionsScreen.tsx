import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, ChipTabs, Screen, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { SectionNav, type Section } from '../../components/SectionNav';
import { SimulationNotice } from '../../components/SimulationBanner';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { usePaged } from '../../lib/usePaged';
import { fetchTransactions, type TransactionQuery } from '../money/money-api';
import { ORDER_FILTERS, type OrderFilter } from '../orders/look';
import { validateDateRange, type DateRangeError } from './date-range';
import { TransactionRow } from './TransactionRow';

/** Transactions: every order's money, newest first, filtered by state and by date. */
export function TransactionsScreen({ onNavigate }: { onNavigate?: (section: Section) => void }) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [rangeError, setRangeError] = useState<{
    field: 'from' | 'to';
    error: DateRangeError;
  } | null>(null);
  // Only the applied range is sent; typing alone never reloads the list.
  const [applied, setApplied] = useState<{ from?: string; to?: string }>({});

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

  const apply = () => {
    const result = validateDateRange(fromText, toText);
    if (!result.ok) {
      setRangeError({ field: result.field, error: result.error });
      return;
    }
    setRangeError(null);
    setApplied({
      ...(result.from ? { from: result.from } : {}),
      ...(result.to ? { to: result.to } : {}),
    });
  };

  const clear = () => {
    setFromText('');
    setToText('');
    setRangeError(null);
    setApplied({});
  };

  const errorFor = (field: 'from' | 'to'): string | undefined =>
    rangeError?.field === field
      ? t(`transactions.date.error.${rangeError.error}` as MessageKey)
      : undefined;

  const state = list.state;
  const filtered = filter !== 'ALL' || applied.from !== undefined || applied.to !== undefined;

  return (
    <Screen>
      <SectionNav active="transactions" onNavigate={onNavigate} />
      <SimulationNotice />
      <Text variant="title-l">{t('transactions.title')}</Text>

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

      <TextField
        label={t('transactions.date.from')}
        hint={t('transactions.date.hint')}
        value={fromText}
        onChangeText={(text) => {
          setFromText(text);
          setRangeError(null);
        }}
        error={errorFor('from')}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        testID="date-from"
      />
      <TextField
        label={t('transactions.date.to')}
        hint={t('transactions.date.hint')}
        value={toText}
        onChangeText={(text) => {
          setToText(text);
          setRangeError(null);
        }}
        error={errorFor('to')}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        testID="date-to"
      />
      <View style={{ flexDirection: 'row', gap: space.s2, flexWrap: 'wrap' }}>
        <Button
          label={t('transactions.date.apply')}
          variant="secondary"
          onPress={apply}
          testID="apply-dates"
        />
        <Button
          label={t('transactions.date.clear')}
          variant="quiet"
          onPress={clear}
          testID="clear-dates"
        />
      </View>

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
    </Screen>
  );
}
