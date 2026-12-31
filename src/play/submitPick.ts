/** Predict: tapping an option sends the pick straight away; there is no separate "lock" step. Tapping another option before the lock time changes the pick. */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ApiError, api } from '@/api/http';
import { requireSignIn } from '@/components/ui';
import { useSession } from '@/state/session';
import type { Pick } from './betMode';
import { rememberFollowing } from './follow';
import { showPicks } from './pickReceipt';

let shield = false;
const watchers = new Set<() => void>();
export const setShield = (on: boolean) => { shield = on; watchers.forEach(w => w()); };
export const useShieldPref = () => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => shield, () => shield);

import { noteContinue } from '@/continue/store';

export type PickTarget = { selectionId: string; matchId: string; lockAt?: string };

/** The words for a refused pick; the server's own message wins when it sent one. */
/** The server's upgrade card when a pick needs a plan or a season pass (HTTP 402, code upgrade_required); null for any other refusal. */
export function pickUpgrade(e: unknown): { message?: string; card: Record<string, unknown> } | null {
  if (!(e instanceof ApiError) || e.status !== 402) return null;
  const d = e.detail && typeof e.detail === 'object' ? (e.detail as Record<string, unknown>) : null;
  return d && d.code === 'upgrade_required' ? { message: typeof d.message === 'string' ? d.message : undefined, card: d } : null;
}

export function pickRefusal(e: unknown): string {
  if (!(e instanceof ApiError)) return 'The pick could not be sent. Try again.';
  const d = (e.detail && typeof e.detail === 'object' ? e.detail : {}) as { message?: string; code?: string };
  // The server sends its reason either as the whole detail or as detail.message.
  const said = typeof e.detail === 'string' && e.detail.trim() && !/_/.test(e.detail) ? e.detail : d.message;
  if (e.status === 409) return said ?? 'This pick has locked, so it cannot change now.';
  if (/changed/.test(d.code ?? '')) return 'The points for this pick changed. Check them above and tap again to accept.';
  return said ?? 'The pick could not be sent. Try again.';
}

export function useSubmitPick() {
  const client = useQueryClient();
  const { signedIn, user } = useSession();
  const m = useMutation({
    // A refusal (such as "already locked") usually means a pick exists that this screen has not seen yet: read the picks again.
    onError: () => { client.invalidateQueries({ queryKey: ['predictions'] }); },
    mutationFn: (t: PickTarget) => api<Pick>('/predictions', { body: { selectionId: t.selectionId, shareWith: [], shareCircles: [], useShield: shield, ...(t.lockAt ? { lockAt: t.lockAt } : {}) } }),
    onSuccess: (p, t) => {
      showPicks([{ ...p, lockAt: p.lockAt ?? t.lockAt }]);
      rememberFollowing(user?.userId, [t.matchId]);
      noteContinue({ kind: 'predict', id: t.matchId, title: 'Your prediction', sub: 'See how it is going', route: `/match/${encodeURIComponent(t.matchId)}` });
      setShield(false);
      client.invalidateQueries({ queryKey: ['predictions'] });
    },
  });
  return { send: (t: PickTarget) => { if (requireSignIn(signedIn)) m.mutate(t); }, pending: m.isPending, pendingId: m.variables?.selectionId, error: m.error, reset: m.reset };
}
