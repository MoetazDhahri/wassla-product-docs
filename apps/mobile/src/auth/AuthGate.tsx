import type { ReactNode } from 'react';
import { SignInScreen } from '../features/sign-in/SignInScreen';
import { useSession } from './SessionProvider';

/** Shows sign-in until there is a session, then the app. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { session } = useSession();
  return session ? <>{children}</> : <SignInScreen />;
}
