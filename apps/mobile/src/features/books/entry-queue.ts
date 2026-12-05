import type { components } from '@wassla/api-client';

export type CreateEntryBody = components['schemas']['CreateBookEntryRequest'];

/** An entry written while offline. It keeps its own id so sending it twice never duplicates it. */
export interface QueuedEntry {
  clientEntryId: string;
  body: CreateEntryBody;
  queuedAt: string;
  /** True when the server refused this entry in a batch. It stays listed until the seller removes it. */
  rejected: boolean;
}

export interface EntryQueue {
  list(): QueuedEntry[];
  add(entry: QueuedEntry): void;
  remove(clientEntryId: string): void;
  markRejected(clientEntryId: string): void;
  subscribe(listener: () => void): () => void;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const STORAGE_KEY = 'wassla.books.queue.v1';

/**
 * Entries waiting to be sent (S-15). They are kept in memory and, when the platform has a
 * key-value store (the web build does), written there too so they survive a restart.
 */
export function createEntryQueue(store?: Store): EntryQueue {
  const listeners = new Set<() => void>();
  let items: QueuedEntry[] = [];
  try {
    const saved = store?.getItem(STORAGE_KEY);
    if (saved) items = JSON.parse(saved) as QueuedEntry[];
  } catch {
    items = [];
  }

  const commit = (next: QueuedEntry[]) => {
    items = next;
    try {
      store?.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // A full or blocked store must not lose the entry in memory.
    }
    listeners.forEach((listener) => listener());
  };

  return {
    list: () => items,
    add: (entry) =>
      commit([...items.filter((i) => i.clientEntryId !== entry.clientEntryId), entry]),
    remove: (id) => commit(items.filter((entry) => entry.clientEntryId !== id)),
    markRejected: (id) =>
      commit(
        items.map((entry) => (entry.clientEntryId === id ? { ...entry, rejected: true } : entry)),
      ),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function platformStore(): Store | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export const defaultEntryQueue: EntryQueue = createEntryQueue(platformStore());
