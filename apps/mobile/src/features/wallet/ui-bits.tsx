import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';

/** A raised card with a heading, the wallet screens' basic block. */
export function Card({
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

/** A message that needs attention. Announced to screen readers. */
export function Alert({
  text,
  testID,
  tone = 'danger',
}: {
  text: string;
  testID?: string;
  tone?: 'danger' | 'info';
}) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: tone === 'danger' ? color.dangerBackground : color.surface,
        borderWidth: tone === 'info' ? 1 : 0,
        borderColor: color.borderSubtle,
      }}
    >
      <Text tone={tone === 'danger' ? 'danger' : 'primary'} testID={testID}>
        {text}
      </Text>
    </View>
  );
}

export function Loading({ text, testID }: { text: string; testID?: string }) {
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

/** An error with the retry that goes with it. */
export function ErrorWithRetry({
  text,
  retryLabel,
  onRetry,
  testID,
  retryTestID,
}: {
  text: string;
  retryLabel: string;
  onRetry: () => void;
  testID: string;
  retryTestID: string;
}) {
  return (
    <View style={{ gap: space.s3 }}>
      <Alert text={text} testID={testID} />
      <Button label={retryLabel} variant="secondary" onPress={onRetry} testID={retryTestID} />
    </View>
  );
}

/** A label above a value, for details such as the reference or the date. */
export function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={{ gap: space.s1 }} testID={testID}>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <Text selectable>{value}</Text>
    </View>
  );
}

/** Label and value on one line, value at the end. */
export function Row({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
    >
      <Text tone="secondary">{label}</Text>
      <Text style={{ flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}
