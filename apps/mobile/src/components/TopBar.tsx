import { Pressable, View } from 'react-native';
import { Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

/** The seller's top bar: notifications on one side, the account (settings) on the other. */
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
    <View
      testID="top-bar"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: space.s2,
        paddingHorizontal: space.s4,
        paddingVertical: space.s1,
        backgroundColor: color.canvas,
      }}
    >
      <Pressable
        testID="top-notifications"
        accessibilityRole="button"
        accessibilityLabel={
          unread > 0 ? t('chrome.top.unread', { count: unread }) : t('chrome.top.notifications')
        }
        onPress={onNotifications}
        style={{
          minWidth: size.targetMin,
          minHeight: size.targetMin,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text variant="heading">🔔</Text>
        {unread > 0 ? (
          <View
            style={{
              position: 'absolute',
              top: 6,
              end: 4,
              minWidth: 20,
              height: 20,
              paddingHorizontal: 4,
              borderRadius: radius.full,
              backgroundColor: color.danger,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text variant="caption" tone="onAction">
              {unread > 99 ? '99+' : String(unread)}
            </Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        testID="top-account"
        accessibilityRole="button"
        accessibilityLabel={t('chrome.top.account')}
        onPress={onAccount}
        style={{
          minWidth: size.targetMin,
          minHeight: size.targetMin,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: radius.full,
            backgroundColor: color.actionSubtle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="label">☺</Text>
        </View>
      </Pressable>
    </View>
  );
}
