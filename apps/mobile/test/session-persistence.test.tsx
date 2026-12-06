import { render, screen, waitFor } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { SESSION_STORAGE_WEB_KEY, saveStoredTokens } from '../src/auth/session-storage';

const TOKENS = {
  access_token: 'access-1',
  refresh_token: 'refresh-1',
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L1' as const,
    language: 'fr' as const,
  },
};

function Probe() {
  const { session, hydrated, signOut } = useSession();
  return (
    <div>
      <span data-testid="hydrated">{String(hydrated)}</span>
      <span data-testid="seller">{session?.seller.display_name ?? 'signed-out'}</span>
      <button onClick={signOut}>out</button>
    </div>
  );
}

describe('session persistence', () => {
  it('restores a stored seller after a web refresh', async () => {
    await saveStoredTokens(TOKENS);
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('seller').textContent).toBe('Hamdi'));
    expect(screen.getByTestId('hydrated').textContent).toBe('true');
  });

  it('clears the stored session on sign-out', async () => {
    await saveStoredTokens(TOKENS);
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('seller').textContent).toBe('Hamdi'));
    fireEvent.click(screen.getByRole('button', { name: 'out' }));
    await waitFor(() =>
      expect(globalThis.localStorage.getItem(SESSION_STORAGE_WEB_KEY)).toBeNull(),
    );
    expect(screen.getByTestId('seller').textContent).toBe('signed-out');
  });
});
