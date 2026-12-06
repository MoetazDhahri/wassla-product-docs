import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { color } from '@wassla/ui';
import { SignInScreen } from '../features/sign-in/SignInScreen';
import { useSession } from './SessionProvider';

/** Shows sign-in until there is a session, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { session, hydrated } = useSession();
  if (!hydrated) {
    return (
      <View
        testID="session-loading"
        accessibilityRole="progressbar"
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: color.canvas,
        }}
      >
        <ActivityIndicator color={color.actionPrimary} />
      </View>
    );
  }
  return session ? <>{children}</> : <SignInScreen />;
}
