import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/SessionProvider';
import type { MessageKey } from '../i18n/messages';

export type ResourceResult<T> =
  { ok: true; value: T } | { ok: false; messageKey: MessageKey; unauthenticated: boolean };

export type ResourceState<T> =
  { kind: 'loading' } | { kind: 'ready'; value: T } | { kind: 'failed'; messageKey: MessageKey };

/**
 * Loads one resource on mount and on `reload`, ignoring a response that arrives
 * after the screen left. A refused token ends the session, which returns the
 * seller to sign-in. `set` lets a screen show the server's answer to a save.
 */
export function useResource<T>(load: () => Promise<ResourceResult<T>>) {
  const { signOut } = useSession();
  const [state, setState] = useState<ResourceState<T>>({ kind: 'loading' });
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await load();
    if (mine !== generation.current) return;
    if (result.ok) setState({ kind: 'ready', value: result.value });
    else if (result.unauthenticated) signOut();
    else setState({ kind: 'failed', messageKey: result.messageKey });
  }, [load, signOut]);

  useEffect(() => {
    void reload();
    return () => {
      generation.current++;
    };
  }, [reload]);

  const set = useCallback((value: T) => setState({ kind: 'ready', value }), []);
  return { state, reload, set };
}
