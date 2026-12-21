/**
 * Screenshots only: follows the screen the capture script asks for (scripts/shots).
 * Does nothing in a release build, or when the app is not pointed at a local API.
 */
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Keyboard, LogBox } from 'react-native';
import { apiBase } from '@/api/config';
import { setAnalyticsChoice } from '@/state/consent';

const CONTROL = 'http://127.0.0.1:8799';

export function ShotDriver() {
  useEffect(() => {
    if (!__DEV__ || !apiBase().startsWith('http://127.0.0.1')) return;
    // No developer warning banners in the pictures.
    LogBox.ignoreAllLogs();
    // So the home page has no question on it.
    setAnalyticsChoice(false).catch(() => undefined);
    let last = '';
    const timer = setInterval(async () => {
      try {
        const cmd = await (await fetch(`${CONTROL}/cmd`)).json() as { id?: string; path?: string };
        if (!cmd.id || cmd.id === last || !cmd.path) return;
        last = cmd.id;
        if (cmd.path === 'back') router.back();
        else {
          // Each scene starts from the tabs, so screens do not pile up.
          if (router.canDismiss()) router.dismissAll();
          router.navigate(cmd.path as Href);
          // Screens that open the keyboard are shown without it.
          setTimeout(Keyboard.dismiss, 3000);
        }
      } catch { /* the script is not asking for anything */ }
    }, 400);
    return () => clearInterval(timer);
  }, []);
  return null;
}
