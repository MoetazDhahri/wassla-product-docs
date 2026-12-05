import { useCallback } from 'react';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { newIdempotencyKey } from '../../lib/idempotency';

/**
 * Revokes the session on the server (POST /v1/auth/logout), then clears it here.
 * The local session is cleared even when the request fails: a seller who taps
 * "Sign out" must always end up signed out on this device.
 */
export function useSignOut(): () => Promise<void> {
  const client = useApi();
  const { signOut } = useSession();

  return useCallback(async () => {
    try {
      await client.POST('/v1/auth/logout', {
        params: { header: { 'Idempotency-Key': newIdempotencyKey() } },
      });
    } catch {
      // Offline: the access token still expires on its own.
    } finally {
      signOut();
    }
  }, [client, signOut]);
}
