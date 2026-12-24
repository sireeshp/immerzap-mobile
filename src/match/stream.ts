/** A match's public stream: every frame says the match moved, so the screen reads it again (once, however many frames came together). */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { openStream, type SseState } from '@/api/sse';

const states = new Map<string, SseState>();
const watchers = new Set<() => void>();
export const streamState = (matchId: string): SseState | undefined => states.get(matchId);
const set = (matchId: string, s: SseState) => { s === 'stopped' ? states.delete(matchId) : states.set(matchId, s); watchers.forEach(w => w()); };
export const useStreamState = (matchId: string) => useSyncExternalStore(l => { watchers.add(l); return () => { watchers.delete(l); }; }, () => states.get(matchId), () => states.get(matchId));

/** Frames that only say the line is alive. */
const QUIET = new Set(['heartbeat', 'retry', 'keepalive']);

export function useMatchStream(matchId: string, url: string | undefined, on: boolean) {
  const client = useQueryClient();
  useEffect(() => {
    if (!on || !url || !matchId || matchId.startsWith('[')) return;
    const seen = new Set<string>();
    let pending: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(pending);
      pending = setTimeout(() => client.invalidateQueries({ queryKey: ['match', matchId, 'experience'] }), 350);
    };
    const stop = openStream(url, {
      onState: s => set(matchId, s),
      onEvent: e => {
        if (QUIET.has(e.event)) return;
        let id: string | undefined;
        try { id = JSON.parse(e.data)?.eventId; } catch { /* a whole-match snapshot has none */ }
        if (id) { if (seen.has(id)) return; seen.add(id); if (seen.size > 300) seen.delete(seen.values().next().value as string); }
        refresh();
      },
    });
    return () => { clearTimeout(pending); stop(); };
  }, [client, matchId, url, on]);
}
