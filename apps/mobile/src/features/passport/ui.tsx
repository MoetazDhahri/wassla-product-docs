import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

/** Small building blocks shared by the passport, scores and consents screens. */

export function Card({
  title,
  testID,
  children,
  tone = 'plain',
}: {
  title?: string;
  testID?: string;
  children: ReactNode;
  tone?: 'plain' | 'highlight';
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: tone === 'highlight' ? 2 : 1,
        borderColor: tone === 'highlight' ? color.actionPrimary : color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      {title ? <Text variant="heading">{title}</Text> : null}
      {children}
    </View>
  );
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

export function Loading({ text, testID }: { text: string; testID: string }) {
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
    >
      <ActivityIndicator color={color.actionPrimary} />
      <Text tone="secondary">{text}</Text>
    </View>
  );
}

export function Alert({ text, testID }: { text: string; testID: string }) {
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

/** A failed block: the reason in words and a retry button. */
export function Failed({
  messageKey,
  onRetry,
  testID,
}: {
  messageKey: MessageKey;
  onRetry: () => void;
  testID: string;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s3 }}>
      <Alert testID={`${testID}-error`} text={t(messageKey)} />
      <Button
        label={t('passport.common.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={`${testID}-retry`}
      />
    </View>
  );
}

/** A horizontal bar with a value, shown with text beside it (never colour alone). */
export function Bar({ value, label, testID }: { value: number; label: string; testID?: string }) {
  const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      style={{
        height: 12,
        borderRadius: radius.full,
        backgroundColor: color.borderSubtle,
        overflow: 'hidden',
      }}
    >
      <View style={{ width: `${pct}%`, height: 12, backgroundColor: color.actionPrimary }} />
    </View>
  );
}
