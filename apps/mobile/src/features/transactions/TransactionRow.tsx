import { View } from 'react-native';
import { StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { displayGlyph } from '../../components/glyphs';
import { formatDate, formatMoney } from '../../lib/money-input';
import type { Transaction } from '../money/money-api';
import { orderStateLook } from '../orders/look';

/** One transaction: who paid, how much, where the order stands, and the fee once it is paid out. */
export function TransactionRow({ transaction }: { transaction: Transaction }) {
  const { t, lang } = useI18n();
  const look = orderStateLook(transaction.state);
  const released = transaction.net_minor !== null && transaction.fee_minor !== null;

  return (
    <View
      testID={`transaction-${transaction.order_id}`}
      style={{
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <Text variant="heading">{transaction.public_ref}</Text>
        <Text variant="heading">
          {formatMoney(transaction.total_minor, transaction.currency, lang)}
        </Text>
      </View>
      <Text tone="secondary">
        {t('transactions.row.from', { name: transaction.counterparty_first_name })} ·{' '}
        {formatDate(transaction.created_at, lang)}
      </Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={displayGlyph(look.glyph, lang)}
        testID={`transaction-state-${transaction.order_id}`}
      />
      {released ? (
        <View testID={`transaction-net-${transaction.order_id}`} style={{ gap: space.s1 }}>
          <Text variant="caption" tone="muted">
            {t('transactions.row.fee', {
              amount: formatMoney(transaction.fee_minor ?? 0, transaction.currency, lang),
            })}
          </Text>
          <Text>
            {t('transactions.row.net', {
              amount: formatMoney(transaction.net_minor ?? 0, transaction.currency, lang),
            })}
          </Text>
        </View>
      ) : (
        <Text variant="caption" tone="muted" testID={`transaction-pending-${transaction.order_id}`}>
          {t('transactions.row.pending')}
        </Text>
      )}
      {transaction.receipt_url ? (
        <Text
          variant="caption"
          tone="secondary"
          selectable
          testID={`transaction-receipt-${transaction.order_id}`}
        >
          {t('transactions.row.receipt')}: {transaction.receipt_url}
        </Text>
      ) : null}
    </View>
  );
}
