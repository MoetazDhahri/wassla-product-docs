import { View } from 'react-native';
import { Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { moreTransactionsKey, moreWeeksKey } from './readiness';

/** "Not enough data yet. Still needed:" with the weeks and transactions that are missing. */
export function MissingList({
  weeks,
  transactions,
  testID,
}: {
  weeks: number;
  transactions: number;
  testID: string;
}) {
  const { t } = useI18n();
  return (
    <View testID={testID} style={{ gap: space.s1 }}>
      <Text tone="secondary">{t('passport.readiness.missingTitle')}</Text>
      {weeks > 0 ? (
        <Text testID={`${testID}-weeks`}>• {t(moreWeeksKey(weeks), { count: weeks })}</Text>
      ) : null}
      {transactions > 0 ? (
        <Text testID={`${testID}-transactions`}>
          • {t(moreTransactionsKey(transactions), { count: transactions })}
        </Text>
      ) : null}
    </View>
  );
}
