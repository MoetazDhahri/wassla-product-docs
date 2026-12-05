import { useEffect, useState } from 'react';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { fetchUnreadTotal } from './notifications-api';

/**
 * The seller's unread notification count for the top bar. 0 while signed out, while
 * loading and on any failure: a missing badge is better than a wrong one. Pass a
 * `refreshKey` (for example the current path) to load again when it changes.
 */
export function useUnreadCount(refreshKey?: unknown): number {
  const client = useApi();
  const { session } = useSession();
  const { lang } = useI18n();
  const signedIn = session !== null;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!signedIn) {
      setCount(0);
      return;
    }
    let current = true;
    void fetchUnreadTotal(client, lang).then((total) => {
      if (current) setCount(total ?? 0);
    });
    return () => {
      current = false;
    };
  }, [client, lang, signedIn, refreshKey]);

  return count;
}
