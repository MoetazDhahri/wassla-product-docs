import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createWasslaClient, type ApiClient } from '@wassla/api-client';

const ApiContext = createContext<ApiClient | null>(null);

/**
 * Local default is the contract mock server (`pnpm mock`, port 4010). Point
 * EXPO_PUBLIC_API_URL at a real API host to switch, with no code change.
 */
const DEFAULT_API_URL = 'http://localhost:4010';

/**
 * Placeholder seller token for local development until OTP sign-in lands. It is
 * read from the environment so no credential is committed.
 */
function devAccessToken(): string {
  return process.env['EXPO_PUBLIC_DEV_ACCESS_TOKEN'] ?? 'local-dev-token';
}

export function ApiProvider({ client, children }: { client?: ApiClient; children: ReactNode }) {
  const value = useMemo(
    () =>
      client ??
      createWasslaClient({
        baseUrl: process.env['EXPO_PUBLIC_API_URL'] ?? DEFAULT_API_URL,
        accessToken: devAccessToken,
      }),
    [client],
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
