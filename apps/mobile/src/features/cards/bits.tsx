import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

/** A bordered group of related content. */
export function Panel({
  title,
  testID,
  children,
}: {
  title?: string;
  testID?: string;
  children: ReactNode;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: color.surfaceRaised,
      }}
    >
      {title ? <Text variant="heading">{title}</Text> : null}
      {children}
    </View>
  );
}

/** A problem in words, announced to screen readers. Never colour alone: the text says it. */
export function Alert({ text, testID }: { text: string; testID?: string }) {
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

/** A calm notice (not an error): a frozen card, a draft that expired. */
export function Notice({ text, testID }: { text: string; testID?: string }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color.borderControl,
        backgroundColor: color.surface,
      }}
    >
      <Text testID={testID}>{text}</Text>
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

export function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
    >
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

/** A failed block with its own "Try again". */
export function FailedBlock({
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
      <Alert testID={testID} text={t(messageKey)} />
      <Button
        label={t('links.action.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={`${testID}-retry`}
      />
    </View>
  );
}

/** Milliseconds since epoch, refreshed every `everyMs` while mounted (for countdowns). */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** "2:05" for 125 seconds, never negative. Digits are Western in every language. */
export function clock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
