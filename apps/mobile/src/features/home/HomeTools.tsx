import { Pressable, View } from 'react-native';
import { Button, Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

/** Where each Home shortcut goes. One place, so the route files and the tests agree. */
export const HOME_TOOLS = [
  { key: 'books', glyph: '≡', path: '/books' },
  { key: 'inventory', glyph: '▦', path: '/inventory' },
  { key: 'customers', glyph: '☺', path: '/customers' },
  { key: 'disputes', glyph: '!', path: '/disputes' },
  { key: 'passport', glyph: '◈', path: '/passport' },
  { key: 'scores', glyph: '◔', path: '/scores' },
  { key: 'cards', glyph: '▭', path: '/cards' },
  { key: 'campaigns', glyph: '♡', path: '/campaigns' },
] as const;

export type HomeToolKey = (typeof HOME_TOOLS)[number]['key'];

/**
 * Home shortcuts: the money actions, the assistant and the seller's other tools. Each is a
 * 48dp target with a glyph and a word. Nothing shows unless the screen is given `onOpen`.
 */
export function HomeTools({ onOpen }: { onOpen: (path: string) => void }) {
  const { t } = useI18n();
  return (
    <View testID="home-tools" style={{ gap: space.s3 }}>
      <View style={{ flexDirection: 'row', gap: space.s2 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t('home.tools.withdraw')}
            variant="secondary"
            onPress={() => onOpen('/wallet/withdraw')}
            testID="home-withdraw"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={t('home.tools.topUp')}
            variant="secondary"
            onPress={() => onOpen('/wallet/topup')}
            testID="home-topup"
          />
        </View>
      </View>
      <Button
        label={t('home.tools.askWassla')}
        variant="secondary"
        onPress={() => onOpen('/assistant')}
        testID="home-ask"
      />
      <Text variant="heading">{t('home.tools.title')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}>
        {HOME_TOOLS.map((tool) => {
          const label = t(`home.tools.${tool.key}` as MessageKey);
          return (
            <Pressable
              key={tool.key}
              testID={`home-tool-${tool.key}`}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onOpen(tool.path)}
              style={{
                minHeight: size.targetMin,
                flexGrow: 1,
                flexBasis: '45%',
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s2,
                paddingHorizontal: space.s3,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: color.borderSubtle,
                backgroundColor: color.surfaceRaised,
              }}
            >
              <Text variant="heading">{tool.glyph}</Text>
              <Text variant="label">{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
