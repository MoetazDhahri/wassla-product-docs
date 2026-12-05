import type { ReactNode } from 'react';
import { View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { color } from '@wassla/ui';
import { useSession } from '../auth/SessionProvider';
import { TAB_PATH, TabBar, hidesSellerChrome, tabForPath } from './TabBar';
import { TopBar } from './TopBar';

/**
 * Wraps every route with the seller's top bar and bottom tab bar. Nothing shows for the
 * buyer's pages (`/p`, `/o`) or while signed out, so a buyer never sees seller navigation.
 */
export function SellerChrome({ children, unread = 0 }: { children: ReactNode; unread?: number }) {
  const { session } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  if (!session || hidesSellerChrome(pathname)) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: color.canvas }}>
      <TopBar
        unread={unread}
        onNotifications={() => router.push('/notifications')}
        onAccount={() => router.push('/settings')}
      />
      <View style={{ flex: 1 }}>{children}</View>
      <TabBar active={tabForPath(pathname)} onSelect={(tab) => router.push(TAB_PATH[tab])} />
    </View>
  );
}
