/**
 * Last good API responses on the website, in IndexedDB: private to this site and browser,
 * and wiped at sign-out. A copy is held in memory so screens can read it at once.
 */
const STORE = 'responses';
const memory = new Map<string, unknown>();
let generation = 0;

function open(): Promise<IDBDatabase | undefined> {
  return new Promise(resolve => {
    try {
      const request = indexedDB.open('immerzap', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    } catch {
      // Blocked or absent: the copy lasts as long as the page.
      resolve(undefined);
    }
  });
}

let database: Promise<IDBDatabase | undefined> | undefined;
const db = () => (database ??= open());

async function write(run: (store: IDBObjectStore) => void) {
  const d = await db();
  if (!d) return;
  try { run(d.transaction(STORE, 'readwrite').objectStore(STORE)); } catch { /* full: skip */ }
}

/** Brings what was saved into memory; call before the first screen is drawn. */
export async function loadCache(): Promise<void> {
  const d = await db();
  if (!d) return;
  await new Promise<void>(resolve => {
    const cursor = d.transaction(STORE).objectStore(STORE).openCursor();
    cursor.onsuccess = () => {
      const at = cursor.result;
      if (!at) return resolve();
      memory.set(String(at.key), at.value);
      at.continue();
    };
    cursor.onerror = () => resolve();
  });
}

export const readCache = <T>(key: string): T | undefined => memory.get(key) as T | undefined;

export async function cached<T>(key: string, load: Promise<T>): Promise<T> {
  const started = generation;
  const data = await load;
  if (started === generation) {
    memory.set(key, data);
    void write(store => store.put(data, key));
  }
  return data;
}

export function clearCache(): void {
  generation += 1;
  memory.clear();
  void write(store => store.clear());
}
