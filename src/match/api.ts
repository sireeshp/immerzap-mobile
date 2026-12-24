/** One match as the sports engine describes it (`GET /sports/matches/{id}/experience`) and the pieces behind its sections. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { enc } from '@/social/api';
import type { Experience } from '@/play/betMode';
import { streamState } from './stream';

export interface Team { teamId: string; side: 'home' | 'away'; name: string; shortName: string; color?: string }
export interface Innings { runs: number; wickets: number; legalBalls: number }
export interface Scoreboard {
  innings?: number; battingTeamId?: string; runs?: number; wickets?: number; oversDisplay?: string; target?: number;
  runsRequired?: number; ballsRemaining?: number; currentRunRate?: number; requiredRunRate?: number; summary?: string;
  lastSixBalls?: string[]; firstInnings?: Innings; partnership?: { runs: number; balls: number };
}
export interface Player {
  playerId: string; displayName: string; teamId: string; role?: string; isActive?: boolean; isStriker?: boolean;
  currentMatch?: { runs?: number; balls?: number; fours?: number; sixes?: number; strikeRate?: number; status?: string };
}
export interface Selection { selectionId: string; label: string; odds: number; american?: string; probability?: number }
export interface LockOption { text: string; at: string; available: boolean }
export interface Market { marketKey: string; name: string; event?: string; suspended: boolean; kind?: string; selections: Selection[]; lockOptions: LockOption[] }
export interface MatchExperience {
  matchId: string; revision: number;
  experience: Experience;
  match: { sport: string; title: string; competition?: string; status: string; startsInSeconds?: number; venue?: { name?: string }; teams: Team[]; conditions?: { pitch?: string; weather?: string; temperatureC?: number }; viewers?: number };
  scoreboard?: Scoreboard;
  currentPlayers?: { strikerId?: string; nonStrikerId?: string; bowlerId?: string; players: Player[] };
  video?: { available: boolean; status?: string; playbackUrl?: string; canFullscreen?: boolean; latencyMs?: number };
  sections: { id: string; label: string; enabled: boolean }[];
  aiSummary?: { title: string; summary: string };
  freshness?: { label: string; source: string; stale: boolean };
  markets: Market[];
  resources: Record<string, string>;
  realtime?: { kind?: string; url?: string; fallbackRefreshSec?: number };
}

export function useMatchExperience(matchId: string) {
  return useQuery({
    queryKey: ['match', matchId, 'experience'],
    queryFn: () => api<MatchExperience>(`/sports/matches/${enc(matchId)}/experience`),
    // The server's own fallback rhythm; a finished match stops asking.
    // While the stream is up it says when to look again; the timer is only a net under it.
    refetchInterval: q => (q.state.data?.match.status === 'finished' ? false : ((q.state.data?.realtime?.fallbackRefreshSec ?? 5) * (streamState(matchId) === 'live' ? 6 : 1)) * 1000),
    // A page built ahead of time has no match yet.
    enabled: !!matchId && !matchId.startsWith('['),
    retry: false,
  });
}

export const useResource = <T,>(path: string | undefined, key: string, revision?: number) =>
  useQuery({ queryKey: ['match', key, path, revision], queryFn: () => api<T>(path!), enabled: !!path });

export interface Chart {
  chartId: string; type: 'line' | 'bar' | string; title: string; subtitle?: string;
  xAxis?: { key: string; label?: string }; yAxis?: { label?: string }; series?: { key: string; label?: string; color?: string }[]; data: Record<string, number | string>[];
}
export interface TimelineEvent { eventId: string; eventType: string; overDisplay?: string; commentary?: string; runs?: number; isWicket?: boolean; scoreAfter?: { runs: number; wickets: number } }
export interface StatGroup { groupId: string; title: string; comparison?: { leftTeamId: string; rightTeamId: string }; metrics?: { key: string; label: string; left: number; right: number }[]; teams?: { teamId: string; results: string[] }[] }
export interface Chat { messageId: string; answer: string; sources?: { label: string }[]; attachments?: { type: string; chartId?: string }[]; followUpQuestions?: string[]; asOf?: string; notice?: string }
export interface Insight { id: string; title: string; description: string; chartId?: string; source?: string }
export interface Insights { title?: string; summary?: string; insights: Insight[]; suggestedQuestions?: { id: string; text: string }[] }
export interface Comparison { comparisonId: string; comparisonType: string; playerIds: string[]; statistics: Record<string, number>; sampleWarning?: string | null; filters?: Record<string, string> }
