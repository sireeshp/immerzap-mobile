/** The language this person chose. Sent as Accept-Language on every request; the server translates what it sends. */
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { I18nManager, Platform } from 'react-native';

const KEY = 'immerzap_language';
const RTL = new Set(['ar', 'he', 'fa', 'ur', 'ps']);
let chosen: string | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(f => f());
/** The chosen language, redrawn when it changes. */
export const useLanguage = (): string | null => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f); }; }, () => chosen, () => chosen);

export const hydrateLanguage = (): Promise<void> =>
  (loading ??= (async () => {
    try {
      chosen = (await SecureStore.getItemAsync(KEY)) || null;
    } catch { /* storage unavailable: use the device language */ }
    applyDirection(chosen);
    emit();
  })());

/** The chosen language, or null to follow the device. */
export const chosenLanguage = (): string | null => chosen;
export const isRtl = (code?: string | null): boolean => !!code && RTL.has(code.split('-')[0]!.toLowerCase());

function applyDirection(code: string | null) {
  const rtl = isRtl(code);
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') { document.documentElement.dir = rtl ? 'rtl' : 'ltr'; if (code) document.documentElement.lang = code; }
    return;
  }
  // Native layout flips on the next launch.
  if (I18nManager.isRTL !== rtl) { I18nManager.allowRTL(rtl); I18nManager.forceRTL(rtl); }
}

export async function saveLanguage(code: string): Promise<void> {
  chosen = code;
  await SecureStore.setItemAsync(KEY, code).catch(() => undefined);
  applyDirection(code);
  emit();
}
