/** Phone alerts: register this phone, and open what an alert points to. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { api } from '@/api/http';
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

/** The server cannot drop a token yet, so stop this phone receiving the signed-out user's alerts. */
onSignOut(() => {
  if (Platform.OS !== 'web') Notifications.unregisterForNotificationsAsync().catch(() => undefined);
});

/** A purchase approval is paid in the system browser, never inside the app. */
export function openApproval(url: unknown): boolean {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  Linking.openURL(url).catch(() => undefined);
  return true;
}

export function listenForAlertTaps(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const open = (response: Notifications.NotificationResponse | null) => {
    const data = response?.notification.request.content.data as { approvalId?: string; url?: string } | undefined;
    if (data?.approvalId) openApproval(data.url);
  };
  const launched = Notifications.getLastNotificationResponse();
  if (launched) {
    open(launched);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
