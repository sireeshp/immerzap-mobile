/** Whether the welcome screens have been shown on this phone. */
import * as SecureStore from 'expo-secure-store';
import { api } from '@/api/http';

const KEY = 'immerzap_welcomed';

/** True once, the first time it is asked. */
export async function firstLaunch(): Promise<boolean> {
  if (await SecureStore.getItemAsync(KEY)) return false;
  await SecureStore.setItemAsync(KEY, '1');
  return true;
}

/** TESTING ONLY: forget that the welcome screens were shown, so the next launch shows them again. Remove with the test button. */
export const resetWelcome = () => SecureStore.deleteItemAsync(KEY);

const ASKED = 'immerzap_interests_asked';

/** True once for each account on this phone: time to ask what they like. */
export async function interestsDue(userId: string): Promise<boolean> {
  const asked: string[] = JSON.parse((await SecureStore.getItemAsync(ASKED)) ?? '[]');
  if (asked.includes(userId)) return false;
  await SecureStore.setItemAsync(ASKED, JSON.stringify([...asked, userId].slice(-10)));
  // Nothing to ask someone who already chose elsewhere. A server without this route cannot say.
  const chosen = await api<Record<string, string[]>>('/me/preferences').catch(() => ({}));
  return !Object.values(chosen).some(v => v?.length);
}
