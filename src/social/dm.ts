/** Direct messages. The server only creates group threads, so a one-to-one is a group of two. */
import * as SecureStore from 'expo-secure-store';
import { api } from '@/api/http';
import { getSession } from '@/state/session';

export interface Thread { id: string; name?: string | null; created_at: string }

export const newThread = (memberIds: string[], name: string) =>
  api<Thread>('/dms/group', { body: { member_ids: memberIds, name } });

/** The thread this phone already started with a person, or a new one. */
export async function threadWith(userId: string, name: string): Promise<string> {
  const me = getSession().user;
  const key = `immerzap_dm.${me?.userId}.${userId}`.replace(/[^\w.-]/g, '_');
  const saved = await SecureStore.getItemAsync(key).catch(() => null);
  if (saved) {
    const { items } = await api<{ items: Thread[] }>('/dms');
    if (items.some(t => t.id === saved)) return saved;
  }
  const thread = await newThread([userId], `${me?.displayName ?? 'Fan'} & ${name}`);
  await SecureStore.setItemAsync(key, thread.id).catch(() => undefined);
  return thread.id;
}
