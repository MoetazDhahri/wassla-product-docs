import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text, color, radius, space } from '@wassla/ui';
import type { MessageKey } from '../../i18n/messages';

export type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

/** A bordered block that groups related facts. */
export function Card({
  children,
  testID,
  strong = false,
}: {
  children: ReactNode;
  testID?: string;
  strong?: boolean;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: strong ? color.surface : color.surfaceRaised,
      }}
    >
      {children}
    </View>
  );
}

export function Row({
  label,
  value,
  strong = false,
  testID,
}: {
  label: string;
  value: string;
  strong?: boolean;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}
    >
      <Text tone={strong ? 'primary' : 'secondary'} variant={strong ? 'heading' : 'body'}>
        {label}
      </Text>
      <Text variant={strong ? 'heading' : 'body'}>{value}</Text>
    </View>
  );
}

/** A failure that says what happened and what it means for the money. */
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

export function Loading({ testID }: { testID: string }) {
  return (
    <View testID={testID} accessibilityRole="progressbar">
      <ActivityIndicator color={color.actionPrimary} />
    </View>
  );
}

/** BY-08: the link cannot be used. Says why, and that nothing was charged. */
export function UnavailablePanel({ text, t }: { text: string; t: Translate }) {
  return (
    <Card testID="unavailable">
      <Text variant="title-l">{t('buyer.unavailable.title')}</Text>
      <Text tone="secondary" testID="unavailable-reason">
        {text}
      </Text>
    </Card>
  );
}

const COUNTRY_KEYS: Partial<Record<string, MessageKey>> = {
  FR: 'buyer.country.FR',
  IT: 'buyer.country.IT',
  DE: 'buyer.country.DE',
};

/** A country in the buyer's language; an unknown code is shown as is. */
export function countryName(code: string, t: Translate): string {
  const key = COUNTRY_KEYS[code];
  return key ? t(key) : code;
}
