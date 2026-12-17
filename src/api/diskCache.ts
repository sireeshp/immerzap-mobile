/** Last good API responses, so screens open instantly and work offline. */
import { File, Paths } from 'expo-file-system';

const file = (key: string) => new File(Paths.document, `api-${encodeURIComponent(key)}.json`);

export function readCache<T>(key: string): T | undefined {
  try {
    const f = file(key);
    return f.exists ? (JSON.parse(f.textSync()) as T) : undefined;
  } catch {
    return undefined;
  }
}

export async function cached<T>(key: string, load: Promise<T>): Promise<T> {
  const data = await load;
  file(key)
    .write(JSON.stringify(data))
    .catch(() => undefined);
  return data;
}
