/** How to look around a 360° video: drag with a finger, or turn the phone. Remembered. */
import * as SecureStore from 'expo-secure-store';

export type LookMode = 'touch' | 'motion';
const KEY = 'immerzap_look_mode';

export function savedLookMode(): LookMode {
  try {
    return SecureStore.getItem(KEY) === 'touch' ? 'touch' : 'motion';
  } catch {
    return 'motion';
  }
}

export function saveLookMode(mode: LookMode): void {
  SecureStore.setItemAsync(KEY, mode).catch(() => undefined);
}
