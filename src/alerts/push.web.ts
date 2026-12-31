/** Browser alerts: ask once, subscribe this browser, tell the server, and open what an alert points to. */
import { matchTab } from '@/match/tabName';
import { router, type Href } from 'expo-router';
import { Linking } from 'react-native';
import { api } from '@/api/http';
import { SCREEN_PATHS } from '@/api/screenText';
import { getSession, onSignOut } from '@/state/session';

const supported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof Notification !== 'undefined' && 'PushManager' in window;

/** The server's key arrives as base64url text; the browser wants bytes. */
function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (key.length % 4)) % 4);
  const raw = atob((key + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * `ask` shows the browser's permission prompt; otherwise only an existing permission is used.
 * Returns whether this browser now gets alerts.
 */
export async function registerForAlerts(ask: boolean): Promise<boolean> {
  if (!supported() || !getSession().token) return false;
  const web = await api<{ available?: boolean; publicKey?: string }>('/me/push/web-key').catch(() => null);
  if (!web?.available || !web.publicKey) return false;
  let permission = Notification.permission;
  if (permission === 'default' && ask) permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const worker = await navigator.serviceWorker.ready;
  const sub = (await worker.pushManager.getSubscription()) ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(web.publicKey) }));
  // Told every time: the server forgets a browser whose subscription it could not reach.
  await api('/me/push-tokens', { body: { platform: 'web', subscription: sub.toJSON(), device_id: getSession().deviceId } });
  return true;
}

/** Stop this browser getting the signed-out person's alerts. */
onSignOut(() => {
  if (!supported()) return;
  navigator.serviceWorker.ready
    .then(w => w.pushManager.getSubscription())
    .then(s => s?.unsubscribe())
    .catch(() => undefined);
});

/** A purchase approval is paid on its own page. */
export function openApproval(url: unknown): boolean {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  Linking.openURL(url).catch(() => undefined);
  return true;
}

export interface NoticeAction { action: 'JoinParty' | 'JoinGameRoom' | 'OpenScreen' | 'OpenMatch' | 'OpenBets' | 'None'; code?: string; screenId?: string; roomId?: string; matchId?: string; betId?: string; tab?: string }

const go = (path: string) => router.push(path as Href);
export const openGameRoom = (roomId: string) => go(`/shows/room/${encodeURIComponent(roomId)}`);

export function followNotice(open?: NoticeAction) {
  if (open?.action === 'JoinParty' && open.code) return go(`/watch/${encodeURIComponent(open.code)}`);
  if (open?.action === 'JoinGameRoom' && open.roomId) return openGameRoom(open.roomId);
  if (open?.action === 'OpenBets') return go('/betting/bets');
  if (open?.action === 'OpenMatch' && open.matchId) return go(`/match/${encodeURIComponent(open.matchId)}${open.tab ? `?tab=${encodeURIComponent(matchTab(open.tab))}` : ''}`);
  if (open?.action !== 'OpenScreen') return;
  const path = Object.keys(SCREEN_PATHS).find(p => SCREEN_PATHS[p] === open.screenId);
  if (path) go(path);
}

/** A tap on a browser alert: the service worker either tells this open tab where to go, or opens the site with the action in the address. */
export function listenForAlertTaps(): () => void {
  if (!supported()) return () => undefined;
  const run = (open?: NoticeAction) => { if (open && open.action !== 'None') followNotice(open); };
  const params = new URLSearchParams(window.location.search);
  const fromAddress = params.get('open');
  if (fromAddress) {
    try { run(JSON.parse(fromAddress) as NoticeAction); } catch { /* not ours */ }
    params.delete('open');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  }
  const onMessage = (e: MessageEvent) => { if (e.data?.type === 'open') run(e.data.opens as NoticeAction); };
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}
