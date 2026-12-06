import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { components } from '@wassla/api-client';
import {
  clearStoredTokens,
  loadStoredTokens,
  readStoredTokens,
  saveStoredTokens,
} from './session-storage';

export type AuthTokens = components['schemas']['AuthTokens'];
export type SellerSummary = components['schemas']['SellerSummary'];

export interface Session {
  seller: SellerSummary;
}

interface SessionValue {
  /** The signed-in seller, or null before sign-in. Tokens are never exposed to screens. */
  session: Session | null;
  /** False while the native secure store is being read on first paint. */
  hydrated: boolean;
  signIn: (tokens: AuthTokens) => void;
  signOut: () => void;
  /** Read by the API client on every request. */
  getAccessToken: () => string;
  /** Kept for the refresh flow; not read by any screen. */
  getRefreshToken: () => string | null;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * Holds the seller session. The refresh token and seller summary are persisted in the
 * platform secure store (localStorage on web), so a page refresh keeps the seller signed in.
 * Access tokens are never written to logs or rendered.
 */
export function SessionProvider({
  initial,
  children,
}: {
  initial?: AuthTokens | null;
  children: ReactNode;
}) {
  const initialTokens = initial !== undefined ? initial : readStoredTokens();
  const webHydrated = initial !== undefined || typeof globalThis.localStorage !== 'undefined';
  const accessToken = useRef(initialTokens?.access_token ?? '');
  const refreshToken = useRef<string | null>(initialTokens?.refresh_token ?? null);
  const [hydrated, setHydrated] = useState(webHydrated);
  const [session, setSession] = useState<Session | null>(
    initialTokens ? { seller: initialTokens.seller } : null,
  );

  useEffect(() => {
    if (initial !== undefined || webHydrated) return undefined;
    let alive = true;
    void loadStoredTokens().then((tokens) => {
      if (!alive) return;
      if (tokens) {
        accessToken.current = tokens.access_token;
        refreshToken.current = tokens.refresh_token;
        setSession({ seller: tokens.seller });
      }
      setHydrated(true);
    });
    return () => {
      alive = false;
    };
  }, [initial, webHydrated]);

  const signIn = useCallback((tokens: AuthTokens) => {
    accessToken.current = tokens.access_token;
    refreshToken.current = tokens.refresh_token;
    setSession({ seller: tokens.seller });
    setHydrated(true);
    void saveStoredTokens(tokens);
  }, []);

  const signOut = useCallback(() => {
    accessToken.current = '';
    refreshToken.current = null;
    setSession(null);
    setHydrated(true);
    void clearStoredTokens();
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      session,
      hydrated,
      signIn,
      signOut,
      getAccessToken: () => accessToken.current,
      getRefreshToken: () => refreshToken.current,
    }),
    [session, hydrated, signIn, signOut],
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
