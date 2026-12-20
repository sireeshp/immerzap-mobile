/**
 * Whether this person agreed to analytics. Nothing is collected until they say yes.
 * Kept on the phone per person, and on the account once signed in.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { api } from '@/api/http';
import { getSession } from './session';

export interface ConsentFlags { analytics: boolean; marketing: boolean; personalisation: boolean; thirdPartySharing: boolean; attentionAds?: boolean }

/** `undefined`: not asked yet. `null`: not loaded yet. */
let choice: boolean | undefined | null = null;
const listeners = new Set<() => void>();
const refused = new Set<() => void>();

function set(next: boolean | undefined) {
  choice = next;
  if (next === false) refused.forEach(h => h());
  listeners.forEach(l => l());
}

const owner = () => getSession().user?.userId ?? 'guest';
const key = (id: string) => `immerzap_consent.${id}`;

export const getAnalyticsChoice = () => choice;
export const onAnalyticsRefused = (handler: () => void) => { refused.add(handler); };

/** Call at start and whenever the person changes. A choice saved on the account wins. */
export async function loadConsent(): Promise<void> {
  const id = owner();
  const saved = await AsyncStorage.getItem(key(id)).catch(() => null);
  if (id !== owner()) return;
  set(saved === null ? undefined : saved === 'yes');
  if (!getSession().token) return;
  const account = await api<{ flags: ConsentFlags; updatedAt?: string | null }>('/consent/me').catch(() => undefined);
  if (id !== owner() || !account?.updatedAt) return;
  set(account.flags.analytics);
  await AsyncStorage.setItem(key(id), account.flags.analytics ? 'yes' : 'no').catch(() => undefined);
}

export async function setAnalyticsChoice(yes: boolean): Promise<void> {
  set(yes);
  await AsyncStorage.setItem(key(owner()), yes ? 'yes' : 'no').catch(() => undefined);
  if (getSession().token) await api('/consent/me', { body: { analytics: yes } });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};

export const useAnalyticsChoice = () => useSyncExternalStore(subscribe, getAnalyticsChoice, getAnalyticsChoice);
