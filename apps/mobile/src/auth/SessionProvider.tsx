import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { components } from '@wassla/api-client';

export type AuthTokens = components['schemas']['AuthTokens'];
export type SellerSummary = components['schemas']['SellerSummary'];

export interface Session {
  seller: SellerSummary;
}

interface SessionValue {
  /** The signed-in seller, or null before sign-in. Tokens are never exposed to screens. */
  session: Session | null;
  signIn: (tokens: AuthTokens) => void;
  signOut: () => void;
  /** Read by the API client on every request. */
  getAccessToken: () => string;
  /** Kept for the refresh flow; not read by any screen. */
  getRefreshToken: () => string | null;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds the seller session in memory. Tokens live in refs so a token change never
 * re-renders the tree, and they are not written to disk. Persisting the refresh token
 * belongs in the platform secure store (expo-secure-store) once the refresh flow lands.
 */
export function SessionProvider({
  initial = null,
  children,
}: {
  initial?: AuthTokens | null;
  children: ReactNode;
}) {
  const accessToken = useRef(initial?.access_token ?? '');
  const refreshToken = useRef<string | null>(initial?.refresh_token ?? null);
  const [session, setSession] = useState<Session | null>(
    initial ? { seller: initial.seller } : null,
  );

  const signIn = useCallback((tokens: AuthTokens) => {
    accessToken.current = tokens.access_token;
    refreshToken.current = tokens.refresh_token;
    setSession({ seller: tokens.seller });
  }, []);

  const signOut = useCallback(() => {
    accessToken.current = '';
    refreshToken.current = null;
    setSession(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      signIn,
      signOut,
      getAccessToken: () => accessToken.current,
      getRefreshToken: () => refreshToken.current,
    }),
    [session, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return value;
}
