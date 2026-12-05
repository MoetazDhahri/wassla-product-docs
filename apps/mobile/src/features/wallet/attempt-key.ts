import { useRef } from 'react';
import { newIdempotencyKey } from '../../lib/idempotency';

/**
 * One Idempotency-Key per payload: asking again for the same payload (a retry after a
 * failure or a lost answer) reuses the key, a different payload gets a new one.
 */
export function useAttemptKey() {
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  return {
    keyFor(payload: unknown): string {
      const fingerprint = JSON.stringify(payload);
      if (attempt.current?.fingerprint !== fingerprint) {
        attempt.current = { fingerprint, key: newIdempotencyKey() };
      }
      return attempt.current.key;
    },
    clear() {
      attempt.current = null;
    },
  };
}
