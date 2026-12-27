/** A match's public stream: every frame says the match moved, so the screen reads it again (once, however many frames came together). */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { openStream, type SseState } from '@/api/sse';
import { latencyProbe, step } from './latency';
import type { MatchExperience } from './api';

const states = new Map<string, SseState>();
const watchers = new Set<() => void>();
export const streamState = (matchId: string): SseState | undefined => states.get(matchId);
const set = (matchId: string, s: SseState) => { s === 'stopped' ? states.delete(matchId) : states.set(matchId, s); watchers.forEach(w => w()); };
export const useStreamState = (matchId: string) => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => states.get(matchId), () => states.get(matchId));

/** Frames that carry the score: it is drawn from the frame at once, and the full read follows in the background. */
const SCORE_FRAMES = new Set(['ball.completed', 'score.updated', 'wicket.fallen', 'wicket', 'over.completed']);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function applyScore(client: ReturnType<typeof useQueryClient>, matchId: string, payload: Record<string, unknown>) {
  client.setQueryData<MatchExperience>(['match', matchId, 'experience'], old => {
    if (!old?.scoreboard) return old;
    const p = payload;
    const sb = { ...old.scoreboard };
    const set = <K extends keyof typeof sb>(k: K, v: (typeof sb)[K] | undefined) => { if (v !== undefined) sb[k] = v; };
    set('runs', num(p.runs)); set('wickets', num(p.wickets));
    set('oversDisplay', typeof p.oversDisplay === 'string' ? p.oversDisplay : typeof p.over === 'string' ? p.over : undefined);
    set('runsRequired', num(p.runsRequired)); set('ballsRemaining', num(p.ballsRemaining)); set('target', num(p.target));
    set('currentRunRate', num(p.currentRunRate)); set('requiredRunRate', num(p.requiredRunRate));
    return { ...old, scoreboard: sb };
  });
}

/** Frames that only say the line is alive. */
const QUIET = new Set(['heartbeat', 'retry', 'keepalive']);

export function useMatchStream(matchId: string, url: string | undefined, on: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!on || !url || !matchId || matchId.startsWith('[')) return;
    const probe = latencyProbe(matchId);
    // The screen has what the frame said once the match read it triggers has been stored and drawn.
    const unwatch = client.getQueryCache().subscribe(ev => {
      if (ev.type === 'updated' && ev.action.type === 'success' && ev.query.queryKey[0] === 'match' && ev.query.queryKey[1] === matchId && ev.query.queryKey[2] === 'experience') probe.rendered();
    });
    const seen = new Set<string>();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const refresh = (eventId?: string) => {
      clearTimeout(pending);
      // Drawn already from the frame; the whole match is read again right after, not before.
      pending = setTimeout(() => {
        const t = Date.now();
        client.invalidateQueries({ queryKey: ['match', matchId, 'experience'] }).then(() => { if (eventId) step(eventId, 'background refetch of the match', Date.now() - t); });
      }, 100);
    };
    const stop = openStream(url, {
      onState: s => set(matchId, s),
      onEvent: e => {
        if (QUIET.has(e.event)) return;
        let id: string | undefined;
        try { id = JSON.parse(e.data)?.eventId; } catch { /* a whole-match snapshot has none */ }
        if (id) { if (seen.has(id)) return; seen.add(id); if (seen.size > 300) seen.delete(seen.values().next().value as string); }
        probe.received(e.event, e.data);
        if (id && SCORE_FRAMES.has(e.event)) {
          try {
            const t = Date.now();
            applyScore(client, matchId, JSON.parse(e.data)?.payload ?? {});
            step(id, 'score applied from the frame', Date.now() - t);
          } catch { /* the full read below covers it */ }
        }
        refresh(id);
      },
    });
    return () => { clearTimeout(pending); stop(); unwatch(); probe.stop(); };
  }, [client, matchId, url, on]);
}
