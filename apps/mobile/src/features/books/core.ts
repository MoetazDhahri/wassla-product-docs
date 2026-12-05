import { isProblem } from '@wassla/api-client';
import type { MessageKey } from '../../i18n/messages';

/** A failed call, already turned into words. `offline` means the request never left the phone. */
export type Failure = {
  ok: false;
  messageKey: MessageKey;
  unauthenticated: boolean;
  offline: boolean;
  /** The server's problem code when it sent one, such as `version_conflict`. */
  code: string | null;
  status: number;
};

export type Outcome<T> = { ok: true; value: T } | Failure;

export interface FailureOptions {
  generic: MessageKey;
  offline: MessageKey;
  notFound?: MessageKey;
  /** Problem codes with their own words, for example `stock_would_go_negative`. */
  codes?: Record<string, MessageKey>;
}

/** Turns an error response into a message the seller can act on. Nothing here blames the seller. */
export function describeFailure(error: unknown, status: number, options: FailureOptions): Failure {
  const base = { offline: false, status, code: isProblem(error) ? error.code : null };
  if (status === 401 || (isProblem(error) && error.message_key === 'error.unauthenticated')) {
    return { ok: false, messageKey: 'error.unauthenticated', unauthenticated: true, ...base };
  }
  if (status === 404 && options.notFound) {
    return { ok: false, messageKey: options.notFound, unauthenticated: false, ...base };
  }
  if (isProblem(error)) {
    if (error.message_key === 'error.rate_limited') {
      return { ok: false, messageKey: 'error.rate_limited', unauthenticated: false, ...base };
    }
    const own = options.codes?.[error.code];
    if (own) return { ok: false, messageKey: own, unauthenticated: false, ...base };
  }
  return { ok: false, messageKey: options.generic, unauthenticated: false, ...base };
}

export function offlineFailure(options: FailureOptions): Failure {
  return {
    ok: false,
    messageKey: options.offline,
    unauthenticated: false,
    offline: true,
    code: null,
    status: 0,
  };
}

/**
 * Runs one call and returns the data or a described failure. A thrown request (no network) becomes
 * an `offline` failure so no screen is left on a spinner.
 */
export async function call<T>(
  run: () => Promise<{ data?: T; error?: unknown; response: Response }>,
  options: FailureOptions,
): Promise<Outcome<T>> {
  try {
    const { data, error, response } = await run();
    if (data !== undefined) return { ok: true, value: data };
    return describeFailure(error, response.status, options);
  } catch {
    return offlineFailure(options);
  }
}

/** One Idempotency-Key per payload: the same payload retried reuses its key, a changed one gets a new key. */
export class KeyedAttempt {
  private current: { fingerprint: string; key: string } | null = null;

  constructor(private readonly make: () => string) {}

  keyFor(payload: unknown): string {
    const fingerprint = JSON.stringify(payload);
    if (this.current?.fingerprint !== fingerprint) {
      this.current = { fingerprint, key: this.make() };
    }
    return this.current.key;
  }

  /** Call after the server accepted the payload, so a later identical action gets a new key. */
  clear(): void {
    this.current = null;
  }
}
