/** Phone alerts: register this phone, and open what an alert points to. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { api } from '@/api/http';
import { SCREEN_PATHS } from '@/api/screenText';
import { getSession, onSignOut } from '@/state/session';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

/** `ask` shows the system permission prompt; otherwise only an existing permission is used. */
export async function registerForAlerts(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'web' || !getSession().token) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Alerts', importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let { granted } = await Notifications.getPermissionsAsync();
  if (!granted && ask) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api('/me/push-tokens', { body: { platform: 'expo', token, device_id: getSession().deviceId } });
  return true;
}

/** Also stop this phone receiving the signed-out user's alerts, in case the server could not be told. */
onSignOut(() => {
  if (Platform.OS !== 'web') Notifications.unregisterForNotificationsAsync().catch(() => undefined);
});

/** A purchase approval is paid in the system browser, never inside the app. */
export function openApproval(url: unknown): boolean {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  Linking.openURL(url).catch(() => undefined);
  return true;
}

export interface NoticeAction { action: 'JoinParty' | 'JoinGameRoom' | 'OpenScreen' | 'None'; code?: string; screenId?: string; roomId?: string }

const go = (path: string) => router.push(path as Href);

export const openGameRoom = (roomId: string) => go(`/shows/room/${encodeURIComponent(roomId)}`);

/** Goes where a notification points. */
export function followNotice(open?: NoticeAction) {
  if (open?.action === 'JoinParty' && open.code) return go(`/watch/${encodeURIComponent(open.code)}`);
  if (open?.action === 'JoinGameRoom' && open.roomId) return openGameRoom(open.roomId);
  if (open?.action !== 'OpenScreen') return;
  const path = Object.keys(SCREEN_PATHS).find(p => SCREEN_PATHS[p] === open.screenId);
  if (path) go(path);
}

export function listenForAlertTaps(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const open = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const data = response.notification.request.content.data as { approvalId?: string; url?: string; code?: string; roomId?: string; open?: NoticeAction } | undefined;
    if (data?.approvalId) openApproval(data.url);
    else if (data?.open && data.open.action !== 'None') followNotice(data.open);
    // A game invite also carries a code, so the room is looked for first.
    else if (data?.roomId) openGameRoom(data.roomId);
    // A push carries the alert's data only, not where it opens: a code means a watch party.
    else if (data?.code) followNotice({ action: 'JoinParty', code: data.code });
    else go('/account/alerts');
  };
  const launched = Notifications.getLastNotificationResponse();
  if (launched) {
    open(launched);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
