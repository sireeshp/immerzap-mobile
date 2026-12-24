/** Betting shapes and the bet slip. Demo or real is whatever the server says. */
import { useSyncExternalStore } from 'react';

export interface Selection { selectionId: string; label: string; odds: number }
export interface Market { marketKey: string; name: string; suspended: boolean; selections: Selection[] }
export interface Match {
  matchId: string; sport: string; league: string; home: string; away: string;
  status: 'pre' | 'live' | 'finished'; startsInSeconds?: number; simulated?: boolean; score?: { home: number; away: number };
  clock?: string | null; lastEvent?: string | null; suspended?: boolean;
  /** Whether this person follows the match for alerts. Only sent to signed-in requests. */
  following?: boolean; refreshSec?: number; markets?: Market[];
}
export interface Limits { minStake?: number; maxStake?: number; maxSelections?: number }
export interface Account extends Limits { balanceMinorUnits: number; currency: string; simulated?: boolean }
export interface Bet {
  betId: string; status: string; type: string; stakeMinorUnits: number; odds: number;
  potentialReturnMinorUnits: number; returnMinorUnits: number; currency: string; cashOutMinorUnits?: number | null;
  selections: { selectionId: string; match: string; market: string; label: string; odds: number; status: string }[];
}
export interface Leg extends Selection { matchId: string; match: string; market: string; /** Predict: when this pick locks, from the market's lock options. */ lockAt?: string }

export const scoreLine = (m: Match) =>
  m.status === 'pre'
    ? `Starts in ${Math.ceil((m.startsInSeconds ?? 0) / 60)} min`
    : `${m.score?.home ?? 0} - ${m.score?.away ?? 0}${m.status === 'live' ? ` · ${m.clock ?? 'Live'}` : ' · Finished'}`;

let legs: Leg[] = [];
const listeners = new Set<() => void>();
const set = (next: Leg[]) => { legs = next; listeners.forEach(l => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** One selection per match; tapping the chosen one again removes it. */
export const toggleLeg = (leg: Leg) => {
  const rest = legs.filter(x => x.matchId !== leg.matchId);
  set(legs.some(x => x.selectionId === leg.selectionId) ? rest : [...rest, leg]);
};
export const removeLeg = (selectionId: string) => set(legs.filter(x => x.selectionId !== selectionId));
export const clearSlip = () => set([]);
export const reprice = (changes: { selectionId: string; odds: number }[]) =>
  set(legs.map(l => ({ ...l, odds: changes.find(c => c.selectionId === l.selectionId)?.odds ?? l.odds })));
export const useSlip = () => useSyncExternalStore(subscribe, () => legs, () => legs);
