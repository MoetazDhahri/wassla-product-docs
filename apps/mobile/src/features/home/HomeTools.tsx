import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text, chipColor, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';

/** Where each Home shortcut goes. Six tiles only, so the grid stays scannable. */
export const HOME_TOOLS = [
  { key: 'books', icon: 'book-outline', path: '/books' },
  { key: 'inventory', icon: 'cube-outline', path: '/inventory' },
  { key: 'customers', icon: 'people-outline', path: '/customers' },
  { key: 'passport', icon: 'id-card-outline', path: '/passport' },
  { key: 'scores', icon: 'stats-chart-outline', path: '/scores' },
  { key: 'cards', icon: 'card-outline', path: '/cards' },
] as const;

export type HomeToolKey = (typeof HOME_TOOLS)[number]['key'];

const TONES = [chipColor.success, chipColor.warning, chipColor.danger, chipColor.neutral] as const;

/**
 * Home shortcuts: money actions, the assistant and the seller's six tools. Each is a
 * 48dp target with an icon and a word. Nothing shows unless the screen is given `onOpen`.
 */
export function HomeTools({ onOpen }: { onOpen: (path: string) => void }) {
  const { t } = useI18n();
  return (
    <View testID="home-tools" style={{ gap: space.s3 }}>
      <View style={styles.header}>
        <Text variant="heading">{t('home.tools.title')}</Text>
      </View>

      <View style={styles.grid}>
        {HOME_TOOLS.map((tool, index) => {
          const label = t(`home.tools.${tool.key}` as MessageKey);
          const tone = TONES[index % TONES.length] ?? chipColor.neutral;
          return (
            <Pressable
              key={tool.key}
              testID={`home-tool-${tool.key}`}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onOpen(tool.path)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            >
              <View style={[styles.icon, { backgroundColor: tone.background }]}>
                <Ionicons
                  name={tool.icon as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={tone.foreground}
                />
              </View>
              <Text variant="label" numberOfLines={2}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        <ActionPill
          testID="home-withdraw"
          label={t('home.tools.withdraw')}
          icon="arrow-down-circle-outline"
          onPress={() => onOpen('/wallet/withdraw')}
        />
        <ActionPill
          testID="home-topup"
          label={t('home.tools.topUp')}
          icon="add-circle-outline"
          onPress={() => onOpen('/wallet/topup')}
        />
        <ActionPill
          testID="home-ask"
          label={t('home.tools.askWassla')}
          icon="sparkles-outline"
          onPress={() => onOpen('/assistant')}
        />
      </View>
    </View>
  );
}

function ActionPill({
  testID,
  label,
  icon,
  onPress,
}: {
  testID: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={17} color={color.actionPrimary} />
      <Text variant="caption" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = {
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
  grid: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: space.s2,
  },
  tile: {
    minHeight: 92,
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'flex-start' as const,
    justifyContent: 'space-between' as const,
    gap: space.s3,
    padding: space.s3,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  actions: {
    flexDirection: 'row' as const,
    gap: space.s2,
  },
  pill: {
    flex: 1,
    minHeight: size.targetMin,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: space.s1,
    paddingHorizontal: space.s2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  pressed: {
    opacity: 0.75,
  },
} as const;
