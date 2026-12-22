/** Lock-screen score for a match: start the activity, give the server its token so it can update it, and stop it again. */
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { end, isSupported, onToken, start, type ActivityState } from '../../modules/match-activity';
import { api } from '@/api/http';
import type { Match } from './betting';

const path = (matchId: string) => `/betting/matches/${encodeURIComponent(matchId)}/live-activity`;

/** The server's names for a match's state: pre, live or done. */
export function activityState(m: Pick<Match, 'home' | 'away' | 'status' | 'score' | 'clock' | 'lastEvent'>): ActivityState {
  return {
    home: m.home, away: m.away, homeScore: m.score?.home ?? 0, awayScore: m.score?.away ?? 0,
    clock: m.clock ?? null, lastEvent: m.lastEvent ?? null,
    status: m.status === 'finished' ? 'done' : m.status === 'live' ? 'live' : 'pre',
  };
}

export const liveScoreAvailable = () => Platform.OS === 'ios' && isSupported();

let listening = false;
const running = new Set<string>();

/** The activity's token arrives some moments after it starts; the server needs it to send updates. */
function listen() {
  if (listening) return;
  listening = true;
  onToken(({ matchId, token }) => { api(path(matchId), { method: 'PUT', body: { token } }).catch(() => undefined); });
}

export async function startLiveScore(m: Parameters<typeof activityState>[0] & { matchId: string }): Promise<boolean> {
  if (!liveScoreAvailable()) return false;
  listen();
  const ok = await start(m.matchId, activityState(m));
  if (ok) running.add(m.matchId);
  return ok;
}

export async function stopLiveScore(matchId: string): Promise<void> {
  running.delete(matchId);
  await end(matchId).catch(() => undefined);
  await api(path(matchId), { method: 'DELETE' }).catch(() => undefined);
}

/** On the match page: whether this phone is showing the match on the lock screen. */
export function useLiveScore(m: (Parameters<typeof activityState>[0] & { matchId: string }) | undefined) {
  const [on, setOn] = useState(!!m && running.has(m.matchId));
  const [error, setError] = useState('');
  // Keep the activity in step with what the page knows between server updates.
  useEffect(() => {
    if (!m || !on) return;
    start(m.matchId, activityState(m)).catch(() => undefined);
    if (m.status === 'finished') { running.delete(m.matchId); setOn(false); }
  }, [m?.matchId, m?.score?.home, m?.score?.away, m?.status, m?.clock, on]);
  return {
    available: liveScoreAvailable(), on, error,
    toggle: async () => {
      if (!m) return;
      setError('');
      if (on) { await stopLiveScore(m.matchId); setOn(false); return; }
      const ok = await startLiveScore(m);
      if (ok) setOn(true); else setError('Live Activities are turned off for Immerzap. Turn them on in Settings.');
    },
  };
}
