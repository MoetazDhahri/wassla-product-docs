import { useCallback, useEffect, useRef, useState } from 'react';
import type { MessageKey } from '../../i18n/messages';

export type BuyerLoad<T> =
  { ok: true; value: T } | { ok: false; messageKey: MessageKey; unavailable?: boolean };

export type BuyerState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; value: T }
  | { kind: 'failed'; messageKey: MessageKey; unavailable: boolean };

/**
 * Loads one thing on mount and on `reload`, ignoring an answer that arrives
 * after the buyer left. Unlike the seller hook there is no session to end: a
 * refused buyer token is shown as "use the link in your email".
 */
export function useBuyerResource<T>(load: () => Promise<BuyerLoad<T>>) {
  const [state, setState] = useState<BuyerState<T>>({ kind: 'loading' });
  const generation = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await load();
    if (mine !== generation.current) return;
    setState(
      result.ok
        ? { kind: 'ready', value: result.value }
        : {
            kind: 'failed',
            messageKey: result.messageKey,
            unavailable: result.unavailable === true,
          },
    );
  }, [load]);

  useEffect(() => {
    void reload();
    return () => {
      generation.current++;
    };
  }, [reload]);

  const set = useCallback((value: T) => setState({ kind: 'ready', value }), []);
  return { state, reload, set };
}
