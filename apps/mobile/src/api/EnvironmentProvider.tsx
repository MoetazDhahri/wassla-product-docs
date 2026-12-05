import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ApiClient } from '@wassla/api-client';
import { useApi } from './ApiProvider';

/**
 * Whether the connected API is a simulation build (`BR-DEM-01`).
 *
 * The default is `false`, so a screen rendered without the provider shows no
 * banner and makes no request. That keeps the component tests free of an extra
 * `/v1/meta/environment` call until the app root wraps the tree with it.
 */
const SimulationContext = createContext(false);

/**
 * Reads `/v1/meta/environment` once and exposes `simulation`.
 *
 * `client` is passed in rather than taken from `useApi`, so the provider can be
 * tested without the whole API stack. `simulation` overrides the fetch, which
 * is what a demo build or a test uses.
 */
export function EnvironmentProvider({
  client,
  simulation,
  children,
}: {
  client?: ApiClient;
  simulation?: boolean;
  children: ReactNode;
}) {
  const [value, setValue] = useState<boolean>(simulation ?? false);

  useEffect(() => {
    if (simulation !== undefined || client === undefined) return;

    let cancelled = false;
    void (async () => {
      try {
        const { data } = await client.GET('/v1/meta/environment');
        if (!cancelled && data !== undefined) setValue(Boolean(data.simulation));
      } catch {
        // Offline or unavailable: stay hidden rather than claim a mode.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client, simulation]);

  return <SimulationContext.Provider value={value}>{children}</SimulationContext.Provider>;
}

/** True when this build is a simulation; false when unknown or not provided. */
export function useSimulation(): boolean {
  return useContext(SimulationContext);
}

/**
 * The provider wired to whichever client the tree already has, so the root
 * layout does not have to thread the client through by hand.
 */
export function EnvironmentFromApi({ children }: { children: ReactNode }) {
  const client = useApi();
  return <EnvironmentProvider client={client}>{children}</EnvironmentProvider>;
}
