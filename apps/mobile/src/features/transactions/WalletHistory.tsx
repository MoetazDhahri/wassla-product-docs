import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Text, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { usePaged } from '../../lib/usePaged';
import { TYPE_FILTERS, entryLook, type TypeFilter } from '../wallet/entry-look';
import { rememberEntries } from '../wallet/receipt-cache';
import { Card, ErrorWithRetry, Loading } from '../wallet/ui-bits';
import { WalletEntryRow } from '../wallet/WalletEntryRow';
import { fetchWalletEntries, type Currency, type WalletEntryQuery } from '../wallet/wallet-api';
import { DateRangeFilter, type AppliedRange } from './DateRangeFilter';

type CurrencyFilter = 'ALL' | Currency;
const CURRENCY_FILTERS: CurrencyFilter[] = ['ALL', 'EUR', 'TND'];

/**
 * Every money movement (SC-21), newest first, filtered by type, currency and date. A row
 * opens its receipt through `onOpenReceipt`.
 */
export function WalletHistory({ onOpenReceipt }: { onOpenReceipt?: (id: string) => void }) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [type, setType] = useState<TypeFilter>('ALL');
  const [currency, setCurrency] = useState<CurrencyFilter>('ALL');
  const [applied, setApplied] = useState<AppliedRange>({});

  const query: WalletEntryQuery = {
    ...(type === 'ALL' ? {} : { kind: type }),
    ...(currency === 'ALL' ? {} : { currency }),
    ...applied,
  };
  const key = JSON.stringify(query);
  const fetchPage = useCallback(
    async (cursor?: string) => {
      const page = await fetchWalletEntries(
        client,
        lang,
        JSON.parse(key) as WalletEntryQuery,
        cursor,
      );
      if (page.ok) rememberEntries(page.items);
      return page;
    },
    [client, lang, key],
  );
  const list = usePaged(fetchPage);
  const state = list.state;
  const filtered = key !== '{}';

  return (
    <>
      <View style={{ gap: space.s2 }}>
        <Text variant="label">{t('wallet.history.filter.type')}</Text>
        <ChipTabs
          testID="wallet-type-filter"
          accessibilityLabel={t('wallet.history.filter.type')}
          active={type}
          onSelect={(next) => setType(next as TypeFilter)}
          items={TYPE_FILTERS.map((item) => ({
            key: item,
            label: t(item === 'ALL' ? 'wallet.history.filter.all' : entryLook(item).labelKey),
          }))}
        />
      </View>
      <View style={{ gap: space.s2 }}>
        <Text variant="label">{t('wallet.history.filter.currency')}</Text>
        <ChipTabs
          testID="wallet-currency-filter"
          accessibilityLabel={t('wallet.history.filter.currency')}
          active={currency}
          onSelect={(next) => setCurrency(next as CurrencyFilter)}
          items={CURRENCY_FILTERS.map((item) => ({
            key: item,
            label: item === 'ALL' ? t('wallet.history.filter.all') : item,
          }))}
        />
      </View>
      <DateRangeFilter onApply={setApplied} />

      {state.kind === 'loading' ? (
        <Loading testID="wallet-history-loading" text={t('wallet.history.loading')} />
      ) : null}
      {state.kind === 'failed' ? (
        <ErrorWithRetry
          text={t(state.messageKey)}
          retryLabel={t('wallet.action.retry')}
          onRetry={() => void list.reload()}
          testID="wallet-history-error"
          retryTestID="retry-wallet-history"
        />
      ) : null}
      {state.kind === 'ready' && state.items.length === 0 ? (
        <Card testID="wallet-history-empty">
          <Text variant="heading">
            {t(filtered ? 'transactions.empty.title' : 'wallet.history.empty')}
          </Text>
          {filtered ? <Text tone="secondary">{t('wallet.history.empty.filtered')}</Text> : null}
        </Card>
      ) : null}
      {state.kind === 'ready'
        ? state.items.map((entry) => (
            <WalletEntryRow key={entry.id} entry={entry} onOpen={onOpenReceipt} />
          ))
        : null}
      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('wallet.history.more')}
          variant="secondary"
          onPress={() => void list.loadMore()}
          loading={state.loadingMore}
          testID="more-wallet-history"
        />
      ) : null}
    </>
  );
}
