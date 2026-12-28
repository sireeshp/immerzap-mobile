/** What this person was in the middle of (a match, a game, a prediction, a casino table), kept on this device for the Continue row on Home. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getSession } from '@/state/session';
import { track } from '@/analytics/tracker';

export type ContinueKind = 'match' | 'game' | 'predict' | 'casino';
export interface ContinueEntry {
  kind: ContinueKind;
  id: string;
  title: string;
  sub?: string;
  image?: string;
  /** Team crests for a match, shown side by side. */
  images?: string[];
  /** Where tapping it goes. */
  route: string;
  at: number;
  /** Who it belongs to ('guest' when signed out). */
  owner: string;
}

const KEY = 'immerzap_continue';
const KEEP = 12;
const WEEK = 7 * 24 * 3600_000;
const watchers = new Set<() => void>();
const me = () => getSession().user?.userId ?? 'guest';

export async function readContinue(): Promise<ContinueEntry[]> {
  try {
    const rows = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as ContinueEntry[];
    return rows.filter(r => r.owner === me() && Date.now() - r.at < WEEK).sort((a, b) => b.at - a.at);
  } catch { return []; }
}

let queue: Promise<unknown> = Promise.resolve();
const change = (edit: (rows: ContinueEntry[]) => ContinueEntry[]) => {
  const next = queue.then(async () => {
    let all: ContinueEntry[] = [];
    try { all = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]'); } catch { /* start clean */ }
    await AsyncStorage.setItem(KEY, JSON.stringify(edit(all).slice(0, 60)));
    watchers.forEach(w => w());
  });
  queue = next.catch(() => undefined);
  return next;
};

/** Remember (or move to the front) one thing the person is in the middle of. */
export function noteContinue(e: Omit<ContinueEntry, 'at' | 'owner'>): void {
  const owner = me();
  change(rows => [{ ...e, images: e.images ?? rows.find(r => r.owner === owner && r.kind === 'match' && r.id === e.id)?.images, at: Date.now(), owner }, ...rows.filter(r => !(r.owner === owner && r.kind === e.kind && r.id === e.id))]).catch(() => undefined);
}
/** It is over (or the person dismissed it). */
export function forgetContinue(kind: ContinueKind, id: string): void {
  const owner = me();
  change(rows => rows.filter(r => !(r.owner === owner && r.kind === kind && r.id === id))).catch(() => undefined);
}
/** For analytics: which Continue card was opened. Sent through the usual tracker, so only with consent. */
export const trackContinueOpen = (e: ContinueEntry) => track({ type: 'content_click', name: 'continue_open', contentId: e.id, meta: { surface: 'continue', kind: e.kind, age_sec: Math.round((Date.now() - e.at) / 1000) } });

export function useContinue(): ContinueEntry[] {
  const [rows, setRows] = useState<ContinueEntry[]>([]);
  useEffect(() => {
    const load = () => { readContinue().then(setRows); };
    load();
    watchers.add(load);
    return () => { watchers.delete(load); };
  }, []);
  return rows;
}
