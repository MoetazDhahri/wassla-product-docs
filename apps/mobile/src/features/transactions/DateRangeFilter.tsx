import { useState } from 'react';
import { View } from 'react-native';
import { Button, TextField, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { validateDateRange, type DateRangeError } from './date-range';

export interface AppliedRange {
  from?: string;
  to?: string;
}

/**
 * The From and To fields with Apply and Clear. Typing alone never reloads a list: only the
 * applied range goes up through `onApply`.
 */
export function DateRangeFilter({ onApply }: { onApply: (range: AppliedRange) => void }) {
  const { t } = useI18n();
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  const [rangeError, setRangeError] = useState<{
    field: 'from' | 'to';
    error: DateRangeError;
  } | null>(null);

  const apply = () => {
    const result = validateDateRange(fromText, toText);
    if (!result.ok) {
      setRangeError({ field: result.field, error: result.error });
      return;
    }
    setRangeError(null);
    onApply({
      ...(result.from ? { from: result.from } : {}),
      ...(result.to ? { to: result.to } : {}),
    });
  };

  const clear = () => {
    setFromText('');
    setToText('');
    setRangeError(null);
    onApply({});
  };

  const errorFor = (field: 'from' | 'to'): string | undefined =>
    rangeError?.field === field
      ? t(`transactions.date.error.${rangeError.error}` as MessageKey)
      : undefined;

  return (
    <View style={{ gap: space.s3 }}>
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
    </View>
  );
}
