import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

export function Card({
  title,
  testID,
  children,
}: {
  title?: string;
  testID: string;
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
      {title ? (
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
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

/** A neutral note: something to read, not an error. */
export function Note({ text, testID }: { text: string; testID?: string }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: color.surface,
      }}
    >
      <Text tone="secondary" {...(testID ? { testID } : {})}>
        {text}
      </Text>
    </View>
  );
}

/** A failed block: the reason and its own "Try again". */
export function BlockError({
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
        label={t('verification.action.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={`${testID}-retry`}
      />
    </View>
  );
}

export function Bullets({ keys }: { keys: MessageKey[] }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s1 }}>
      {keys.map((key) => (
        <View key={key} style={{ flexDirection: 'row', gap: space.s2 }}>
          <Text tone="secondary" aria-hidden>
            •
          </Text>
          <View style={{ flex: 1 }}>
            <Text tone="secondary">{t(key)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}
