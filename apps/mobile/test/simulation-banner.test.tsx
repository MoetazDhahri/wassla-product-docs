import { Text } from 'react-native';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '@wassla/api-client';
import {
  EnvironmentFromApi,
  EnvironmentProvider,
  useSimulation,
} from '../src/api/EnvironmentProvider';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider } from '../src/auth/SessionProvider';
import { SimulationBanner } from '../src/components/SimulationBanner';
import { I18nProvider } from '../src/i18n/I18nProvider';

afterEach(cleanup);

function Probe() {
  return <Text testID="probe">{useSimulation() ? 'simulation' : 'real'}</Text>;
}

describe('SimulationBanner', () => {
  it('shows the two catalog sentences when the build is a simulation', () => {
    render(
      <I18nProvider>
        <SimulationBanner simulation />
      </I18nProvider>,
    );

    const banner = screen.getByTestId('simulation-banner');
    expect(banner.textContent).toContain('Simulation');
    expect(banner.textContent).toContain('No real money moves in Simulation.');
  });

  it('renders nothing outside a simulation', () => {
    render(
      <I18nProvider>
        <SimulationBanner simulation={false} />
      </I18nProvider>,
    );

    expect(screen.queryByTestId('simulation-banner')).toBeNull();
  });

  it('translates the banner', () => {
    render(
      <I18nProvider initialLang="fr">
        <SimulationBanner simulation />
      </I18nProvider>,
    );

    expect(screen.getByTestId('simulation-banner').textContent).toContain(
      'Aucun argent réel n’est déplacé dans la Simulation.',
    );
  });
});

describe('EnvironmentProvider', () => {
  it('reads the flag from /v1/meta/environment once', async () => {
    const GET = vi.fn(async () => ({ data: { simulation: true }, error: undefined, response: {} }));
    const client = { GET } as unknown as ApiClient;

    render(
      <EnvironmentProvider client={client}>
        <Probe />
      </EnvironmentProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('probe').textContent).toBe('simulation'));
    expect(GET).toHaveBeenCalledTimes(1);
    expect(GET).toHaveBeenCalledWith('/v1/meta/environment');
  });

  it('honours an explicit override without a request', () => {
    const GET = vi.fn();
    const client = { GET } as unknown as ApiClient;

    render(
      <EnvironmentProvider client={client} simulation>
        <Probe />
      </EnvironmentProvider>,
    );

    expect(screen.getByTestId('probe').textContent).toBe('simulation');
    expect(GET).not.toHaveBeenCalled();
  });

  it('stays off when the request fails, rather than claiming a mode', async () => {
    const GET = vi.fn(async () => {
      throw new TypeError('offline');
    });
    const client = { GET } as unknown as ApiClient;

    render(
      <EnvironmentProvider client={client}>
        <Probe />
      </EnvironmentProvider>,
    );

    await waitFor(() => expect(GET).toHaveBeenCalled());
    expect(screen.getByTestId('probe').textContent).toBe('real');
  });

  it('is off when no provider is present, so screens make no extra request', () => {
    render(<Probe />);
    expect(screen.getByTestId('probe').textContent).toBe('real');
  });

  it('takes the client from the tree through EnvironmentFromApi', async () => {
    const GET = vi.fn(async () => ({ data: { simulation: true } }));
    const client = { GET } as unknown as ApiClient;

    render(
      <SessionProvider>
        <ApiProvider client={client}>
          <EnvironmentFromApi>
            <Probe />
          </EnvironmentFromApi>
        </ApiProvider>
      </SessionProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('probe').textContent).toBe('simulation'));
    expect(GET).toHaveBeenCalledWith('/v1/meta/environment');
  });
});
