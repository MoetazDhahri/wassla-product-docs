import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

export type TabKey = 'home' | 'orders' | 'newLink' | 'wallet' | 'assistant';

/** The route each tab opens. One place, so the bar and the tests agree. */
export const TAB_PATH: Record<TabKey, string> = {
  home: '/',
  orders: '/orders',
  newLink: '/links/new',
  wallet: '/wallet',
  assistant: '/assistant',
};

/** Which tab a pathname belongs to. Links and transactions have no tab of their own, so none is lit. */
export function tabForPath(pathname: string): TabKey | null {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/orders')) return 'orders';
  if (pathname === '/links/new') return 'newLink';
  if (pathname.startsWith('/wallet')) return 'wallet';
  if (pathname.startsWith('/assistant')) return 'assistant';
  return null;
}

/** True for the public pages (`/p` link, `/o` order, `/c` campaign), where the seller's bars must not show. */
export function hidesSellerChrome(pathname: string): boolean {
  return ['/p', '/o', '/c'].some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

const ICON: Record<TabKey, keyof typeof Ionicons.glyphMap> = {
  home: 'home-outline',
  orders: 'receipt-outline',
  newLink: 'add',
  wallet: 'wallet-outline',
  assistant: 'sparkles-outline',
};

const ORDER: readonly TabKey[] = ['home', 'orders', 'newLink', 'wallet', 'assistant'];

/**
 * The seller's floating bottom bar. Five labelled targets of at least 48dp; the
 * centre "+" is the seller's main job.
 */
export function TabBar({
  active,
  onSelect,
}: {
  active: TabKey | null;
  onSelect: (tab: TabKey) => void;
}) {
  const { t } = useI18n();
  return (
    <View
      testID="tab-bar"
      accessibilityRole="tablist"
      accessibilityLabel={t('chrome.tabs.label')}
      style={styles.bar}
    >
      {ORDER.map((tab) => {
        const selected = tab === active;
        const raised = tab === 'newLink';
        const label = t(`chrome.tab.${tab}` as const);
        return (
          <Pressable
            key={tab}
            testID={`tab-${tab}`}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onSelect(tab)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            {raised ? (
              <View style={styles.raisedIcon}>
                <Ionicons name={ICON[tab]} size={22} color={color.onAction} />
              </View>
            ) : (
              <View style={[styles.iconWrap, selected && styles.iconWrapActive]}>
                <Ionicons
                  name={ICON[tab]}
                  size={20}
                  color={selected ? color.actionPrimary : color.textMuted}
                />
              </View>
            )}
            <Text variant="caption" tone={selected ? 'primary' : 'secondary'} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = {
  bar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-around' as const,
    marginHorizontal: space.s5,
    marginBottom: space.s4,
    paddingHorizontal: space.s2,
    paddingVertical: space.s2,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: color.borderSubtle,
    backgroundColor: color.surfaceRaised,
    shadowColor: color.textPrimary,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  tab: {
    flex: 1,
    minHeight: size.targetMin,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 2,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  iconWrapActive: {
    backgroundColor: color.actionSubtle,
  },
  raisedIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: color.actionPrimary,
  },
  pressed: {
    opacity: 0.72,
  },
} as const;
