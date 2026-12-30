/** Where a match is in its life, for the "opens when the match is live" wording on match feature screens. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { enc } from '@/social/api';

export type Phase = 'upcoming' | 'live' | 'finished' | 'unknown';
export interface MatchPhase { phase?: 'pre' | 'live' | 'post'; status?: string; startsAt?: string | null; features?: { featureId: string; phases: string[]; open: boolean; nextOpensAt: string | null }[] }
/** One small row from the server: the phase, the start time and which features are open now. */
export const useMatchPhase = (matchId?: string) =>
  useQuery({ queryKey: ['match-phase', matchId], enabled: !!matchId, retry: false, staleTime: 10_000, refetchInterval: 20_000, queryFn: () => api<MatchPhase>(`/sports/matches/${enc(matchId!)}/phase`) });

export function usePhase(matchId?: string): Phase {
  const p = useMatchPhase(matchId).data?.phase;
  return p === 'live' ? 'live' : p === 'post' ? 'finished' : p === 'pre' ? 'upcoming' : 'unknown';
}
export const opensWhenLive = (p: Phase) => (p === 'finished' ? 'This match has finished.' : p === 'live' ? '' : 'Opens when the match is live.');
