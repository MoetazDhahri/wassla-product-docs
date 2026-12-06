import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';

/** A titled group on a screen. */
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

/** An error with its retry, so every failed load offers a next step. */
export function Failed({
  text,
  testID,
  retryTestID,
  onRetry,
}: {
  text: string;
  testID: string;
  retryTestID: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s3 }}>
      <Alert text={text} testID={testID} />
      <Button
        label={t('account.action.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={retryTestID}
      />
    </View>
  );
}

/** A plain confirmation line that screen readers announce. */
export function Note({ text, testID }: { text: string; testID: string }) {
  return (
    <View accessibilityRole="alert" testID={testID}>
      <Text tone="secondary">{text}</Text>
    </View>
  );
}

/** The back control of a pushed screen. Hidden when no router is wired. */
export function BackButton({ onBack }: { onBack?: (() => void) | undefined }) {
  const { t } = useI18n();
  if (!onBack) return null;
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <Button
        label={t('account.action.back')}
        variant="quiet"
        onPress={onBack}
        testID="account-back"
      />
    </View>
  );
}
