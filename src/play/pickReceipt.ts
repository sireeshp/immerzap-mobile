/** The picks just locked, kept until the person is done with them (the slip itself empties the moment a pick is sent).
 *  After a refresh nothing in memory is left, so the picks on a match are read back from the server too. */
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { api } from '@/api/http';
import { enc } from '@/social/api';
import { useSession } from '@/state/session';
import { isPredict, useExperience, type Pick } from './betMode';

export type LockedPick = Pick & { lockAt?: string };
let last: LockedPick[] | null = null;
// "Change" and "Make another pick" put these picks away; a new pick (a new id) brings the card back.
let away: string[] = [];
const watchers = new Set<() => void>();
const tell = () => watchers.forEach(w => w());
export const showPicks = (p: LockedPick[] | null) => { last = p && p.length ? p : null; tell(); };
export const dismissPicks = (p: { pickId: string }[]) => { away = [...away, ...p.map(x => x.pickId)]; last = null; tell(); };
const sub = (l: () => void) => { watchers.add(l); return () => { watchers.delete(l); }; };
export const usePicksReceipt = () => useSyncExternalStore(sub, () => last, () => last);
const useAway = () => useSyncExternalStore(sub, () => away, () => away);

/** This match's open picks: the ones just locked, or else what the server has (so a refresh keeps them). */
export function usePlacedPicks(matchId?: string): LockedPick[] {
  const exp = useExperience();
  const { signedIn } = useSession();
  const local = usePicksReceipt();
  const put = useAway();
  const q = useQuery({
    queryKey: ['predictions', 'match', matchId],
    queryFn: () => api<{ items: Pick[] }>(`/predictions?status=pending&matchId=${enc(matchId!)}`),
    enabled: signedIn && isPredict(exp) && !!matchId, retry: false,
  });
  // The server's picks and the one just locked, together: the receipt is only the latest pick, not every pick on the match.
  // The list is every pick the person has (the server does not filter by match), so keep this match's only.
  // Open picks from either list: the pending list, or the match history that the Picked tab also reads.
  const hist = useMatchPicks(matchId);
  const seen = new Set<string>();
  const server = [...(q.data?.items ?? []), ...hist].filter(p => p.matchId === matchId).filter(p => p.status === 'open' || p.result === 'pending').filter(p => !seen.has(p.pickId) && !!seen.add(p.pickId));
  const merged = [...(local ?? []), ...server.filter(p => !(local ?? []).some(l => l.pickId === p.pickId || l.selectionId === p.selectionId))];
  return merged.filter(p => !put.includes(p.pickId));
}

/** Every pick on this match, open and decided. Flash markets rotate and settle within minutes, so the current market list alone cannot show them. */
export function useMatchPicks(matchId?: string): Pick[] {
  const exp = useExperience();
  const { signedIn } = useSession();
  const q = useQuery({
    queryKey: ['predictions', 'history', matchId],
    queryFn: () => api<{ items: Pick[] }>(`/predictions?matchId=${enc(matchId!)}`).then(r => ({ ...r, items: (r.items ?? []).filter(p => p.matchId === matchId) })),
    enabled: signedIn && isPredict(exp) && !!matchId, retry: false,
  });
  return q.data?.items ?? [];
}
