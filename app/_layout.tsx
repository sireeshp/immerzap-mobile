import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryProvider } from '@/api/QueryProvider';
import { colors } from '@/theme/tokens';
import { beginSession, endSession, track } from '@/analytics/tracker';
import { hydrateSession, useSession } from '@/state/session';
import { listenForAlertTaps, registerForAlerts } from '@/alerts/push';
import { refreshAccount } from '@/auth/signIn';
import { recoverPurchases } from '@/purchases/store';

export default function RootLayout() {
  const { ready, token } = useSession();

  // A 401 here is how a phone learns it was signed out from another device.
  const syncAccount = useCallback(() => {
    refreshAccount().catch(() => undefined);
  }, []);

  useEffect(() => { hydrateSession(); }, []);
  useEffect(() => listenForAlertTaps(), []);
  useEffect(() => {
    if (!token) return;
    syncAccount();
    registerForAlerts(false).catch(() => undefined);
    // Finish a purchase that was interrupted before the server confirmed it.
    recoverPurchases().catch(() => undefined);
  }, [token, syncAccount]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.void).catch(() => undefined);

    // Hydrate session, then start analytics
    (async () => {
      await hydrateSession();
      await beginSession();
    })();

    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      track({ type: 'screen_view', meta: { appState: state } });
      if (state === 'active') syncAccount();
      if (state === 'background' || state === 'inactive') {
        // Best-effort flush on backgrounding
        endSession().catch(() => undefined);
      }
    });

    return () => {
      sub.remove();
      endSession().catch(() => undefined);
    };
  }, [syncAccount]);

  // Nothing is asked of the server until we know who is asking.
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.void }}>
      <SafeAreaProvider>
        <QueryProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              contentStyle: { backgroundColor: colors.void },
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="sign-in" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
            <Stack.Screen
              name="detail/[moduleId]/[contentId]"
              options={{
                animation: 'slide_from_bottom',
                presentation: 'modal',
              }}
            />
          </Stack>
        </QueryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
