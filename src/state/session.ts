/** Who is signed in. Tokens live in SecureStore; a guest has none. */
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { loadEnvironment } from '@/api/config';
import { clearCache } from '@/api/diskCache';
import { queryClient } from '@/api/queryClient';

const KEY_SESSION = 'immerzap_session';
const KEY_DEVICE = 'immerzap_device_id';

export type UserTier = 'free' | 'plus' | 'pro' | 'vip';
const TIERS: UserTier[] = ['free', 'plus', 'pro', 'vip'];

export interface User {
  userId: string;
  email?: string;
  displayName?: string;
  tier?: UserTier;
  region?: string;
  age_verified?: boolean;
  twoFactorEnabled?: boolean;
}

export interface Session {
  ready: boolean;
  token: string | null;
  userToken: string | null;
  user: User | null;
  deviceId: string;
}

let state: Session = { ready: false, token: null, userToken: null, user: null, deviceId: '' };
const listeners = new Set<() => void>();
const signOutHandlers = new Set<() => void>();

function set(patch: Partial<Session>) {
  state = { ...state, ...patch };
  listeners.forEach(l => l());
}

let hydrating: Promise<void> | null = null;

export function hydrateSession(): Promise<void> {
  hydrating ??= (async () => {
    await loadEnvironment();
    let deviceId = '';
    let saved: Partial<Session> = {};
    try {
      deviceId = (await SecureStore.getItemAsync(KEY_DEVICE)) ?? '';
      if (!deviceId) {
        deviceId = Crypto.randomUUID();
        await SecureStore.setItemAsync(KEY_DEVICE, deviceId);
      }
      saved = JSON.parse((await SecureStore.getItemAsync(KEY_SESSION)) ?? '{}');
    } catch {
      // SecureStore unavailable (web): stay a guest for this run.
      deviceId ||= Crypto.randomUUID();
    }
    set({ ready: true, deviceId, token: saved.token ?? null, userToken: saved.userToken ?? null, user: saved.user ?? null });
  })();
  return hydrating;
}

export const getSession = (): Session => state;

async function persist() {
  const { token, userToken, user } = state;
  await (token
    ? SecureStore.setItemAsync(KEY_SESSION, JSON.stringify({ token, userToken, user }))
    : SecureStore.deleteItemAsync(KEY_SESSION)
  ).catch(() => undefined);
}

/** Cached answers belong to whoever asked, so they go when the person changes. */
export function forgetResponses() {
  clearCache();
  queryClient.resetQueries().catch(() => undefined);
}

export async function startSession(auth: { token: string; userToken?: string | null; user: User }) {
  set({ token: auth.token, userToken: auth.userToken ?? null, user: auth.user });
  await persist();
  forgetResponses();
}

export async function updateTokens(token: string, userToken: string | null) {
  set({ token, userToken });
  await persist();
}

export async function updateUser(user: User) {
  set({ user });
  await persist();
}

/** Drop this device's tokens. Does not call the server. */
export async function endLocalSession() {
  if (!state.token) return;
  set({ token: null, userToken: null, user: null });
  signOutHandlers.forEach(h => h());
  await persist();
  forgetResponses();
}

export function onSignOut(handler: () => void) {
  signOutHandlers.add(handler);
  return () => { signOutHandlers.delete(handler); };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useSession() {
  const s = useSyncExternalStore(subscribe, getSession, getSession);
  return { ...s, signedIn: !!s.token, tier: s.user?.tier ?? 'free' };
}

/** Does this plan cover what the content asks for? An unknown requirement stays locked. */
export function tierMeets(have: UserTier, need?: string): boolean {
  const wanted = (need || 'free').toLowerCase();
  const rank = TIERS.indexOf((wanted === 'premium' ? 'plus' : wanted) as UserTier);
  return rank >= 0 && TIERS.indexOf(have) >= rank;
}
