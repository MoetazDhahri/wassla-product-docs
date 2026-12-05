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

/** True for the buyer's pages and the sign-in state, where the seller's bars must not show. */
export function hidesSellerChrome(pathname: string): boolean {
  return (
    pathname === '/p' ||
    pathname.startsWith('/p/') ||
    pathname === '/o' ||
    pathname.startsWith('/o/')
  );
}

const GLYPH: Record<TabKey, string> = {
  home: '⌂',
  orders: '☰',
  newLink: '＋',
  wallet: '▣',
  assistant: '✦',
};

const ORDER: readonly TabKey[] = ['home', 'orders', 'newLink', 'wallet', 'assistant'];

/**
 * The seller's bottom bar. Five targets of at least 48dp, each with a glyph and a word.
 * The centre one, "New link", is raised because it is the seller's main job.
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
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-around',
        backgroundColor: color.surfaceRaised,
        borderTopWidth: 1,
        borderTopColor: color.borderSubtle,
        paddingTop: space.s1,
        paddingBottom: space.s2,
      }}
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
            style={{
              flex: 1,
              minHeight: size.targetMin,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
            }}
          >
            {raised ? (
              <View
                style={{
                  width: 56,
                  height: 56,
                  marginTop: -space.s5,
                  borderRadius: radius.full,
                  backgroundColor: color.actionPrimary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text variant="title-l" tone="onAction">
                  {GLYPH[tab]}
                </Text>
              </View>
            ) : (
              <Text variant="heading" tone={selected ? 'primary' : 'muted'}>
                {GLYPH[tab]}
              </Text>
            )}
            <Text variant="label" tone={selected ? 'primary' : 'secondary'}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
