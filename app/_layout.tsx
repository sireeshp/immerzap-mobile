import { AiAssistant } from '@/ai/Assistant';
import { FloatingPin } from '@/home/FloatingPin';
import { InstallBanner } from '@/web/install';
import { router, Stack, type Href } from 'expo-router';
import { isWeb, TopNav } from '@/web/nav';
import '@/web/alert';
import { loadCache } from '@/api/diskCache';
import { startOffline } from '@/web/offline';
import { ShotDriver } from '@/dev/ShotDriver';
import { firstLaunch } from '@/state/welcome';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useCallback, useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { RobotoMono_700Bold } from '@expo-google-fonts/roboto-mono';
import * as ScreenOrientation from 'expo-screen-orientation';
import { AppState, type AppStateStatus } from 'react-native';
import { refreshGeo } from '@/api/geo';
import { QueryProvider } from '@/api/QueryProvider';
import { queryClient } from '@/api/queryClient';
import { loadConsent } from '@/state/consent';
import { colors, isLightTheme } from '@/theme/tokens';
import { beginSession, endSession, track } from '@/analytics/tracker';
import { hydrateSession, useSession } from '@/state/session';
import { listenForAlertTaps, registerForAlerts } from '@/alerts/push';
import { refreshAccount, renewSignIn } from '@/auth/signIn';
import { Live } from '@/social/Live';
import { RouteGate } from '@/api/gate';
import { MomentBanner } from '@/api/moments';
import { Toasts } from '@/api/toast';
import { SignInPromptHost } from '@/components/SignInPrompt';
import { AlertHost } from '@/web/AlertHost';
import { UserStream } from '@/api/userStream';
import { recoverPurchases } from '@/purchases/store';
import { offerGuestWatched } from '@/watch/local';

export default function RootLayout() {
  const { ready, token } = useSession();
  // Android's number font ships with the app; the others use the phone's own font or the web page's @font-face.
  useFonts({ RobotoMono_700Bold });

  // A 401 here is how a phone learns it was signed out from another device.
  const syncAccount = useCallback(() => {
    // A recent answer is enough on start; actions that change the account ask again themselves.
    refreshAccount(10 * 60_000).catch(() => undefined);
    renewSignIn().catch(() => undefined);
  }, []);

  useEffect(() => { hydrateSession(); }, []);
  // Upright everywhere; game screens unlock it for themselves.
  useEffect(() => { ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined); }, []);
  // Read only if already allowed; the question is asked from the screens that need it.
  useEffect(() => { refreshGeo().catch(() => undefined); }, []);
  // Once the screens exist, so a tap that opened the app can navigate.
  useEffect(() => (ready ? listenForAlertTaps() : undefined), [ready]);
  useEffect(() => {
    if (!ready) return;
    loadConsent().catch(() => undefined);
    if (!token) return;
    syncAccount();
    registerForAlerts(false).catch(() => undefined);
    // Finish a purchase that was interrupted before the server confirmed it.
    recoverPurchases().catch(() => undefined);
    // Once the sign-in sheet has gone: an alert raised while it closes can be lost.
    const ask = setTimeout(() => offerGuestWatched().catch(() => undefined), 800);
    return () => clearTimeout(ask);
  // The token is swapped now and then; that must not run all of this again, only a different sign-in or sign-out.
  }, [ready, !!token, syncAccount]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.void).catch(() => undefined);

    // Hydrate session and the person's analytics choice, then start analytics
    (async () => {
      await hydrateSession();
      await loadConsent();
      await beginSession();
    })();

    let ended = false;
    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        syncAccount();
        refreshGeo().catch(() => undefined);
        // A check may have been passed, or the person may have moved.
        queryClient.invalidateQueries({ queryKey: ['access'] }).catch(() => undefined);
        if (ended) {
          ended = false;
          beginSession().catch(() => undefined);
        }
      }
      track({ type: 'screen_view', meta: { appState: state } });
      // Not on 'inactive': iOS reports that for a notification pull-down too.
      if (state === 'background') {
        ended = true;
        endSession().catch(() => undefined);
      }
    });

    return () => {
      sub.remove();
      endSession().catch(() => undefined);
    };
  }, [syncAccount]);

  // The first launch starts with the welcome screens.
  useEffect(() => {
    // A website visitor came for the page they asked for.
    if (!ready || isWeb) return;
    firstLaunch().then(first => { if (first) router.push('/welcome' as Href); }).catch(() => undefined);
  }, [ready]);

  // Nothing is asked of the server until we know who is asking.
  // A page built ahead of time knows neither the screen size nor who is asking, so on the
  // website only the header is built in; the screens are drawn once the browser is running.
  const [running, setRunning] = useState(!isWeb);
  useEffect(() => {
    startOffline();
    if (isWeb) loadCache().catch(() => undefined).then(() => setRunning(true));
  }, []);
  if (!ready && !isWeb) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.void }}>
      <SafeAreaProvider>
        <QueryProvider>
          <StatusBar style={isLightTheme() ? 'dark' : 'light'} />
          <Live />
          <RouteGate />
          <UserStream />
          <Toasts />
          <MomentBanner />
          <SignInPromptHost />
          {isWeb ? <AlertHost /> : null}
          <ShotDriver />
          {isWeb ? <TopNav /> : null}
          {running ? <Stack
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
          </Stack> : null}
          <FloatingPin />
          <AiAssistant />
          {isWeb ? <InstallBanner /> : null}
        </QueryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
