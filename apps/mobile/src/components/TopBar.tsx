import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

/** The seller's top bar: a quiet brand mark and a floating action pill. */
export function TopBar({
  unread,
  onNotifications,
  onAccount,
}: {
  unread: number;
  onNotifications: () => void;
  onAccount: () => void;
}) {
  const { t } = useI18n();
  return (
    <View testID="top-bar" style={styles.bar}>
      <View style={styles.brand}>
        <Text variant="heading" tone="onAction" style={styles.brandLetter}>
          w
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          testID="top-notifications"
          accessibilityRole="button"
          accessibilityLabel={
            unread > 0 ? t('chrome.top.unread', { count: unread }) : t('chrome.top.notifications')
          }
          onPress={onNotifications}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Ionicons name="notifications-outline" size={21} color={color.textPrimary} />
          {unread > 0 ? (
            <View style={styles.badge}>
              <Text variant="caption" tone="onAction">
                {unread > 99 ? '99+' : String(unread)}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <View style={styles.divider} />
        <Pressable
          testID="top-account"
          accessibilityRole="button"
          accessibilityLabel={t('chrome.top.account')}
          onPress={onAccount}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Ionicons name="settings-outline" size={21} color={color.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = {
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: space.s2,
    paddingHorizontal: space.s4,
    paddingTop: space.s2,
    paddingBottom: space.s1,
    backgroundColor: 'transparent',
  },
  brand: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: color.actionPrimary,
  },
  brandLetter: {
    fontWeight: '700' as const,
  },
  actions: {
    minHeight: 48,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    paddingHorizontal: space.s1,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
  },
  button: {
    minWidth: size.targetMin,
    minHeight: size.targetMin,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: color.borderSubtle,
  },
  badge: {
    position: 'absolute' as const,
    top: 5,
    end: 5,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 3,
    borderRadius: radius.full,
    backgroundColor: color.danger,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  pressed: {
    opacity: 0.65,
  },
} as const;
