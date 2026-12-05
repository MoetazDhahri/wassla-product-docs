import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createWasslaClient, type ApiClient } from '@wassla/api-client';
import { useSession } from '../auth/SessionProvider';

const ApiContext = createContext<ApiClient | null>(null);

/**
 * Local default is the contract mock server (`pnpm mock`, port 4010). Point
 * EXPO_PUBLIC_API_URL at a real API host to switch, with no code change.
 */
const DEFAULT_API_URL = 'http://localhost:4010';

/** Builds the typed client once; every request reads the current session token. */
export function ApiProvider({ client, children }: { client?: ApiClient; children: ReactNode }) {
  const { getAccessToken } = useSession();
  const value = useMemo(
    () =>
      client ??
      createWasslaClient({
        baseUrl: process.env['EXPO_PUBLIC_API_URL'] ?? DEFAULT_API_URL,
        accessToken: getAccessToken,
      }),
    [client, getAccessToken],
  );
  return <ApiContext.Provider value={value}>{children}</ApiContext.Provider>;
}

export function useApi(): ApiClient {
  const value = useContext(ApiContext);
  if (!value) {
    throw new Error('useApi must be used inside ApiProvider');
  }
  return value;
}
