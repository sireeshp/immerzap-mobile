/** The picks just locked, kept until the person is done with them (the slip itself empties the moment a pick is sent). */
import { useSyncExternalStore } from 'react';
import type { Pick } from './betMode';

export type LockedPick = Pick & { lockAt?: string };
let last: LockedPick[] | null = null;
const watchers = new Set<() => void>();
export const showPicks = (p: LockedPick[] | null) => { last = p && p.length ? p : null; watchers.forEach(w => w()); };
export const usePicksReceipt = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => last, () => last);
