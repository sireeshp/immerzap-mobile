/** Last good API responses, so screens open instantly and work offline. */
import { File, Paths } from 'expo-file-system';

const PREFIX = 'api-';
const file = (key: string) => new File(Paths.document, `${PREFIX}${encodeURIComponent(key)}.json`);

// Bumped on every clear, so a response still in flight for the previous user is not saved.
let generation = 0;

/** Files are read as they are asked for, so there is nothing to bring in first. */
export async function loadCache(): Promise<void> {}

interface Saved { saved: number; data: unknown }
const isSaved = (v: unknown): v is Saved => !!v && typeof v === 'object' && 'saved' in v && 'data' in v;

/** The saved copy; with `maxAgeMs`, only if it is that fresh (a copy from before dates were kept counts as old). */
export function readCache<T>(key: string, maxAgeMs?: number): T | undefined {
  try {
    const f = file(key);
    if (!f.exists) return undefined;
    const v: unknown = JSON.parse(f.textSync());
    const saved = isSaved(v) ? v.saved : 0;
    if (maxAgeMs != null && Date.now() - saved > maxAgeMs) return undefined;
    return (isSaved(v) ? v.data : v) as T;
  } catch {
    return undefined;
  }
}

export async function cached<T>(key: string, load: Promise<T>): Promise<T> {
  const started = generation;
  const data = await load;
  if (started === generation) {
    try {
      await file(key).write(JSON.stringify({ saved: Date.now(), data }));
    } catch {
      // A cache that cannot be written only costs a slower start.
    }
  }
  return data;
}

export function clearCache(): void {
  generation += 1;
  try {
    for (const entry of Paths.document.list()) {
      if (entry instanceof File && entry.name.startsWith(PREFIX)) entry.delete();
    }
  } catch {
    // Nothing to clear.
  }
}
