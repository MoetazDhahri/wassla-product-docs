import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

/** Small pieces shared by the books, inventory, customers and collections screens. */

export function Loading({ testID, text }: { testID: string; text: string }) {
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

/** A problem in words, in a tinted box. Always paired with a way forward by the caller. */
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

/** An error banner with the retry button under it. */
export function ErrorBlock({
  messageKey,
  onRetry,
  testID,
  retryTestID,
}: {
  messageKey: MessageKey;
  onRetry: () => void;
  testID: string;
  retryTestID: string;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s3 }}>
      <Alert text={t(messageKey)} testID={testID} />
      <Button
        label={t('books.action.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={retryTestID}
      />
    </View>
  );
}

export function Card({
  title,
  children,
  testID,
}: {
  title?: string;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
      }}
    >
      {title ? <Text variant="heading">{title}</Text> : null}
      {children}
    </View>
  );
}

export function Fact({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text testID={testID} style={{ flexShrink: 1 }}>
        {value}
      </Text>
    </View>
  );
}

export function EmptyBlock({
  title,
  body,
  action,
  testID,
}: {
  title: string;
  body: string;
  action?: ReactNode;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s3,
        padding: space.s5,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
      }}
    >
      <Text variant="heading">{title}</Text>
      <Text tone="secondary">{body}</Text>
      {action}
    </View>
  );
}

/** A row that opens something. At least 48 dp tall. */
export function RowButton({
  children,
  onPress,
  testID,
  label,
}: {
  children: ReactNode;
  onPress: () => void;
  testID: string;
  label?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      {...(label ? { accessibilityLabel: label } : {})}
      onPress={onPress}
      style={({ pressed }) => ({
        gap: space.s2,
        minHeight: 48,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
      })}
    >
      {children}
    </Pressable>
  );
}

/** Two values at either end of a line. Uses start and end so it mirrors in right-to-left. */
export function Split({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: space.s3,
      }}
    >
      {left}
      {right}
    </View>
  );
}

/** The named confirmation step of a destructive action. The safe button comes first. */
export function ConfirmPanel({
  title,
  body,
  children,
  confirmLabel,
  keepLabel,
  onConfirm,
  onKeep,
  busy,
  testID,
}: {
  title: string;
  body: string;
  children?: ReactNode;
  confirmLabel: string;
  keepLabel: string;
  onConfirm: () => void;
  onKeep: () => void;
  busy: boolean;
  testID: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderControl,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{title}</Text>
      <Text tone="secondary">{body}</Text>
      {children}
      <Button label={keepLabel} variant="secondary" onPress={onKeep} testID={`${testID}-keep`} />
      <Button
        label={confirmLabel}
        variant="danger"
        loading={busy}
        onPress={onConfirm}
        testID={`${testID}-confirm`}
      />
    </View>
  );
}
