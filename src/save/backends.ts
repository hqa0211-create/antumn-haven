/** Where saves are stored. IndexedDB normally; localStorage if IndexedDB is unavailable. */
export interface SaveBackend {
  readonly name: string;
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

const DB_NAME = 'autumn-haven';
const STORE = 'saves';

const wrap = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });

export async function openIndexedDbBackend(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<SaveBackend> {
  if (!factory) throw new Error('IndexedDB unavailable');
  const open = factory.open(DB_NAME, 1);
  open.onupgradeneeded = () => {
    if (!open.result.objectStoreNames.contains(STORE)) open.result.createObjectStore(STORE);
  };
  const db = await wrap(open);
  // Another tab upgrading the database: let it, we reopen on next launch.
  db.onversionchange = () => db.close();

  const tx = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error ?? new Error('IndexedDB transaction failed'));
      t.onabort = () => reject(t.error ?? new Error('IndexedDB transaction aborted'));
    });

  return {
    name: 'IndexedDB',
    get: (key) => tx('readonly', (s) => s.get(key)),
    set: async (key, value) => {
      await tx('readwrite', (s) => s.put(value, key));
    },
    delete: async (key) => {
      await tx('readwrite', (s) => s.delete(key));
    },
  };
}

export function localStorageBackend(
  storage: Storage | undefined = globalThis.localStorage,
): SaveBackend {
  const prefix = `${DB_NAME}:save:`;
  return {
    name: 'localStorage',
    get: (key) => {
      const raw = storage?.getItem(prefix + key);
      return Promise.resolve(raw ? (JSON.parse(raw) as unknown) : undefined);
    },
    set: (key, value) => {
      storage?.setItem(prefix + key, JSON.stringify(value));
      return Promise.resolve();
    },
    delete: (key) => {
      storage?.removeItem(prefix + key);
      return Promise.resolve();
    },
  };
}

/** In-memory backend: used when nothing persistent is available (and in tests). */
export function memoryBackend(): SaveBackend {
  const m = new Map<string, unknown>();
  return {
    name: 'memory',
    get: (k) => Promise.resolve(structuredClone(m.get(k))),
    set: (k, v) => {
      m.set(k, structuredClone(v));
      return Promise.resolve();
    },
    delete: (k) => {
      m.delete(k);
      return Promise.resolve();
    },
  };
}
