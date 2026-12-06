import { Pressable, View } from 'react-native';
import { StatusChip, Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDate, formatMoney } from '../../lib/money-input';
import { entryLook, entryStatus } from './entry-look';
import type { WalletEntry } from './wallet-api';

/** One wallet line: what it was, the signed amount, the date, and a status in words. Opens its receipt. */
export function WalletEntryRow({
  entry,
  onOpen,
}: {
  entry: WalletEntry;
  onOpen?: ((id: string) => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const look = entryLook(entry.kind);
  const status = entryStatus(entry);
  const sign = entry.direction === 'credit' ? '+' : '−';
  const amount = formatMoney(entry.amount_minor, entry.currency, lang);
  const label = t(look.labelKey);

  return (
    <Pressable
      testID={`wallet-entry-${entry.id}`}
      accessibilityRole="button"
      accessibilityLabel={t('wallet.entry.open', { kind: label, amount })}
      disabled={!onOpen}
      onPress={() => onOpen?.(entry.id)}
      style={{
        minHeight: size.targetMin,
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <Text variant="heading" style={{ flexShrink: 1 }}>
          {label}
        </Text>
        <Text variant="heading" testID={`wallet-entry-amount-${entry.id}`}>
          {sign} {amount}
        </Text>
      </View>
      <Text tone="secondary">{formatDate(entry.created_at, lang)}</Text>
      <StatusChip
        label={t(status.labelKey)}
        tone={status.tone}
        glyph={status.glyph}
        testID={`wallet-entry-status-${entry.id}`}
      />
    </Pressable>
  );
}
