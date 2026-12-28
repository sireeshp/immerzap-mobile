/** What a finished match adds: who won (with the flag), the awards, the series, the AI report and this person's wrap-up. */
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/http';
import { enc } from '@/social/api';
import type { MatchExperience } from './api';

/** The report writes a review as one text, or one text per team. */
export type ReviewText = string | Record<string, string>;

export interface Winner { side: 'home' | 'away'; teamId: string; name: string; shortName?: string; color?: string; countryCode?: string; flag?: string; flagUrl?: string; logoUrl?: string }
export interface Celebration {
  type?: string; outcome?: 'win' | 'no_winner' | string; winnerSide?: 'home' | 'away' | null; winnerName?: string; flag?: string; flagUrl?: string; color?: string;
  headline?: string; subheadline?: string; animation?: string; score?: { home?: number; away?: number };
}
export interface Award { name?: string; team?: string }
export interface Fixture {
  matchId: string; title?: string; startsAt?: string; status?: string; home?: { name: string; shortName?: string; flagUrl?: string }; away?: { name: string; shortName?: string; flagUrl?: string }; venue?: string; round?: string | null;
}
export interface SeriesLink { seriesId: string; name: string; kind?: string; round?: string | null; matchNumber?: number | null; headline?: string | null; nextMatch?: Fixture | null }
/** The match view (`GET /sports/matches/{id}/state`): the part a finished match adds. */
export interface MatchState { status?: string; lifecycle?: string; summary?: string; winner?: Winner | null; celebration?: Celebration | null; awards?: Record<string, Award> | null; series?: SeriesLink | null }

/** The experience may carry the result itself; otherwise the match view does. Asked only once the match is over. */
export function useMatchState(d: MatchExperience | undefined, over: boolean) {
  return useQuery({
    queryKey: ['match', d?.matchId, 'state'],
    queryFn: () => api<MatchState>(`/sports/matches/${enc(d!.matchId)}/state`),
    enabled: !!d && over,
    retry: false,
    staleTime: 60_000,
  });
}

export interface Report {
  status?: string; final?: boolean; generatedBy?: string; result?: string; headline?: string; summary?: string; turningPoints?: string[]; battingReview?: ReviewText; bowlingReview?: ReviewText;
  keyPerformers?: { name: string; team?: string; note?: string }[]; playerOfTheMatch?: { name?: string | null; team?: string | null; why?: string };
  whatItMeans?: ReviewText; phases?: { team: string; phases: { phase: string; runs: number; wickets: number; runRate?: number }[] }[];
  boundaries?: Record<string, { fours: number; sixes: number }>;
  scorecards?: { innings: number; battingTeam: string; score: string; runRate?: number; extras?: number;
    topBatters?: { name: string; runs: number; balls: number; fours?: number; sixes?: number; strikeRate?: number; notOut?: boolean }[];
    topBowlers?: { name: string; overs?: string | number; runs?: number; wickets?: number; economy?: number }[] }[];
}
/** The AI report is written once the match ends, so it is asked again until it says it is ready. */
export function useReport(matchId: string | undefined, over: boolean) {
  return useQuery({
    queryKey: ['match', matchId, 'report'],
    queryFn: () => api<Report>(`/sports/matches/${enc(matchId!)}/report`),
    enabled: !!matchId && over,
    retry: false,
    refetchInterval: q => (q.state.data && q.state.data.status && q.state.data.status !== 'ready' ? 5000 : false),
  });
}

export interface SeriesDetail { name?: string; headline?: string | null; tables?: { name?: string; columns?: unknown[]; rows?: Record<string, unknown>[] }[]; fixtures?: { upcoming?: Fixture[] } }
export function useSeries(seriesId: string | undefined) {
  return useQuery({ queryKey: ['match', 'series', seriesId], queryFn: () => api<SeriesDetail>(`/sports/series/${enc(seriesId!)}`), enabled: !!seriesId, retry: false, staleTime: 60_000 });
}

export interface WrapPick { pickId: string; status: string; result?: string; label: string; market?: string; rewardPoints?: number; pointsEarned?: number }
export interface LeaderRow { rank: number; userId: string; displayName?: string | null; avatarUrl?: string | null; pointsNet: number; correctPicks: number; picks: number; accuracyPercent: number; isCurrentUser: boolean }
export interface Wrapup {
  matchId: string; settled: boolean; picks: number; correct: number; missed: number; void: number; open: number; pointsWon: number; pointsLost: number; pointsNet: number; shieldsUsedHere?: number;
  bestPick?: WrapPick | null; hardestCorrectPick?: WrapPick | null;
  matchLeaderboard?: { players: number; items: LeaderRow[]; me?: LeaderRow | null; friends: LeaderRow[] };
  totalPoints?: number; streak?: number; bestStreak?: number; shields?: number; shieldTier?: string | null; badges?: (string | { name?: string; key?: string })[]; weeklyRank?: unknown;
  picksList?: WrapPick[];
}
export function useWrapup(matchId: string | undefined, on: boolean) {
  return useQuery({ queryKey: ['predictions', 'wrapup', matchId], queryFn: () => api<Wrapup>(`/predictions/matches/${enc(matchId!)}/wrapup`), enabled: !!matchId && on, retry: false });
}

/** "manOfTheSeries" → "Man of the series". */
export const awardTitle = (key: string) => key.replace(/([A-Z])/g, ' $1').trim().toLowerCase().replace(/^./, c => c.toUpperCase());
