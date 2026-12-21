/** Browser stand-in for expo-secure-store: localStorage, and memory where that is blocked or absent. */
const memory = new Map<string, string>();
const box = (): Storage | undefined => {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
};

export function getItem(key: string): string | null {
  try { return box()?.getItem(key) ?? memory.get(key) ?? null; } catch { return memory.get(key) ?? null; }
}
export function setItem(key: string, value: string): void {
  memory.set(key, value);
  try { box()?.setItem(key, value); } catch { /* private window: memory only */ }
}
export async function getItemAsync(key: string) { return getItem(key); }
export async function setItemAsync(key: string, value: string) { setItem(key, value); }
export async function deleteItemAsync(key: string) {
  memory.delete(key);
  try { box()?.removeItem(key); } catch { /* nothing stored */ }
}
