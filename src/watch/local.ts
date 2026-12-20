/** How far a guest got, kept on this phone, and added to an account only if the person says so. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import { api } from '@/api/http';
import { queryClient } from '@/api/queryClient';
import { getSession } from '@/state/session';

export interface Watched {
  contentId: string;
  moduleId: string;
  title?: string;
  image?: string;
  at: number;
  duration: number;
  updatedAt: string;
}

const KEY = 'immerzap_guest_watched';
const KEEP = 10;
/** Past this share of a video it counts as finished, as on the server. */
const DONE = 0.95;

export async function readGuestWatched(): Promise<Watched[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as Watched[];
  } catch {
    return [];
  }
}

// One change at a time, so two saves cannot overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function change(edit: (rows: Watched[]) => Watched[]): Promise<void> {
  const next = queue.then(async () => AsyncStorage.setItem(KEY, JSON.stringify(edit(await readGuestWatched()))));
  queue = next.catch(() => undefined);
  return next;
}

export function saveGuestWatched(entry: Watched): Promise<void> {
  return change(rows => {
    const others = rows.filter(r => r.contentId !== entry.contentId);
    const finished = entry.duration > 0 && entry.at >= entry.duration * DONE;
    return finished ? others : [entry, ...others].slice(0, KEEP);
  });
}

const DECLINED = 'immerzap_guest_declined';

/** What a guest watched that nobody has yet answered about, newest first. */
export async function unaddedGuestWatched(): Promise<Watched[]> {
  const declined = (await AsyncStorage.getItem(DECLINED)) ?? '';
  return (await readGuestWatched()).filter(r => r.updatedAt > declined);
}

/** "Not mine": it stays on the phone, and only something watched after this is asked about. */
export async function declineGuestWatched(rows: Watched[]): Promise<void> {
  const latest = rows.map(r => r.updatedAt).sort().pop();
  if (latest) await AsyncStorage.setItem(DECLINED, latest);
}

async function upload(rows: Watched[]): Promise<void> {
  const userId = getSession().user?.userId;
  if (!userId || !rows.length) return;
  // The account may have got further on another device since.
  const history = await api<{ items: { contentId?: string; watchedAt?: string }[] }>('/user/history');
  // Oldest first, so the account ends up in the order they were watched.
  for (const row of [...rows].reverse()) {
    if (getSession().user?.userId !== userId) return;
    const newer = history.items.some(h => h.contentId === row.contentId && Date.parse(h.watchedAt ?? '') >= Date.parse(row.updatedAt));
    if (!newer) {
      await api('/me/playback-progress', {
        body: { content_id: row.contentId, progress_sec: Math.floor(row.at), duration_sec: Math.floor(row.duration) },
      });
    }
    // Only now: what failed to upload is offered again next time.
    await change(all => all.filter(r => r.contentId !== row.contentId));
  }
  await queryClient.invalidateQueries({ queryKey: ['continue-watching'] });
}

let asking = false;

/** After sign-in: a shared phone may hold someone else's viewing, so ask before adding it. */
export async function offerGuestWatched(): Promise<void> {
  const userId = getSession().user?.userId;
  const rows = await unaddedGuestWatched();
  if (!userId || !rows.length || asking) return;
  asking = true;
  const titles = rows.slice(0, 3).map(r => `• ${r.title ?? 'A video'}`);
  if (rows.length > 3) titles.push(`and ${rows.length - 3} more`);
  const answer = (act: () => Promise<void>) => () => {
    asking = false;
    // Signed out or changed while the question was up: it is not theirs to answer.
    if (getSession().user?.userId === userId) act().catch(() => undefined);
  };
  Alert.alert(
    'Add to your account?',
    `Watched on this phone while signed out:\n${titles.join('\n')}`,
    [
      { text: 'Not mine', style: 'cancel', onPress: answer(() => declineGuestWatched(rows)) },
      { text: 'Add', onPress: answer(() => upload(rows)) },
    ],
    { cancelable: true, onDismiss: () => { asking = false; } },
  );
}
