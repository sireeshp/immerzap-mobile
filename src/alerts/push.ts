/** Phone alerts: register this phone, and open what an alert points to. */
import { matchTab } from '@/match/tabName';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { Linking, Platform } from 'react-native';
import { api } from '@/api/http';
import { SCREEN_PATHS } from '@/api/screenText';
import { getSession, onSignOut } from '@/state/session';

/** Expo's push has no collapse field, so the server puts `collapseId` in the data: a new score replaces the old one still on the screen. */
export async function dropReplaced(collapseId: unknown, keep?: string) {
  if (typeof collapseId !== 'string' || !collapseId || Platform.OS === 'web') return;
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  await Promise.all(shown
    .filter(n => n.request.identifier !== keep && (n.request.content.data as { collapseId?: string } | undefined)?.collapseId === collapseId)
    .map(n => Notifications.dismissNotificationAsync(n.request.identifier).catch(() => undefined)));
}

Notifications.setNotificationHandler({
  handleNotification: async n => {
    await dropReplaced((n.request.content.data as { collapseId?: string } | undefined)?.collapseId, n.request.identifier);
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false };
  },
});

/** Buttons an alert can carry. The server names one with `categoryId` in the push. */
export const ALERT_ACTIONS = {
  game_invite: [{ identifier: 'join', buttonTitle: 'Join', options: { opensAppToForeground: true } }, { identifier: 'later', buttonTitle: 'Not now', options: { opensAppToForeground: false } }],
  party_invite: [{ identifier: 'join', buttonTitle: 'Join', options: { opensAppToForeground: true } }, { identifier: 'later', buttonTitle: 'Not now', options: { opensAppToForeground: false } }],
  dm: [{ identifier: 'reply', buttonTitle: 'Reply', options: { opensAppToForeground: false }, textInput: { submitButtonTitle: 'Send', placeholder: 'Write a reply' } }, { identifier: 'open', buttonTitle: 'Open', options: { opensAppToForeground: true } }],
} as const;

async function registerCategories() {
  for (const [id, actions] of Object.entries(ALERT_ACTIONS)) {
    await Notifications.setNotificationCategoryAsync(id, actions.map(a => ({ ...a }))).catch(() => undefined);
  }
}

/** `ask` shows the system permission prompt; otherwise only an existing permission is used. */
export async function registerForAlerts(ask: boolean): Promise<boolean> {
  if (Platform.OS === 'web' || !getSession().token) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Alerts', importance: Notifications.AndroidImportance.HIGH,
    });
  }
  await registerCategories();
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

export interface NoticeAction { action: 'JoinParty' | 'JoinGameRoom' | 'OpenScreen' | 'OpenMatch' | 'OpenBets' | 'None'; code?: string; screenId?: string; roomId?: string; matchId?: string; betId?: string; tab?: string }

const go = (path: string) => router.push(path as Href);

export const openGameRoom = (roomId: string) => go(`/shows/room/${encodeURIComponent(roomId)}`);

/** Goes where a notification points. */
export function followNotice(open?: NoticeAction) {
  if (open?.action === 'JoinParty' && open.code) return go(`/watch/${encodeURIComponent(open.code)}`);
  if (open?.action === 'JoinGameRoom' && open.roomId) return openGameRoom(open.roomId);
  if (open?.action === 'OpenBets') return go('/betting/bets');
  if (open?.action === 'OpenMatch' && open.matchId) return go(`/match/${encodeURIComponent(open.matchId)}${open.tab ? `?tab=${encodeURIComponent(matchTab(open.tab))}` : ''}`);
  if (open?.action !== 'OpenScreen') return;
  const path = Object.keys(SCREEN_PATHS).find(p => SCREEN_PATHS[p] === open.screenId);
  if (path) go(path);
}

export function listenForAlertTaps(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const open = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const data = response.notification.request.content.data as { approvalId?: string; url?: string; code?: string; roomId?: string; threadId?: string; matchId?: string; betId?: string; open?: NoticeAction } | undefined;
    // A button on the alert itself: Not now does nothing, Reply sends the typed text without opening the app.
    if (response.actionIdentifier === 'later') return;
    if (response.actionIdentifier === 'reply') {
      const text = (response as { userText?: string }).userText?.trim();
      if (text && data?.threadId) api(`/dms/${encodeURIComponent(data.threadId)}/messages`, { body: { text } }).catch(() => undefined);
      return;
    }
    if (data?.approvalId) openApproval(data.url);
    else if (data?.open && data.open.action !== 'None') followNotice(data.open);
    // A game invite also carries a code, so the room is looked for first.
    else if (data?.roomId) openGameRoom(data.roomId);
    // A push carries the alert's data only, not where it opens: a code means a watch party.
    else if (data?.code) followNotice({ action: 'JoinParty', code: data.code });
    else if (data?.threadId) go(`/social/thread/${encodeURIComponent(data.threadId)}`);
    // Live moments: a score or a match about to start opens the match, a settled bet opens My bets.
    else if (data?.betId) go('/betting/bets');
    else if (data?.matchId) go(`/betting/${encodeURIComponent(data.matchId)}`);
    else go('/account/alerts');
  };
  const launched = Notifications.getLastNotificationResponse();
  if (launched) {
    open(launched);
    Notifications.clearLastNotificationResponse();
  }
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  // An alert that arrives while the app is closed or in the background is replaced here the next time the app hears of it.
  const got = Notifications.addNotificationReceivedListener(n => { dropReplaced((n.request.content.data as { collapseId?: string } | undefined)?.collapseId, n.request.identifier); });
  return () => { sub.remove(); got.remove(); };
}
