import type { components } from '@wassla/api-client';

export type StoredTokens = components['schemas']['AuthTokens'];

export const SESSION_STORAGE_KEY = 'wassla.session';
export const SESSION_STORAGE_WEB_KEY = 'wassla.session';

function parse(raw: string | null): StoredTokens | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredTokens>;
    if (
      typeof value.access_token !== 'string' ||
      typeof value.refresh_token !== 'string' ||
      typeof value.seller?.id !== 'string' ||
      typeof value.seller.display_name !== 'string'
    ) {
      return null;
    }
    return value as StoredTokens;
  } catch {
    return null;
  }
}

function webStorage(): Storage | null {
  return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
}

/** Reads synchronously on the web so a refresh never flashes the sign-in screen. */
export function readStoredTokens(): StoredTokens | null {
  const storage = webStorage();
  if (!storage) return null;
  try {
    return parse(storage.getItem(SESSION_STORAGE_WEB_KEY));
  } catch {
    return null;
  }
}

/** Reads from the platform secure store; never throws when the platform has none. */
export async function loadStoredTokens(): Promise<StoredTokens | null> {
  const storage = webStorage();
  if (storage) return readStoredTokens();
  try {
    const secure = await import('expo-secure-store');
    return parse(await secure.getItemAsync(SESSION_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Persists the session after sign-in; a storage failure never blocks the sign-in. */
export async function saveStoredTokens(tokens: StoredTokens): Promise<void> {
  const serialized = JSON.stringify(tokens);
  const storage = webStorage();
  if (storage) {
    try {
      storage.setItem(SESSION_STORAGE_WEB_KEY, serialized);
    } catch {
      // Private mode or a full quota: the in-memory session still works.
    }
    return;
  }
  try {
    const secure = await import('expo-secure-store');
    await secure.setItemAsync(SESSION_STORAGE_KEY, serialized);
  } catch {
    // The session stays in memory for this launch.
  }
}

/** Removes the persisted session on sign-out. */
export async function clearStoredTokens(): Promise<void> {
  const storage = webStorage();
  if (storage) {
    try {
      storage.removeItem(SESSION_STORAGE_WEB_KEY);
    } catch {
      // Nothing to clear.
    }
    return;
  }
  try {
    const secure = await import('expo-secure-store');
    await secure.deleteItemAsync(SESSION_STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}
