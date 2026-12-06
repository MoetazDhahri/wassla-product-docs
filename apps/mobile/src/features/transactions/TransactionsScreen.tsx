import { useState } from 'react';
import { ChipTabs, Screen, Text } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { OrderTransactions } from './OrderTransactions';
import { WalletHistory } from './WalletHistory';

export type TransactionsView = 'wallet' | 'orders';

/**
 * Transaction history (SC-21). "All money" lists every wallet movement with filters by
 * type, currency and date, and each row opens its receipt (`onOpenReceipt`). "Orders"
 * keeps the per-order view filtered by order state. The tab bar and top bar come from the
 * app chrome, so this screen draws no navigation of its own.
 */
export function TransactionsScreen({
  initialView = 'wallet',
  onOpenReceipt,
}: {
  initialView?: TransactionsView;
  onOpenReceipt?: (id: string) => void;
}) {
  const { t } = useI18n();
  const [view, setView] = useState<TransactionsView>(initialView);

  return (
    <Screen>
      <Text variant="title-l">{t('transactions.title')}</Text>
      <ChipTabs
        testID="transactions-view"
        accessibilityLabel={t('wallet.history.view.label')}
        active={view}
        onSelect={(next) => setView(next as TransactionsView)}
        items={[
          { key: 'wallet', label: t('wallet.history.view.wallet') },
          { key: 'orders', label: t('wallet.history.view.orders') },
        ]}
      />
      {view === 'wallet' ? <WalletHistory onOpenReceipt={onOpenReceipt} /> : <OrderTransactions />}
    </Screen>
  );
}
