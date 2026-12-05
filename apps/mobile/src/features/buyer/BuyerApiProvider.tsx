import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { createWasslaClient, type ApiClient } from '@wassla/api-client';

/** Same default as the seller app: the contract mock on port 4010. */
const DEFAULT_API_URL = 'http://localhost:4010';

type MakeClient = (buyerToken?: string) => ApiClient;

const defaultMakeClient: MakeClient = (buyerToken) =>
  createWasslaClient({
    baseUrl: process.env['EXPO_PUBLIC_API_URL'] ?? DEFAULT_API_URL,
    ...(buyerToken ? { accessToken: buyerToken } : {}),
  });

const BuyerApiContext = createContext<MakeClient>(defaultMakeClient);

/**
 * The buyer has no account, so buyer calls never use the seller's session
 * token. Public calls carry no token; an order's calls carry that order's
 * buyer token only. Tests pass `makeClient` to inject a fetch mock.
 */
export function BuyerApiProvider({
  makeClient,
  children,
}: {
  makeClient?: MakeClient;
  children: ReactNode;
}) {
  return (
    <BuyerApiContext.Provider value={makeClient ?? defaultMakeClient}>
      {children}
    </BuyerApiContext.Provider>
  );
}

/** A client for public calls (no token) or for one order (its buyer token). */
export function useBuyerClient(buyerToken?: string | null): ApiClient {
  const makeClient = useContext(BuyerApiContext);
  return useMemo(() => makeClient(buyerToken ?? undefined), [makeClient, buyerToken]);
}
