import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../auth/SessionProvider';
import type { MessageKey } from '../i18n/messages';

export type PageResult<T> =
  | { ok: true; items: T[]; nextCursor: string | null }
  | { ok: false; messageKey: MessageKey; unauthenticated: boolean };

export type PagedState<T> =
  | { kind: 'loading' }
  | { kind: 'ready'; items: T[]; nextCursor: string | null; loadingMore: boolean }
  | { kind: 'failed'; messageKey: MessageKey };

/**
 * A cursor-paged list. The first page loads on mount and whenever `fetchPage`
 * changes (a new filter). A later page that fails keeps what is on screen so the
 * seller can try that page again. A response that arrives after the filter changed
 * or the screen left is ignored. A refused token ends the session.
 */
export function usePaged<T>(fetchPage: (cursor?: string) => Promise<PageResult<T>>) {
  const { signOut } = useSession();
  const [state, setState] = useState<PagedState<T>>({ kind: 'loading' });
  const generation = useRef(0);

  const loadFirst = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await fetchPage();
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [fetchPage, signOut]);

  useEffect(() => {
    void loadFirst();
    return () => {
      generation.current++;
    };
  }, [loadFirst]);

  const loadMore = async () => {
    if (state.kind !== 'ready' || state.nextCursor === null || state.loadingMore) return;
    const { items, nextCursor } = state;
    const mine = generation.current;
    setState({ kind: 'ready', items, nextCursor, loadingMore: true });
    const result = await fetchPage(nextCursor);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: [...items, ...result.items],
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'ready', items, nextCursor, loadingMore: false });
    }
  };

  return { state, reload: loadFirst, loadMore };
}
