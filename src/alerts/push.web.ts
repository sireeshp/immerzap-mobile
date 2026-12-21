/** The website sends no push alerts. Links inside an alert still lead where they should. */
import { router, type Href } from 'expo-router';
import { Linking } from 'react-native';
import { SCREEN_PATHS } from '@/api/screenText';

export async function registerForAlerts(_ask: boolean): Promise<boolean> { return false; }
export const listenForAlertTaps = (): (() => void) => () => undefined;

/** A purchase approval is paid on its own page. */
export function openApproval(url: unknown): boolean {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  Linking.openURL(url).catch(() => undefined);
  return true;
}

export interface NoticeAction { action: 'JoinParty' | 'JoinGameRoom' | 'OpenScreen' | 'None'; code?: string; screenId?: string; roomId?: string }

const go = (path: string) => router.push(path as Href);
export const openGameRoom = (roomId: string) => go(`/shows/room/${encodeURIComponent(roomId)}`);

export function followNotice(open?: NoticeAction) {
  if (open?.action === 'JoinParty' && open.code) return go(`/watch/${encodeURIComponent(open.code)}`);
  if (open?.action === 'JoinGameRoom' && open.roomId) return openGameRoom(open.roomId);
  if (open?.action !== 'OpenScreen') return;
  const path = Object.keys(SCREEN_PATHS).find(p => SCREEN_PATHS[p] === open.screenId);
  if (path) go(path);
}
