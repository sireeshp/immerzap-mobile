/** Tells the server this video is being watched, so "n watching" counts real people. */
import { useCallback, useEffect, useRef } from 'react';
import { api } from '@/api/http';
import type { ImmersiveEvent } from '@/player/PlayerImmersive';

const EVERY_MS = 30_000;

const beat = (contentId: string, stopped: boolean) => {
  // A lost beat is covered by the next; a server without the route is ignored.
  api('/audience/heartbeat', { body: { contentId, stopped } }).catch(() => undefined);
};

/** Pass the video's id while it is the thing on screen (not an advert), and give the result the player's events. */
export function useAudience(contentId: string | undefined) {
  const id = useRef(contentId);
  const playing = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const at = useRef<number | undefined>(undefined);

  const set = useCallback((now: boolean) => {
    if (now === playing.current || !id.current) return;
    playing.current = now;
    clearInterval(timer.current);
    const watched = id.current;
    beat(watched, !now);
    if (now) timer.current = setInterval(() => beat(watched, false), EVERY_MS);
  }, []);

  useEffect(() => {
    id.current = contentId;
    return () => { set(false); at.current = undefined; };
  }, [contentId, set]);

  return useCallback((e: ImmersiveEvent) => {
    if (e.kind === 'play') set(true);
    else if (e.kind === 'pause' || e.kind === 'ended' || e.kind === 'error') { at.current = undefined; set(false); }
    else if (e.kind === 'progress') {
      // A video that starts by itself may not say so: time moving forward does. A jump is only a seek.
      const moved = at.current === undefined ? 0 : e.current - at.current;
      at.current = e.current;
      if (moved > 0 && moved < 2) set(true);
    }
  }, [set]);
}

/** Looking at a live match counts as watching it, and keeps its live feed running while someone does. The server knows a match by its card id, `bet_<matchId>`. */
export function useMatchAudience(matchId: string | undefined, on: boolean) {
  useEffect(() => {
    if (!matchId || !on || matchId.startsWith('[')) return;
    const id = `bet_${matchId}`;
    beat(id, false);
    const t = setInterval(() => beat(id, false), EVERY_MS);
    return () => { clearInterval(t); beat(id, true); };
  }, [matchId, on]);
}
