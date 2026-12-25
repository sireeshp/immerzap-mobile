/** Share links and win-card pictures. The server makes the link (with its preview page) and the picture from its own records. */
import * as SecureStore from 'expo-secure-store';
import { Linking, Share } from 'react-native';
import { api } from '@/api/http';
import { rememberInvite } from '@/auth/invite';

export interface ShareLink {
  code: string; url: string; kind: string; targetId: string; title: string; description: string; text: string;
  share: { whatsapp: string; telegram: string; sms: string; x: string; copy: string };
}
export interface ResolvedLink {
  code: string; kind: 'room' | 'challenge' | 'match' | 'receipt' | 'profile' | string; targetId: string; title: string; description: string;
  fromName?: string; inviteCode?: string | null; creatorCode?: string | null; roomCode?: string | null; image?: string | null; url: string;
}
export interface Receipt { receiptId: string; kind: string; headline: string; stats: Record<string, unknown>; images: { story: string; square: string; og: string }; link: ShareLink }

export const makeLink = (kind: string, targetId: string, message = '') => api<ShareLink>('/links', { body: { kind, targetId, message } });
export const resolveLink = (code: string) => api<ResolvedLink>(`/links/${encodeURIComponent(code)}`);
export const makeReceipt = (kind: 'match' | 'streak' | 'room' | 'card', refId = '') => api<Receipt>('/receipts', { body: { kind, refId } });

/** The system share sheet: any app the person has. */
export const shareLink = (l: ShareLink) => Share.share({ message: l.share.copy, url: l.url }).catch(() => undefined);
/** A chat app straight away (WhatsApp, Telegram, SMS or X). */
export const shareTo = (l: ShareLink, app: 'whatsapp' | 'telegram' | 'sms' | 'x') => Linking.openURL(l.share[app]).catch(() => undefined);

const CREATOR = 'immerzap_creator_code';
/** A creator's code from a link, kept until this person signs in; the server keeps the first creator they came through. */
export const rememberCreator = (code: string) => SecureStore.setItemAsync(CREATOR, code.trim().slice(0, 40)).catch(() => undefined);
export const savedCreator = () => SecureStore.getItemAsync(CREATOR).catch(() => null);
export const forgetCreator = () => SecureStore.deleteItemAsync(CREATOR).catch(() => undefined);
export const redeemCreator = async () => {
  const code = await savedCreator();
  if (!code) return;
  await api('/creators/code/redeem', { body: { code } }).catch(() => undefined);
  await forgetCreator();
};

/** Opens what a link points at; remembers who sent it and which creator brought them. */
export async function landOn(l: ResolvedLink): Promise<string> {
  if (l.inviteCode) await rememberInvite(l.inviteCode);
  if (l.creatorCode) await rememberCreator(l.creatorCode);
  const id = encodeURIComponent(l.targetId);
  switch (l.kind) {
    case 'room': case 'fanroom': return `/fanroom/join?code=${encodeURIComponent(l.roomCode ?? l.targetId)}`;
    case 'game': return `/shows/room/${id}`;
    case 'watch': return `/rooms/session/${id}`;
    case 'match': return `/match/${id}`;
    case 'challenge': return '/predict/community';
    default: return '/';
  }
}
