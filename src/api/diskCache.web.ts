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

interface Saved { saved: number; data: unknown }
const isSaved = (v: unknown): v is Saved => !!v && typeof v === 'object' && 'saved' in v && 'data' in v;

/** The saved copy; with `maxAgeMs`, only if it is that fresh (a copy from before dates were kept counts as old). */
export function readCache<T>(key: string, maxAgeMs?: number): T | undefined {
  const v = memory.get(key);
  if (v === undefined) return undefined;
  const saved = isSaved(v) ? v.saved : 0;
  if (maxAgeMs != null && Date.now() - saved > maxAgeMs) return undefined;
  return (isSaved(v) ? v.data : v) as T;
}

export async function cached<T>(key: string, load: Promise<T>): Promise<T> {
  const started = generation;
  const data = await load;
  if (started === generation) {
    const entry: Saved = { saved: Date.now(), data };
    memory.set(key, entry);
    void write(store => store.put(entry, key));
  }
  return data;
}

export function clearCache(): void {
  generation += 1;
  memory.clear();
  void write(store => store.clear());
}
