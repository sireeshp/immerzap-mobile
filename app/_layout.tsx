import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryProvider } from '@/api/QueryProvider';
import { colors } from '@/theme/tokens';
import { beginSession, endSession, track } from '@/analytics/tracker';
import { getSession } from '@/state/session';

export default function RootLayout() {
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.void).catch(() => undefined);

    // Hydrate session, then start analytics
    (async () => {
      await getSession();
      await beginSession();
    })();

    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      track({ type: 'screen_view', meta: { appState: state } });
      if (state === 'background' || state === 'inactive') {
        // Best-effort flush on backgrounding
        endSession().catch(() => undefined);
      }
    });

    return () => {
      sub.remove();
      endSession().catch(() => undefined);
    };
  }, []);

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
