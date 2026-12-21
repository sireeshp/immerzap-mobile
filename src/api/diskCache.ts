/** Last good API responses, so screens open instantly and work offline. */
import { File, Paths } from 'expo-file-system';

const PREFIX = 'api-';
const file = (key: string) => new File(Paths.document, `${PREFIX}${encodeURIComponent(key)}.json`);

// Bumped on every clear, so a response still in flight for the previous user is not saved.
let generation = 0;

/** Files are read as they are asked for, so there is nothing to bring in first. */
export async function loadCache(): Promise<void> {}

export function readCache<T>(key: string): T | undefined {
  try {
    const f = file(key);
    return f.exists ? (JSON.parse(f.textSync()) as T) : undefined;
  } catch {
    return undefined;
  }
}

export async function cached<T>(key: string, load: Promise<T>): Promise<T> {
  const started = generation;
  const data = await load;
  if (started === generation) {
    try {
      await file(key).write(JSON.stringify(data));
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
